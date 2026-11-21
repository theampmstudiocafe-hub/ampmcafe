import crypto from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { PricingSettings } from "./pricing-tax-engine";
import { DEFAULT_PRICING_SETTINGS } from "./pricing-tax-engine";

function getDb(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Generates a cryptographically strong 32-byte random QR token (64 hex chars = 256 bits).
 */
export function generateCryptoQrToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Generates a cryptographically strong 24-byte URL-safe guest order status token.
 */
export function generateOrderStatusToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/**
 * Maps rich Phase 3 order workflow status into the base Postgres order_status_enum
 * so writes succeed on both pre-migration and post-migration databases.
 */
export function toDbOrderStatus(
  workflowStatus: string
): "pending_payment" | "placed" | "preparing" | "served" | "completed" | "cancelled" {
  switch (workflowStatus) {
    case "payment_pending":
    case "pending_payment":
    case "cash_verification_pending":
      return "pending_payment";
    case "paid":
    case "placed":
    case "accepted":
      return "placed";
    case "preparing":
    case "ready":
      return "preparing";
    case "served":
      return "served";
    case "completed":
      return "completed";
    case "cancelled":
    case "rejected":
    case "payment_failed":
    case "expired":
    default:
      return "cancelled";
  }
}

export function toDbKotStatus(
  workflowStatus: string
): "pending" | "in_progress" | "ready" | "served" {
  switch (workflowStatus) {
    case "pending":
      return "pending";
    case "accepted":
    case "preparing":
    case "in_progress":
      return "in_progress";
    case "ready":
      return "ready";
    case "served":
    case "rejected":
      return "served";
    default:
      return "pending";
  }
}

export interface PersistedOrderMeta {
  workflowStatus: string;
  statusToken: string;
  tableToken?: string | null;
  tableNumber: string;
  orderType?: string;
  tenderMode?: string;
  invoiceNumber?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  cashReceivedApproved?: boolean;
  cashApprovedBy?: string | null;
  cashApprovedAt?: string | null;
  cashReceivedPaise?: number | null;
  changeDuePaise?: number | null;
  cgstPaise: number;
  sgstPaise: number;
  discountPercent?: number;
  discountReason?: string | null;
  customerName?: string | null;
  customerGstin?: string | null;
  upiUtrReference?: string | null;
  specialInstructions?: string | null;
  createdBy?: string | null;
  items: Array<{
    menuItemId: string;
    name: string;
    quantity: number;
    unitPricePaise: number;
    station: "food" | "beverage" | "dessert";
    specialInstructions?: string;
    modifiers?: Array<{ name: string; pricePaise: number }>;
  }>;
}

export function parseOrderMeta(notes: string | null | undefined): PersistedOrderMeta | null {
  if (!notes) return null;
  try {
    const parsed = JSON.parse(notes);
    if (parsed && typeof parsed === "object" && parsed.workflowStatus) {
      return parsed as PersistedOrderMeta;
    }
  } catch {
    // Plain text notes
  }
  return null;
}

export interface PersistedOrderRecord {
  id: string;
  orderNumber: string;
  tableId: string | null;
  tableToken: string | null;
  tableNumber: string;
  source: string;
  status: string;
  subtotalPaise: number;
  serviceChargePaise: number;
  taxGstPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  totalGrossPaise: number;
  idempotencyKey: string | null;
  razorpayOrderId: string | null;
  statusToken: string;
  invoiceNumber: string | null;
  orderType?: string;
  tenderMode?: string;
  cashReceivedApproved?: boolean;
  cashApprovedBy?: string | null;
  cashApprovedAt?: string | null;
  cashReceivedPaise?: number | null;
  changeDuePaise?: number | null;
  specialInstructions?: string | null;
  items: PersistedOrderMeta["items"];
  createdAt: string;
}

function hydrateOrderRow(row: any): PersistedOrderRecord {
  const meta = parseOrderMeta(row.notes);
  const tableInfo = Array.isArray(row.dining_tables)
    ? row.dining_tables[0]
    : row.dining_tables;

  const totalPaise = Number(row.total_paise || (row.total_inr || 0) * 100);
  const taxPaise = Number(row.tax_gst_paise || 0);
  const subtotalPaise = Number(row.subtotal_paise || totalPaise - taxPaise);

  return {
    id: row.id,
    orderNumber: row.order_number,
    tableId: row.table_id || null,
    tableToken: meta?.tableToken || tableInfo?.qr_code_token || null,
    tableNumber: meta?.tableNumber || tableInfo?.table_number || "Counter",
    source: row.source || "dine_in_qr",
    status: meta?.workflowStatus || row.status,
    subtotalPaise,
    serviceChargePaise: Number(row.service_charge_paise || 0),
    taxGstPaise: taxPaise,
    cgstPaise: meta?.cgstPaise ?? Math.floor(taxPaise / 2),
    sgstPaise: meta?.sgstPaise ?? taxPaise - Math.floor(taxPaise / 2),
    totalGrossPaise: totalPaise,
    idempotencyKey: row.idempotency_key || null,
    razorpayOrderId: meta?.razorpayOrderId || row.external_order_id || null,
    statusToken: meta?.statusToken || "",
    invoiceNumber: meta?.invoiceNumber || null,
    orderType: meta?.orderType,
    tenderMode: meta?.tenderMode,
    cashReceivedApproved: meta?.cashReceivedApproved,
    cashApprovedBy: meta?.cashApprovedBy,
    cashApprovedAt: meta?.cashApprovedAt,
    cashReceivedPaise: meta?.cashReceivedPaise,
    changeDuePaise: meta?.changeDuePaise,
    specialInstructions: meta?.specialInstructions || null,
    items: meta?.items || [],
    createdAt: row.created_at,
  };
}

/**
 * Fetches authoritative menu item prices and kitchen stations from Postgres `menu_items`
 * joined with `menu_categories`. Strictly ignores client-supplied prices.
 */
export async function resolveMenuItemsFromDb(
  requestedItems: Array<{
    menuItemId?: string;
    name?: string;
    quantity: number;
    specialInstructions?: string;
    modifiers?: Array<{ name: string; pricePaise: number }>;
  }>
): Promise<PersistedOrderMeta["items"]> {
  const db = getDb();
  const { data: dbItems, error } = await db
    .from("menu_items")
    .select("id, name, price_inr, is_available, menu_categories(kitchen_station)");

  if (error || !dbItems || dbItems.length === 0) {
    throw new Error("Unable to load authoritative menu catalog from database.");
  }

  const byId = new Map<string, any>();
  const byName = new Map<string, any>();
  for (const row of dbItems) {
    byId.set(row.id, row);
    byName.set(String(row.name).toLowerCase().trim(), row);
  }

  const resolved: PersistedOrderMeta["items"] = [];
  for (const req of requestedItems) {
    const qty = Math.max(1, Math.min(50, Math.floor(Number(req.quantity) || 1)));
    const match =
      (req.menuItemId ? byId.get(req.menuItemId) : null) ||
      (req.name ? byName.get(String(req.name).toLowerCase().trim()) : null);

    if (!match) {
      throw new Error(`Unknown menu item: ${req.name || req.menuItemId}`);
    }
    if (match.is_available === false) {
      throw new Error(`Menu item "${match.name}" is currently sold out (86'd).`);
    }

    const cat = Array.isArray(match.menu_categories)
      ? match.menu_categories[0]
      : match.menu_categories;
    const station = (cat?.kitchen_station || "food") as "food" | "beverage" | "dessert";

    resolved.push({
      menuItemId: match.id,
      name: match.name,
      quantity: qty,
      unitPricePaise: Math.round(Number(match.price_inr) * 100),
      station,
      specialInstructions: req.specialInstructions,
      modifiers: (req.modifiers || []).map((m) => ({
        name: String(m.name || "").slice(0, 60),
        pricePaise: Math.max(0, Math.min(50000, Math.round(Number(m.pricePaise) || 0))),
      })),
    });
  }

  return resolved;
}

/**
 * Inserts a new order into Postgres `orders` and `order_items`.
 */
export async function createPersistedOrder(params: {
  tableId?: string | null;
  source: "dine_in_qr" | "counter" | "zomato" | "swiggy" | "other";
  orderNumber: string;
  externalOrderId?: string | null;
  idempotencyKey?: string | null;
  subtotalPaise: number;
  serviceChargePaise: number;
  taxGstPaise: number;
  totalGrossPaise: number;
  meta: PersistedOrderMeta;
}): Promise<PersistedOrderRecord> {
  const db = getDb();

  // Idempotency check if key provided
  if (params.idempotencyKey) {
    const { data: existing } = await db
      .from("orders")
      .select("*, dining_tables(table_number, qr_code_token)")
      .eq("idempotency_key", params.idempotencyKey)
      .maybeSingle();
    if (existing) {
      return hydrateOrderRow(existing);
    }
  }

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const safeTableId = params.tableId && uuidRegex.test(params.tableId) ? params.tableId : null;

  const { data: inserted, error } = await db
    .from("orders")
    .insert({
      table_id: safeTableId,
      source: params.source,
      external_order_id: params.externalOrderId || null,
      order_number: params.orderNumber,
      status: toDbOrderStatus(params.meta.workflowStatus),
      total_inr: Math.round(params.totalGrossPaise / 100),
      subtotal_paise: params.subtotalPaise,
      tax_gst_paise: params.taxGstPaise,
      service_charge_paise: params.serviceChargePaise,
      total_paise: params.totalGrossPaise,
      idempotency_key: params.idempotencyKey || null,
      notes: JSON.stringify(params.meta),
    })
    .select("*, dining_tables(table_number, qr_code_token)")
    .single();

  if (error || !inserted) {
    throw new Error(`Failed to persist order in Postgres: ${error?.message || "unknown error"}`);
  }

  // Persist normalized order_items for valid UUID menu_item_ids
  const validItems = params.meta.items.filter((i) => uuidRegex.test(i.menuItemId));
  if (validItems.length > 0) {
    await db.from("order_items").insert(
      validItems.map((i) => ({
        order_id: inserted.id,
        menu_item_id: i.menuItemId,
        quantity: i.quantity,
        unit_price_inr: Math.round(i.unitPricePaise / 100),
        special_instructions: i.specialInstructions || null,
      }))
    );
  }

  return hydrateOrderRow(inserted);
}

export async function getPersistedOrderById(orderId: string): Promise<PersistedOrderRecord | null> {
  const db = getDb();
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(orderId)) return null;

  const { data } = await db
    .from("orders")
    .select("*, dining_tables(table_number, qr_code_token)")
    .eq("id", orderId)
    .maybeSingle();

  return data ? hydrateOrderRow(data) : null;
}

export async function getPersistedOrderByRazorpayId(
  razorpayOrderId: string
): Promise<PersistedOrderRecord | null> {
  const db = getDb();
  const { data } = await db
    .from("orders")
    .select("*, dining_tables(table_number, qr_code_token)")
    .eq("external_order_id", razorpayOrderId)
    .maybeSingle();

  return data ? hydrateOrderRow(data) : null;
}

export async function updatePersistedOrder(
  orderId: string,
  updater: (current: PersistedOrderMeta) => PersistedOrderMeta
): Promise<PersistedOrderRecord | null> {
  const db = getDb();
  const { data: row } = await db
    .from("orders")
    .select("*, dining_tables(table_number, qr_code_token)")
    .eq("id", orderId)
    .maybeSingle();

  if (!row) return null;

  const currentMeta = parseOrderMeta(row.notes) || {
    workflowStatus: row.status,
    statusToken: generateOrderStatusToken(),
    tableNumber: "Counter",
    cgstPaise: Math.floor((row.tax_gst_paise || 0) / 2),
    sgstPaise: (row.tax_gst_paise || 0) - Math.floor((row.tax_gst_paise || 0) / 2),
    items: [],
  };

  const nextMeta = updater(currentMeta);
  const { data: updated, error } = await db
    .from("orders")
    .update({
      status: toDbOrderStatus(nextMeta.workflowStatus),
      notes: JSON.stringify(nextMeta),
    })
    .eq("id", orderId)
    .select("*, dining_tables(table_number, qr_code_token)")
    .single();

  if (error || !updated) {
    throw new Error(`Failed to update order ${orderId}: ${error?.message}`);
  }

  return hydrateOrderRow(updated);
}

export async function listPersistedOrders(limit = 100): Promise<PersistedOrderRecord[]> {
  const db = getDb();
  const { data } = await db
    .from("orders")
    .select("*, dining_tables(table_number, qr_code_token)")
    .order("created_at", { ascending: false })
    .limit(limit);

  return (data || []).map(hydrateOrderRow);
}

/**
 * Loads persistent café GST & service charge settings from Postgres `business_settings`.
 */
export async function loadPricingSettingsFromDb(): Promise<PricingSettings> {
  const db = getDb();
  const { data } = await db
    .from("business_settings")
    .select("value")
    .eq("key", "cafe_billing_settings")
    .maybeSingle();

  if (!data?.value) return { ...DEFAULT_PRICING_SETTINGS };
  const v = data.value as Record<string, any>;
  return {
    foodGstPercent:
      typeof v.food_gst_percent === "number"
        ? v.food_gst_percent
        : DEFAULT_PRICING_SETTINGS.foodGstPercent,
    serviceChargePercent:
      typeof v.service_charge_percent === "number"
        ? v.service_charge_percent
        : DEFAULT_PRICING_SETTINGS.serviceChargePercent,
    serviceChargeEnabled:
      typeof v.service_charge_enabled === "boolean"
        ? v.service_charge_enabled
        : DEFAULT_PRICING_SETTINGS.serviceChargeEnabled,
  };
}

/**
 * Saves café GST & service charge settings to Postgres `business_settings`.
 */
export async function savePricingSettingsToDb(
  patch: Partial<PricingSettings>
): Promise<PricingSettings> {
  const db = getDb();
  const { data: existing } = await db
    .from("business_settings")
    .select("value")
    .eq("key", "cafe_billing_settings")
    .maybeSingle();

  const currentRaw = (existing?.value || {}) as Record<string, any>;
  const nextRaw = {
    ...currentRaw,
    ...(typeof patch.foodGstPercent === "number"
      ? { food_gst_percent: patch.foodGstPercent }
      : {}),
    ...(typeof patch.serviceChargePercent === "number"
      ? { service_charge_percent: patch.serviceChargePercent }
      : {}),
    ...(typeof patch.serviceChargeEnabled === "boolean"
      ? { service_charge_enabled: patch.serviceChargeEnabled }
      : {}),
  };

  await db.from("business_settings").upsert(
    {
      key: "cafe_billing_settings",
      value: nextRaw,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );

  return loadPricingSettingsFromDb();
}
