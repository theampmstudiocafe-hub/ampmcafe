import { NextRequest, NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";

const TRIAL_ALLOWED_ROLES = ["owner", "admin", "manager", "front_desk"] as const;

export async function GET() {
  const auth = await requireRole(TRIAL_ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { supabase } = auth;
    const { data: trials, error } = await supabase
      .from("trial_usage")
      .select(`
        id,
        user_id,
        booking_id,
        phone_hash,
        normalized_email,
        normalized_name,
        is_flagged_duplicate,
        flag_reason,
        is_revoked,
        created_at,
        profiles!trial_usage_user_id_fkey (full_name, email, phone),
        bookings (status, created_at)
      `)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const formatted = (trials || []).map((t: any) => ({
      id: t.id,
      user_id: t.user_id,
      user_name: t.profiles?.full_name || t.normalized_name,
      normalized_name: t.normalized_name,
      normalized_email: t.normalized_email,
      phone_hash: t.phone_hash ? `${t.phone_hash.substring(0, 8)}...` : "None",
      is_flagged_duplicate: t.is_flagged_duplicate,
      flag_reason: t.flag_reason,
      is_revoked: t.is_revoked,
      created_at: t.created_at,
      booking_status: t.bookings?.status || "confirmed",
    }));

    return NextResponse.json(
      { success: true, trials: formatted },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(TRIAL_ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { supabase, user } = auth;
    const body = await req.json();
    const { trialId, action, reason } = body;

    if (!trialId || !action) {
      return NextResponse.json(
        { error: "trialId and action are required" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (action === "override") {
      await supabase
        .from("trial_usage")
        .update({
          is_flagged_duplicate: false,
          flag_reason: reason ? `Manually approved: ${reason}` : "Manually approved by staff",
        })
        .eq("id", trialId);

      return NextResponse.json(
        {
          success: true,
          message: "Duplicate flag overridden. Trial booking approved.",
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === "revoke") {
      const { data: trial } = await supabase
        .from("trial_usage")
        .select("booking_id, user_id")
        .eq("id", trialId)
        .maybeSingle();

      await supabase
        .from("trial_usage")
        .update({
          is_revoked: true,
          revoked_by: user.id,
          revoked_at: new Date().toISOString(),
        })
        .eq("id", trialId);

      if (trial?.booking_id) {
        await supabase
          .from("bookings")
          .update({
            status: "cancelled",
            cancellation_reason: "Trial revoked by management for duplicate account violation",
            cancelled_at: new Date().toISOString(),
          })
          .eq("id", trial.booking_id);
      }

      return NextResponse.json(
        {
          success: true,
          message: "Trial booking revoked and cancelled.",
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: "Invalid action" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
