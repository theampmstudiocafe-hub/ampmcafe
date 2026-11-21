/**
 * THE AM:PM CAFE - Multi-Station KOT Decomposition & Routing Engine (Postgres-Backed)
 * Persists daily KOT counters, station KOT tickets, and structured print_jobs in Postgres.
 */

import { createClient } from "@supabase/supabase-js";
import type { StructuredPrintJobData } from "../hardware/escpos";
import { toDbKotStatus } from "./db-cafe-store";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export interface OrderItemRoutingInput {
  menuItemId: string;
  name: string;
  quantity: number;
  station: "food" | "beverage" | "dessert";
  unitPricePaise: number;
  specialInstructions?: string;
  modifiers?: Array<{ name: string; pricePaise: number }>;
}

export interface OrderRoutingInput {
  orderId: string;
  orderNumber: string;
  tableNumber: string;
  items: OrderItemRoutingInput[];
  subtotalPaise?: number;
  cgstPaise?: number;
  sgstPaise?: number;
  serviceChargePaise?: number;
  totalGrossPaise?: number;
  gstin?: string;
  specialInstructions?: string;
}

// Legacy exports kept empty for backwards-compatible imports
export const memoryKotsStore: any[] = [];
export const memoryPrintJobsStore: any[] = [];

/**
 * Gets atomic daily sequence for a station (KOT-YYYYMMDD-[F/B/D]-XXXX) backed by Postgres `daily_kot_counters`.
 */
export async function getNextAtomicKotSequence(
  station: "food" | "beverage" | "dessert",
  dateStr?: string
): Promise<string> {
  const now = new Date();
  const opDate = now.toISOString().slice(0, 10);
  const d = dateStr || opDate.replace(/-/g, "");
  const stationCode = station === "food" ? "F" : station === "beverage" ? "B" : "D";
  const supabase = getSupabaseAdmin();

  // 1. Prefer Postgres RPC `get_next_kot_counter`
  try {
    const { data, error } = await supabase.rpc("get_next_kot_counter", {
      p_op_date: opDate,
      p_station: station,
    });
    if (!error && data) {
      return `KOT-${d}-${stationCode}-${String(data).padStart(4, "0")}`;
    }
  } catch {
    // Fall through to CAS loop on daily_kot_counters table
  }

  // 2. Atomic CAS loop directly against Postgres `daily_kot_counters` table
  for (let attempt = 0; attempt < 8; attempt++) {
    const { data: row } = await supabase
      .from("daily_kot_counters")
      .select("last_seq")
      .eq("operational_date", opDate)
      .eq("station", station)
      .maybeSingle();

    const current = Number(row?.last_seq || 0);
    const next = current + 1;

    if (!row) {
      const { error: insErr } = await supabase.from("daily_kot_counters").insert({
        operational_date: opDate,
        station,
        last_seq: next,
      });
      if (!insErr) {
        return `KOT-${d}-${stationCode}-${String(next).padStart(4, "0")}`;
      }
    } else {
      const { data: updated, error: updErr } = await supabase
        .from("daily_kot_counters")
        .update({ last_seq: next })
        .eq("operational_date", opDate)
        .eq("station", station)
        .eq("last_seq", current)
        .select("last_seq")
        .maybeSingle();
      if (!updErr && updated) {
        return `KOT-${d}-${stationCode}-${String(next).padStart(4, "0")}`;
      }
    }
  }

  throw new Error(`Failed to allocate Postgres KOT counter for ${opDate}/${station}`);
}

/**
 * Decomposes an order into station KOTs and persists both `kots` and `print_jobs` in Postgres.
 */
export async function routeOrderToStations(order: OrderRoutingInput): Promise<{
  kots: Array<{ id: string; kotNumber: string; station: "food" | "beverage" | "dessert"; items: any[] }>;
  printJobIds: string[];
}> {
  const supabase = getSupabaseAdmin();
  const isUuidOrder = UUID_REGEX.test(order.orderId);

  const stationGroups: Record<string, OrderItemRoutingInput[]> = {};
  for (const item of order.items) {
    const st = item.station || "food";
    if (!stationGroups[st]) stationGroups[st] = [];
    stationGroups[st].push(item);
  }

  const generatedKots: any[] = [];
  const printJobIds: string[] = [];

  for (const [station, items] of Object.entries(stationGroups)) {
    const typedStation = station as "food" | "beverage" | "dessert";
    const kotNumber = await getNextAtomicKotSequence(typedStation);

    let kotId: string;
    if (isUuidOrder) {
      const { data: insertedKot, error: kotErr } = await supabase
        .from("kots")
        .insert({
          order_id: order.orderId,
          kot_number: kotNumber,
          kitchen_station: typedStation,
          status: "pending",
          rejection_reason: JSON.stringify({
            workflowStatus: "pending",
            items,
          }),
        })
        .select("id")
        .single();

      if (kotErr || !insertedKot) {
        throw new Error(`Failed to persist KOT ${kotNumber}: ${kotErr?.message}`);
      }
      kotId = insertedKot.id;
    } else {
      kotId = `kot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    }

    generatedKots.push({
      id: kotId,
      orderId: order.orderId,
      kotNumber,
      station: typedStation,
      status: "pending",
      items,
      createdAt: new Date().toISOString(),
    });

    const printerTarget =
      typedStation === "food"
        ? "printer_food"
        : typedStation === "beverage"
        ? "printer_bev"
        : "printer_dessert";

    const structuredData: StructuredPrintJobData = {
      orderNumber: order.orderNumber,
      tableNumber: order.tableNumber,
      kotNumber,
      station: typedStation,
      type: "kot_ticket",
      createdAt: new Date().toISOString(),
      specialInstructions: order.specialInstructions,
      items: items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        specialInstructions: i.specialInstructions,
        modifiers: i.modifiers?.map((m) => m.name),
      })),
    };

    if (isUuidOrder) {
      const { data: pj, error: pjErr } = await supabase
        .from("print_jobs")
        .insert({
          order_id: order.orderId,
          kot_id: kotId,
          station: typedStation,
          job_type: "kot_ticket",
          printer_target: printerTarget,
          status: "queued",
          job_data: structuredData,
          retry_count: 0,
        })
        .select("id")
        .single();
      if (!pjErr && pj) {
        printJobIds.push(pj.id);
      }
    }
  }

  // Customer receipt print job persisted to Postgres `print_jobs`
  if (isUuidOrder) {
    const receiptData: StructuredPrintJobData = {
      orderNumber: order.orderNumber,
      tableNumber: order.tableNumber,
      type: "customer_receipt",
      createdAt: new Date().toISOString(),
      items: order.items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        unitPricePaise: i.unitPricePaise,
      })),
      subtotalPaise: order.subtotalPaise,
      serviceChargePaise: order.serviceChargePaise,
      cgstPaise: order.cgstPaise,
      sgstPaise: order.sgstPaise,
      totalGrossPaise: order.totalGrossPaise,
      gstin: order.gstin || "27AAAAA0000A1Z5",
    };

    const { data: rcptJob } = await supabase
      .from("print_jobs")
      .insert({
        order_id: order.orderId,
        kot_id: null,
        station: null,
        job_type: "customer_receipt",
        printer_target: "printer_pos",
        status: "queued",
        job_data: receiptData,
        retry_count: 0,
      })
      .select("id")
      .single();

    if (rcptJob) {
      printJobIds.push(rcptJob.id);
    }
  }

  return {
    kots: generatedKots,
    printJobIds,
  };
}

export interface PersistedKotRecord {
  id: string;
  orderId: string;
  kotNumber: string;
  station: "food" | "beverage" | "dessert";
  status: string;
  items: any[];
  rejectionReason?: string | null;
  reprintCount?: number;
  refundDetails?: any;
  createdAt: string;
  acceptedAt?: string | null;
  startedPrepAt?: string | null;
  completedAt?: string | null;
}

function hydrateKotRow(row: any): PersistedKotRecord {
  let meta: any = {};
  if (row.rejection_reason) {
    try {
      const parsed = JSON.parse(row.rejection_reason);
      if (parsed && typeof parsed === "object" && parsed.workflowStatus) {
        meta = parsed;
      } else {
        meta = { textReason: row.rejection_reason };
      }
    } catch {
      meta = { textReason: row.rejection_reason };
    }
  }

  return {
    id: row.id,
    orderId: row.order_id,
    kotNumber: row.kot_number,
    station: row.kitchen_station,
    status: meta.workflowStatus || row.status,
    items: meta.items || [],
    rejectionReason: meta.textReason || null,
    reprintCount: meta.reprintCount || 0,
    refundDetails: meta.refundDetails || null,
    createdAt: row.created_at,
    acceptedAt: row.accepted_at,
    startedPrepAt: row.started_prep_at,
    completedAt: row.completed_at,
  };
}

export async function listKotsFromDb(options?: {
  station?: string;
  orderId?: string;
  includeServed?: boolean;
}): Promise<PersistedKotRecord[]> {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from("kots")
    .select("*")
    .order("created_at", { ascending: true })
    .limit(200);

  if (options?.station && options.station !== "all") {
    query = query.eq("kitchen_station", options.station);
  }
  if (options?.orderId) {
    query = query.eq("order_id", options.orderId);
  }

  const { data } = await query;
  const rows = (data || []).map(hydrateKotRow);
  if (options?.includeServed) return rows;
  return rows.filter((k) => k.status !== "served" && k.status !== "rejected");
}

export async function getKotByIdFromDb(kotId: string): Promise<PersistedKotRecord | null> {
  if (!UUID_REGEX.test(kotId)) return null;
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from("kots").select("*").eq("id", kotId).maybeSingle();
  return data ? hydrateKotRow(data) : null;
}

export async function updateKotInDb(
  kotId: string,
  updates: {
    workflowStatus: string;
    textReason?: string | null;
    items?: any[];
    reprintCount?: number;
    refundDetails?: any;
    acceptedAt?: string | null;
    startedPrepAt?: string | null;
    completedAt?: string | null;
  }
): Promise<PersistedKotRecord> {
  const supabase = getSupabaseAdmin();
  const existing = await getKotByIdFromDb(kotId);
  const metaPayload = {
    workflowStatus: updates.workflowStatus,
    items: updates.items ?? existing?.items ?? [],
    textReason: updates.textReason ?? existing?.rejectionReason ?? null,
    reprintCount: updates.reprintCount ?? existing?.reprintCount ?? 0,
    refundDetails: updates.refundDetails ?? existing?.refundDetails ?? null,
  };

  const { data, error } = await supabase
    .from("kots")
    .update({
      status: toDbKotStatus(updates.workflowStatus),
      rejection_reason: JSON.stringify(metaPayload),
      ...(updates.acceptedAt !== undefined ? { accepted_at: updates.acceptedAt } : {}),
      ...(updates.startedPrepAt !== undefined ? { started_prep_at: updates.startedPrepAt } : {}),
      ...(updates.completedAt !== undefined ? { completed_at: updates.completedAt } : {}),
    })
    .eq("id", kotId)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(`Failed to update KOT ${kotId}: ${error?.message}`);
  }
  return hydrateKotRow(data);
}

export async function enqueuePrintJobInDb(params: {
  orderId: string;
  kotId?: string | null;
  station?: "food" | "beverage" | "dessert" | null;
  jobType: string;
  printerTarget: string;
  jobData: StructuredPrintJobData;
}): Promise<any> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("print_jobs")
    .insert({
      order_id: params.orderId,
      kot_id: params.kotId || null,
      station: params.station || null,
      job_type: params.jobType,
      printer_target: params.printerTarget,
      status: "queued",
      job_data: params.jobData,
      retry_count: 0,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(`Failed to enqueue print job: ${error?.message}`);
  }
  return data;
}

export async function listQueuedPrintJobsFromDb(target?: string | null): Promise<any[]> {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from("print_jobs")
    .select("*")
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(100);

  if (target && target !== "all") {
    query = query.eq("printer_target", target);
  }
  const { data } = await query;
  return data || [];
}

export async function updatePrintJobStatusInDb(
  jobId: string,
  status: "printed" | "failed" | "retry",
  errorMessage?: string
): Promise<any | null> {
  if (!UUID_REGEX.test(jobId)) return null;
  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from("print_jobs")
    .select("*")
    .eq("id", jobId)
    .maybeSingle();

  if (!existing) return null;

  const patch: Record<string, any> = {};
  if (status === "printed") {
    patch.status = "printed";
    patch.printed_at = new Date().toISOString();
    patch.error_message = null;
  } else if (status === "failed") {
    patch.status = "failed";
    patch.retry_count = Number(existing.retry_count || 0) + 1;
    patch.error_message = errorMessage || "Printer communication failed";
  } else if (status === "retry") {
    patch.status = "queued";
    patch.retry_count = Number(existing.retry_count || 0) + 1;
    patch.error_message = null;
  }

  const { data: updated } = await supabase
    .from("print_jobs")
    .update(patch)
    .eq("id", jobId)
    .select("*")
    .single();

  return updated;
}
