/**
 * THE AM:PM CAFE - Table State & Concurrency Service (Postgres-Backed)
 * Manages atomic dining_tables holds, heartbeats, releases, and late-payment handling.
 */

import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import { getPersistedOrderById, listPersistedOrders } from "./db-cafe-store";
import { nextDocumentNumber } from "./document-counter";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Resolves table metadata by QR token directly from Postgres `dining_tables`.
 */
export async function getTableByToken(token: string) {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("dining_tables")
    .select("id, table_number, qr_code_token, capacity, status, active_order_id, hold_expires_at, is_active")
    .eq("qr_code_token", token)
    .maybeSingle();

  if (error || !data) return null;

  // Release expired pending_payment hold atomically
  if (
    data.status === "pending_payment" &&
    data.hold_expires_at &&
    new Date(data.hold_expires_at) < new Date()
  ) {
    await supabase
      .from("dining_tables")
      .update({ status: "available", active_order_id: null, hold_expires_at: null })
      .eq("id", data.id)
      .eq("status", "pending_payment");
    data.status = "available";
    data.active_order_id = null;
    data.hold_expires_at = null;
  }

  return data;
}

/**
 * Atomically reserves a dining table in Postgres (available -> pending_payment) with TTL.
 */
export async function reserveTableAtomic(
  token: string,
  orderId: string,
  ttlMinutes = 4,
  allowReorder = false
): Promise<{ success: boolean; table?: any; error?: string }> {
  const supabase = getSupabase();
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();
  const safeOrderId = UUID_REGEX.test(orderId) ? orderId : null;

  const orClause = allowReorder
    ? `status.eq.available,status.eq.order_in_progress,and(status.eq.pending_payment,hold_expires_at.lt.${nowIso})`
    : `status.eq.available,and(status.eq.pending_payment,hold_expires_at.lt.${nowIso})`;

  const { data, error } = await supabase
    .from("dining_tables")
    .update({
      status: allowReorder ? "order_in_progress" : "pending_payment",
      active_order_id: safeOrderId,
      hold_expires_at: allowReorder ? null : expiresAt,
    })
    .eq("qr_code_token", token)
    .or(orClause)
    .select()
    .maybeSingle();

  if (!error && data) {
    return { success: true, table: data };
  }

  const existing = await getTableByToken(token);
  if (!existing) {
    return { success: false, error: "Table not found" };
  }

  return {
    success: false,
    error:
      existing.status === "order_in_progress"
        ? "Table already has an active order in progress"
        : "Table is currently held by another checkout session",
  };
}

/**
 * Extends the table reservation hold via heartbeat while guest has checkout modal open.
 */
export async function extendTableHeartbeat(
  token: string,
  orderId: string,
  extensionMinutes = 2
): Promise<{ success: boolean; error?: string }> {
  const supabase = getSupabase();
  const newExpiry = new Date(Date.now() + extensionMinutes * 60 * 1000).toISOString();

  let query = supabase
    .from("dining_tables")
    .update({ hold_expires_at: newExpiry })
    .eq("qr_code_token", token)
    .eq("status", "pending_payment");

  if (UUID_REGEX.test(orderId)) {
    query = query.eq("active_order_id", orderId);
  }

  const { data, error } = await query.select().maybeSingle();
  if (!error && data) return { success: true };

  return {
    success: false,
    error: "Hold cannot be extended: table is not held by this order session",
  };
}

/**
 * Releases a table reservation if cancelled or unpaid.
 */
export async function releaseTableHold(token: string, orderId: string): Promise<boolean> {
  const supabase = getSupabase();
  let query = supabase
    .from("dining_tables")
    .update({
      status: "available",
      active_order_id: null,
      hold_expires_at: null,
    })
    .eq("qr_code_token", token)
    .eq("status", "pending_payment");

  if (UUID_REGEX.test(orderId)) {
    query = query.eq("active_order_id", orderId);
  }

  const { data, error } = await query.select().maybeSingle();
  return !error && Boolean(data);
}

/**
 * Locks table into 'order_in_progress' once payment is confirmed.
 */
export async function lockTableOrderInProgress(
  tableIdOrToken: string,
  orderId: string
): Promise<boolean> {
  const supabase = getSupabase();
  const safeOrderId = UUID_REGEX.test(orderId) ? orderId : null;
  const filter = UUID_REGEX.test(tableIdOrToken)
    ? `id.eq.${tableIdOrToken},qr_code_token.eq.${tableIdOrToken}`
    : `qr_code_token.eq.${tableIdOrToken}`;

  const { data, error } = await supabase
    .from("dining_tables")
    .update({
      status: "order_in_progress",
      active_order_id: safeOrderId,
      hold_expires_at: null,
    })
    .or(filter)
    .select()
    .maybeSingle();

  return !error && Boolean(data);
}

/**
 * Reopens table to 'available' when all non-rejected KOTs reach 'served' or staff clears table.
 */
export async function reopenTable(tableIdOrToken: string): Promise<boolean> {
  const supabase = getSupabase();
  const filter = UUID_REGEX.test(tableIdOrToken)
    ? `id.eq.${tableIdOrToken},qr_code_token.eq.${tableIdOrToken}`
    : `qr_code_token.eq.${tableIdOrToken}`;

  const { data, error } = await supabase
    .from("dining_tables")
    .update({
      status: "available",
      active_order_id: null,
      hold_expires_at: null,
    })
    .or(filter)
    .select()
    .maybeSingle();

  return !error && Boolean(data);
}

/**
 * Handles Late Payments when payment arrives after hold TTL expired.
 * - If table is still available or held for this order: attaches order & marks 'order_in_progress'.
 * - If table has been reassigned to another active order: allocates DB-backed <=16-char Credit Note.
 */
export async function handleLatePaymentDecision(
  tableToken: string,
  orderId: string,
  _amountGrossPaise: number
): Promise<{ action: "attached" | "refunded"; creditNoteNumber?: string; refundId?: string }> {
  const currentTable = await getTableByToken(tableToken);

  if (
    currentTable &&
    (currentTable.status === "available" || currentTable.active_order_id === orderId)
  ) {
    await lockTableOrderInProgress(tableToken, orderId);
    return { action: "attached" };
  }

  const creditNoteNumber = await nextDocumentNumber("CN");
  const refundId = `rfnd_${Date.now().toString().slice(-10)}`;

  return {
    action: "refunded",
    creditNoteNumber,
    refundId,
  };
}

/**
 * Returns all dining tables directly from Postgres enriched with active persisted orders.
 */
export async function getAllTables(): Promise<any[]> {
  const supabase = getSupabase();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  // Release any expired holds first
  await supabase
    .from("dining_tables")
    .update({ status: "available", active_order_id: null, hold_expires_at: null })
    .eq("status", "pending_payment")
    .lt("hold_expires_at", nowIso);

  const { data: tables, error } = await supabase
    .from("dining_tables")
    .select("id, table_number, qr_code_token, capacity, status, active_order_id, hold_expires_at, is_active")
    .eq("is_active", true)
    .order("table_number", { ascending: true });

  if (error || !tables) return [];

  const result: any[] = [];
  for (const tbl of tables) {
    let activeOrder: any = null;
    let elapsedMinutes = 0;
    let remainingHoldSeconds = 0;

    if (tbl.active_order_id) {
      const ord = await getPersistedOrderById(tbl.active_order_id);
      if (ord) {
        elapsedMinutes = Math.floor((now - new Date(ord.createdAt).getTime()) / 60000);
        activeOrder = {
          id: ord.id,
          orderNumber: ord.orderNumber,
          status: ord.status,
          itemCount: (ord.items || []).reduce((sum, it) => sum + (it.quantity || 1), 0),
          totalGrossPaise: ord.totalGrossPaise,
          createdAt: ord.createdAt,
          elapsedMinutes,
        };
      }
    }

    if (tbl.status === "pending_payment" && tbl.hold_expires_at) {
      remainingHoldSeconds = Math.max(
        0,
        Math.floor((new Date(tbl.hold_expires_at).getTime() - now) / 1000)
      );
    }

    result.push({
      ...tbl,
      activeOrder,
      remainingHoldSeconds,
      elapsedMinutes,
    });
  }

  return result;
}

/**
 * Staff manual override: Clears / resets a table to 'available' in Postgres.
 */
export async function manualClearTable(
  tableIdOrToken: string,
  staffName = "Staff"
): Promise<{ success: boolean; message: string }> {
  const reopened = await reopenTable(tableIdOrToken);
  return {
    success: reopened,
    message: reopened ? `Table cleared and reopened by ${staffName}` : "Table not found",
  };
}

/**
 * Creates or updates a dining table definition in Postgres with a 32-byte cryptographic QR token.
 */
export async function createOrUpdateTable(tableData: {
  id?: string;
  tableNumber: string;
  capacity: number;
  qrCodeToken?: string;
}): Promise<any> {
  const supabase = getSupabase();
  // Always use 32-byte cryptographically random token (64 hex chars = 256 bits) unless a >=32-byte token was supplied
  const token =
    tableData.qrCodeToken && tableData.qrCodeToken.length >= 43
      ? tableData.qrCodeToken
      : crypto.randomBytes(32).toString("hex");

  const { data, error } = await supabase
    .from("dining_tables")
    .upsert(
      {
        ...(tableData.id && UUID_REGEX.test(tableData.id) ? { id: tableData.id } : {}),
        table_number: tableData.tableNumber.trim(),
        qr_code_token: token,
        capacity: Math.max(1, Number(tableData.capacity) || 2),
        is_active: true,
        status: "available",
      },
      { onConflict: "table_number" }
    )
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to persist dining table: ${error?.message || "unknown error"}`);
  }

  return data;
}

/**
 * Background cron: Reconciles expired table holds and detects unaccepted paid orders in Postgres.
 */
export async function reconcileCafeTables(unacceptedAlertMinutes = 5): Promise<{
  expiredHoldsReleased: number;
  unacceptedOrdersAlerted: string[];
}> {
  const supabase = getSupabase();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  // 1. Release expired pending_payment holds in Postgres
  const { data: released } = await supabase
    .from("dining_tables")
    .update({ status: "available", active_order_id: null, hold_expires_at: null })
    .eq("status", "pending_payment")
    .lt("hold_expires_at", nowIso)
    .select("id");

  const expiredHoldsReleased = released?.length || 0;

  // 2. Alert on paid orders awaiting kitchen acceptance beyond threshold
  const recentOrders = await listPersistedOrders(100);
  const unacceptedOrdersAlerted: string[] = [];
  for (const ord of recentOrders) {
    if (ord.status === "paid" || ord.status === "placed") {
      const elapsedMins = Math.floor((now - new Date(ord.createdAt).getTime()) / 60000);
      if (elapsedMins >= unacceptedAlertMinutes) {
        unacceptedOrdersAlerted.push(ord.orderNumber || ord.id);
      }
    }
  }

  return {
    expiredHoldsReleased,
    unacceptedOrdersAlerted,
  };
}
