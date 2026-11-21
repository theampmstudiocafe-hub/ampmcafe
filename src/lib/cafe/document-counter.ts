import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type DocumentSeries = "AM" | "P1" | "P2" | "CN" | "PR";

function getDbClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing Supabase environment variables for document counter");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Returns Indian Financial Year string in YY-YY format (e.g. "26-27" for Apr 2026 - Mar 2027).
 */
export function getCurrentIndianFY(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1; // 1..12
  const startYear = month >= 4 ? year : year - 1;
  const endYear = startYear + 1;
  return `${String(startYear).slice(-2)}-${String(endYear).slice(-2)}`;
}

/**
 * Maps a POS terminal ID (e.g. "POS1", "POS2") to a compact <= 2-char series code
 * so `<SERIES>/<FY>/<SEQ>` stays strictly <= 16 characters under Indian GST Rule 46(b).
 *
 * Examples (all 13 chars <= 16):
 *   AM/26-27/0001  (Main Studio / Cafe Tax Invoice)
 *   P1/26-27/0001  (POS Terminal 1 Tax Invoice)
 *   CN/26-27/0001  (GST Credit Note)
 *   PR/26-27/0001  (Provisional Slip)
 */
export function normalizeSeriesCode(raw: string): DocumentSeries {
  const up = (raw || "AM").toUpperCase().trim();
  if (up === "CN" || up === "CREDIT_NOTE") return "CN";
  if (up === "PR" || up === "PROVISIONAL") return "PR";
  if (up === "POS2" || up === "P2") return "P2";
  if (up.startsWith("POS") || up === "P1") return "P1";
  return "AM";
}

/**
 * Generates the next sequential GST document number strictly <= 16 characters
 * backed by Postgres (never in-process memory).
 *
 * 1. Tries locked Postgres RPC `next_document_number(p_series, p_fy)` (`SELECT ... FOR UPDATE`).
 * 2. If migration RPC is not yet installed on the DB, uses an atomic compare-and-swap
 *    counter stored in Postgres `business_settings` (`doc_counter_<series>_<fy>`).
 */
export async function nextDocumentNumber(
  rawSeries: string,
  fy: string = getCurrentIndianFY()
): Promise<string> {
  const series = normalizeSeriesCode(rawSeries);
  const db = getDbClient();

  // 1. Prefer Postgres FOR UPDATE locked RPC
  try {
    const { data, error } = await db.rpc("next_document_number", {
      p_series: series,
      p_fy: fy,
    });
    if (!error && typeof data === "string" && data.length <= 16) {
      return data;
    }
  } catch {
    // Fall through to Postgres business_settings CAS counter
  }

  // 2. Postgres-persisted optimistic CAS loop on business_settings
  const settingKey = `doc_counter_${series}_${fy}`;
  for (let attempt = 0; attempt < 8; attempt++) {
    const { data: row } = await db
      .from("business_settings")
      .select("value")
      .eq("key", settingKey)
      .maybeSingle();

    const currentSeq = Number((row?.value as any)?.last_seq || 0);
    const nextSeq = currentSeq + 1;

    if (!row) {
      const { error: insErr } = await db.from("business_settings").insert({
        key: settingKey,
        value: { last_seq: nextSeq, series, fy },
        description: `Persistent GST document counter for ${series}/${fy}`,
      });
      if (!insErr) {
        const doc = `${series}/${fy}/${String(nextSeq).padStart(4, "0")}`;
        if (doc.length > 16) throw new Error(`Document number "${doc}" exceeds 16 chars`);
        return doc;
      }
    } else {
      const { data: updated, error: updErr } = await db
        .from("business_settings")
        .update({
          value: { last_seq: nextSeq, series, fy },
          updated_at: new Date().toISOString(),
        })
        .eq("key", settingKey)
        .eq("value->>last_seq", String(currentSeq))
        .select("value")
        .maybeSingle();

      if (!updErr && updated) {
        const doc = `${series}/${fy}/${String(nextSeq).padStart(4, "0")}`;
        if (doc.length > 16) throw new Error(`Document number "${doc}" exceeds 16 chars`);
        return doc;
      }
    }
  }

  throw new Error(`Failed to allocate atomic document number for ${series}/${fy}`);
}
