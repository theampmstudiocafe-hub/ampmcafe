import "server-only";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * SINGLE SERVER-ONLY SERVICE-ROLE MODULE.
 *
 * Strictly restricted to trusted system-level workflows where no user JWT exists
 * or atomic cross-table payment finalization is required:
 *   1. Razorpay webhooks (signature-verified)
 *   2. Cron reconciliation jobs (CRON_SECRET-verified)
 *   3. Payment finalization & verified-OTP signup profile bootstrap
 *
 * NEVER import this module in regular /api/admin/* or /api/booking/* handlers —
 * use the user-scoped client from `requireRole()` / `@/lib/supabase/server` so
 * Postgres RLS enforces access control.
 */
export function createServiceRoleClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Supabase service-role credentials are missing from environment configuration."
    );
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Creates the initial `profiles` row and strictly `member` role in `user_roles`
 * immediately after Supabase Auth verifies a user's signup email OTP.
 * Never assigns elevated roles.
 */
export async function bootstrapVerifiedMemberProfile(params: {
  userId: string;
  email: string;
  fullName: string;
  phone?: string | null;
  whatsappOptIn?: boolean;
}): Promise<{ displayName: string }> {
  const service = createServiceRoleClient();
  const normalizedEmail = params.email.toLowerCase().trim();
  const firstName = params.fullName.trim().split(/\s+/)[0] || "Member";
  const safeDisplayName = `${firstName}_${params.userId.replace(/-/g, "").slice(0, 6)}`;
  const cleanPhone = params.phone ? params.phone.replace(/\D/g, "") || null : null;

  await service.from("profiles").upsert(
    {
      id: params.userId,
      full_name: params.fullName.trim(),
      display_name: safeDisplayName,
      email: normalizedEmail,
      phone: cleanPhone,
      whatsapp_opt_in: Boolean(params.whatsappOptIn),
    },
    { onConflict: "id", ignoreDuplicates: true }
  );

  // Check if role already exists before inserting default 'member'
  const { data: existingRoles } = await service
    .from("user_roles")
    .select("role")
    .eq("user_id", params.userId);

  if (!existingRoles || existingRoles.length === 0) {
    await service.from("user_roles").insert({
      user_id: params.userId,
      role: "member",
    });
  }

  return { displayName: safeDisplayName };
}

// ==============================================================================
// SCOPED SERVER-ONLY STUDIO ADMIN DB HELPERS
// Strictly called ONLY after `requireRole()` has verified the caller's JWT & DB
// role. Encapsulates atomic multi-table studio mutations and narrowly scoped
// reads where legacy Migration 02 RLS policies omit write/audit/trainer-masked
// policies (until Migration 07 is applied on ap-south-1).
// ==============================================================================

function getIstDayStartIso(now: Date = new Date()): string {
  // Compute midnight Asia/Kolkata (+05:30) for the current IST calendar day
  const istFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const istDate = istFormatter.format(now); // YYYY-MM-DD
  return new Date(`${istDate}T00:00:00+05:30`).toISOString();
}

export async function recordStudioAuditLog(params: {
  actorId: string;
  actorRole: string;
  action: string;
  resourceTable: string;
  resourceId?: string | null;
  oldData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
}): Promise<{ id: string } | null> {
  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("audit_logs")
    .insert({
      actor_id: params.actorId,
      actor_role: params.actorRole,
      action: params.action,
      resource_table: params.resourceTable,
      resource_id: params.resourceId || null,
      old_data: params.oldData || null,
      new_data: params.newData || null,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[StudioAuditLog] insert failed:", error.message);
    return null;
  }
  return data;
}

export async function fetchStudioAuditLogs(params: {
  actions?: string[];
  resourceTable?: string;
  resourceIds?: string[];
  limit?: number;
}) {
  const service = createServiceRoleClient();
  let query = service
    .from("audit_logs")
    .select("id, actor_id, actor_role, action, resource_table, resource_id, old_data, new_data, created_at")
    .order("created_at", { ascending: false })
    .limit(params.limit ?? 100);

  if (params.actions && params.actions.length > 0) {
    query = query.in("action", params.actions);
  }
  if (params.resourceTable) {
    query = query.eq("resource_table", params.resourceTable);
  }
  if (params.resourceIds && params.resourceIds.length > 0) {
    query = query.in("resource_id", params.resourceIds);
  }

  const { data, error } = await query;
  if (error) {
    console.error("[StudioAuditLog] fetch failed:", error.message);
    return [];
  }
  return data || [];
}

/**
 * Returns ONLY safe non-PII profile display names for members attending sessions
 * verified to belong to `trainerUserId`. Never exposes email, phone, or spend.
 */
export async function fetchTrainerSafeAttendeeNames(
  trainerUserId: string,
  sessionIds: string[]
): Promise<Map<string, { display_name: string }>> {
  const map = new Map<string, { display_name: string }>();
  if (sessionIds.length === 0) return map;

  const service = createServiceRoleClient();
  const { data: trainer } = await service
    .from("trainers")
    .select("id")
    .eq("user_id", trainerUserId)
    .maybeSingle();

  if (!trainer) return map;

  const { data: ownedSessions } = await service
    .from("class_sessions")
    .select("id")
    .eq("trainer_id", trainer.id)
    .in("id", sessionIds);

  const ownedIds = (ownedSessions || []).map((s) => s.id);
  if (ownedIds.length === 0) return map;

  const { data: bookingRows } = await service
    .from("bookings")
    .select("user_id")
    .in("session_id", ownedIds);

  const userIds = Array.from(new Set((bookingRows || []).map((b) => b.user_id).filter(Boolean)));
  if (userIds.length === 0) return map;

  const { data: profiles } = await service
    .from("profiles")
    .select("id, display_name, full_name")
    .in("id", userIds);

  for (const p of profiles || []) {
    const shortName = p.display_name || (p.full_name ? p.full_name.split(" ")[0] : "Member");
    map.set(p.id, { display_name: shortName });
  }
  return map;
}

/**
 * Trainer-scoped member directory: ONLY members who have booked at least one
 * class taught by `trainerUserId`, with email, phone, and spend strictly stripped.
 */
export async function fetchTrainerScopedMembers(trainerUserId: string) {
  const service = createServiceRoleClient();
  const { data: trainer } = await service
    .from("trainers")
    .select("id")
    .eq("user_id", trainerUserId)
    .maybeSingle();

  if (!trainer) return [];

  const { data: sessions } = await service
    .from("class_sessions")
    .select("id")
    .eq("trainer_id", trainer.id);

  const sessionIds = (sessions || []).map((s) => s.id);
  if (sessionIds.length === 0) return [];

  const { data: bookings } = await service
    .from("bookings")
    .select("id, user_id, session_id, status, cancellation_reason, created_at, class_sessions(start_time, class_types(name))")
    .in("session_id", sessionIds)
    .order("created_at", { ascending: false });

  const userIds = Array.from(new Set((bookings || []).map((b) => b.user_id).filter(Boolean)));
  if (userIds.length === 0) return [];

  const [{ data: profiles }, { data: packs }, { data: trials }] = await Promise.all([
    service
      .from("profiles")
      .select("id, display_name, full_name, is_banned, muted_until, created_at")
      .in("id", userIds),
    service
      .from("user_packs")
      .select("id, user_id, remaining_credits, initial_credits, expires_at, status, pack_types(name)")
      .in("user_id", userIds)
      .eq("status", "active"),
    service
      .from("trial_usage")
      .select("user_id, is_flagged_duplicate, is_revoked")
      .in("user_id", userIds),
  ]);

  const bookingsByUser = new Map<string, any[]>();
  for (const b of bookings || []) {
    const arr = bookingsByUser.get(b.user_id) || [];
    arr.push(b);
    bookingsByUser.set(b.user_id, arr);
  }

  const packsByUser = new Map<string, any[]>();
  for (const p of packs || []) {
    const arr = packsByUser.get(p.user_id) || [];
    arr.push(p);
    packsByUser.set(p.user_id, arr);
  }

  const trialByUser = new Map<string, any>();
  for (const t of trials || []) {
    trialByUser.set(t.user_id, t);
  }

  return (profiles || []).map((p) => {
    const userBookings = bookingsByUser.get(p.id) || [];
    const attended = userBookings.filter((b) => b.status === "attended").length;
    const lateOrNoShow = userBookings.filter(
      (b) =>
        b.status === "no_show" ||
        (b.status === "cancelled" && String(b.cancellation_reason || "").toLowerCase().includes("late"))
    ).length;
    const cancelledInWindow = userBookings.filter(
      (b) =>
        b.status === "cancelled" && !String(b.cancellation_reason || "").toLowerCase().includes("late")
    ).length;

    const trial = trialByUser.get(p.id);
    const trialStatus = !trial
      ? "eligible"
      : trial.is_flagged_duplicate
      ? "flagged_duplicate"
      : "used";

    const isMuted = Boolean(p.muted_until && new Date(p.muted_until).getTime() > Date.now());
    const moderationStatus = p.is_banned ? "banned" : isMuted ? "muted" : "active";

    return {
      id: p.id,
      display_name: p.display_name || p.full_name,
      email: null,
      phone: null,
      lifetime_spend_inr: null,
      date_joined: p.created_at ? String(p.created_at).slice(0, 10) : null,
      trial_status: trialStatus,
      moderation_status: moderationStatus,
      muted_until: p.muted_until || null,
      attendance: {
        total_booked: userBookings.length,
        attended,
        cancelled_in_window: cancelledInWindow,
        late_cancelled_no_show: lateOrNoShow,
      },
      emergency_contact: null,
      active_packs: (packsByUser.get(p.id) || []).map((pk: any) => ({
        pack_id: pk.id,
        name: pk.pack_types?.name || "Class Pack",
        credits_remaining: pk.remaining_credits,
      })),
      recent_bookings: userBookings.slice(0, 5).map((b: any) => ({
        booking_id: b.id,
        session_title: b.class_sessions?.class_types?.name || "Yoga Session",
        date: b.class_sessions?.start_time
          ? String(b.class_sessions.start_time).slice(0, 10)
          : String(b.created_at).slice(0, 10),
        status: b.status,
      })),
    };
  });
}

/**
 * Idempotent trainer check-in strictly scoped to bookings in sessions taught
 * by `trainerUserId`.
 */
export async function trainerCheckInBookingInDb(params: {
  bookingId: string;
  trainerUserId: string;
  trainerName: string;
}): Promise<
  | { ok: true; alreadyCheckedIn: boolean; sessionId: string | null; checkInTime: string }
  | { ok: false; status: number; code?: string; error: string }
> {
  const service = createServiceRoleClient();
  const { data: booking, error } = await service
    .from("bookings")
    .select("id, status, session_id, class_sessions(id, status, trainers(user_id))")
    .eq("id", params.bookingId)
    .maybeSingle();

  if (error || !booking) {
    return { ok: false, status: 404, error: "Booking not found." };
  }

  const session = booking.class_sessions as any;
  const sessionTrainerUserId = session?.trainers?.user_id;
  if (!sessionTrainerUserId || sessionTrainerUserId !== params.trainerUserId) {
    return {
      ok: false,
      status: 403,
      error: "Trainers may only check in attendees for their own assigned sessions.",
    };
  }

  if (session?.status === "cancelled") {
    return {
      ok: false,
      status: 409,
      code: "SESSION_CANCELLED_WHILE_OFFLINE",
      error: "Check-in rejected: This class session has been cancelled.",
    };
  }

  if (booking.status === "cancelled") {
    return {
      ok: false,
      status: 409,
      code: "BOOKING_CANCELLED",
      error: "Cannot check in a cancelled booking.",
    };
  }

  const nowIso = new Date().toISOString();
  if (booking.status === "attended") {
    return { ok: true, alreadyCheckedIn: true, sessionId: booking.session_id, checkInTime: nowIso };
  }

  const { error: updErr } = await service
    .from("bookings")
    .update({ status: "attended" })
    .eq("id", params.bookingId);

  if (updErr) {
    return { ok: false, status: 500, error: updErr.message };
  }

  await recordStudioAuditLog({
    actorId: params.trainerUserId,
    actorRole: "trainer",
    action: "booking_check_in",
    resourceTable: "bookings",
    resourceId: params.bookingId,
    oldData: { status: booking.status },
    newData: { status: "attended", checked_in_by: params.trainerName, checked_in_at: nowIso },
  });

  return { ok: true, alreadyCheckedIn: false, sessionId: booking.session_id, checkInTime: nowIso };
}

/**
 * Manual front-desk/management walk-in booking persisted to Postgres.
 * Supports pack credit deduction (via atomic `deduct_credits_for_booking` RPC),
 * cash drop-in, or complimentary spot.
 */
export async function createWalkInBookingInDb(params: {
  sessionId: string;
  userId: string;
  paymentMode: "pack_credit" | "cash_drop_in" | "complimentary";
  autoCheckIn: boolean;
  notes?: string;
  actorId: string;
  actorRole: string;
  actorName: string;
}): Promise<
  | {
      ok: true;
      bookingId: string;
      status: "confirmed" | "attended";
      creditsDeducted: number;
      remainingCredits: number | null;
      userPackId: string | null;
    }
  | { ok: false; status: number; error: string }
> {
  const service = createServiceRoleClient();

  const [{ data: profile }, { data: session }] = await Promise.all([
    service.from("profiles").select("id, full_name, is_banned").eq("id", params.userId).maybeSingle(),
    service
      .from("class_sessions")
      .select("id, capacity, status, start_time, class_types(name)")
      .eq("id", params.sessionId)
      .maybeSingle(),
  ]);

  if (!profile) {
    return { ok: false, status: 404, error: "Member profile not found." };
  }
  if (profile.is_banned) {
    return { ok: false, status: 403, error: "Member account is suspended from booking." };
  }
  if (!session) {
    return { ok: false, status: 404, error: "Class session not found." };
  }
  if (session.status === "cancelled") {
    return { ok: false, status: 409, error: "Cannot book a walk-in into a cancelled session." };
  }

  // Check duplicate active booking for this member in this session
  const { data: existing } = await service
    .from("bookings")
    .select("id, status")
    .eq("session_id", params.sessionId)
    .eq("user_id", params.userId)
    .in("status", ["confirmed", "attended"])
    .maybeSingle();

  if (existing) {
    return {
      ok: false,
      status: 409,
      error: "Member is already booked in this class session.",
    };
  }

  // Check real capacity
  const { count: activeCount } = await service
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("session_id", params.sessionId)
    .in("status", ["confirmed", "attended"]);

  if ((activeCount || 0) >= session.capacity) {
    return {
      ok: false,
      status: 409,
      error: `Session is at full capacity (${activeCount}/${session.capacity}).`,
    };
  }

  let bookingId = "";
  let creditsDeducted = 0;
  let remainingCredits: number | null = null;
  let userPackId: string | null = null;
  const finalStatus: "confirmed" | "attended" = params.autoCheckIn ? "attended" : "confirmed";

  if (params.paymentMode === "pack_credit") {
    const nowIso = new Date().toISOString();
    const { data: activePacks } = await service
      .from("user_packs")
      .select("id, remaining_credits, expires_at")
      .eq("user_id", params.userId)
      .eq("status", "active")
      .gt("remaining_credits", 0)
      .gt("expires_at", nowIso)
      .order("expires_at", { ascending: true })
      .limit(1);

    const chosenPack = activePacks?.[0];
    if (!chosenPack) {
      return {
        ok: false,
        status: 402,
        error: "Member has no active class pack with remaining credits.",
      };
    }

    const { data: rpcBookingId, error: rpcErr } = await service.rpc("deduct_credits_for_booking", {
      p_user_id: params.userId,
      p_session_id: params.sessionId,
      p_user_pack_id: chosenPack.id,
    });

    if (rpcErr || !rpcBookingId) {
      return {
        ok: false,
        status: 400,
        error: rpcErr?.message || "Failed to deduct class pack credit for walk-in.",
      };
    }

    bookingId = String(rpcBookingId);
    creditsDeducted = 1;
    userPackId = chosenPack.id;
    remainingCredits = Math.max(0, chosenPack.remaining_credits - 1);

    if (params.autoCheckIn) {
      await service.from("bookings").update({ status: "attended" }).eq("id", bookingId);
    }
  } else {
    const { data: inserted, error: insErr } = await service
      .from("bookings")
      .insert({
        user_id: params.userId,
        booking_type: "class_session",
        session_id: params.sessionId,
        status: finalStatus,
        is_trial: false,
        credits_deducted: 0,
      })
      .select("id")
      .single();

    if (insErr || !inserted) {
      return { ok: false, status: 500, error: insErr?.message || "Failed to create walk-in booking." };
    }
    bookingId = inserted.id;
  }

  await recordStudioAuditLog({
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: "manual_walk_in_booking",
    resourceTable: "bookings",
    resourceId: bookingId,
    newData: {
      session_id: params.sessionId,
      member_id: params.userId,
      member_name: profile.full_name,
      payment_mode: params.paymentMode,
      status: finalStatus,
      credits_deducted: creditsDeducted,
      notes: params.notes?.trim() || null,
      staff_name: params.actorName,
    },
  });

  return {
    ok: true,
    bookingId,
    status: finalStatus,
    creditsDeducted,
    remainingCredits,
    userPackId,
  };
}

/**
 * Management late-cancellation override: restores forfeited credit to the
 * member's `user_packs`, writes an immutable `credit_ledger` entry, records the
 * mandatory reason on `bookings` and `audit_logs`, and prevents double-refunds.
 */
export async function overrideLateCancelRefundInDb(params: {
  bookingId: string;
  reason: string;
  actorId: string;
  actorRole: string;
  actorName: string;
}): Promise<
  | {
      ok: true;
      bookingId: string;
      memberId: string;
      creditRestored: number;
      balanceBefore: number;
      balanceAfter: number;
      ledgerEntryId: string;
      auditId: string | null;
    }
  | { ok: false; status: number; error: string }
> {
  const service = createServiceRoleClient();
  const cleanReason = params.reason.trim();

  const { data: booking, error: bookErr } = await service
    .from("bookings")
    .select("id, user_id, user_pack_id, status, credits_deducted, cancellation_reason")
    .eq("id", params.bookingId)
    .maybeSingle();

  if (bookErr || !booking) {
    return { ok: false, status: 404, error: "Booking not found." };
  }

  if (booking.status !== "cancelled") {
    return {
      ok: false,
      status: 400,
      error: "Only cancelled bookings are eligible for a late-cancellation refund override.",
    };
  }

  if (!booking.user_pack_id || !booking.credits_deducted || booking.credits_deducted <= 0) {
    return {
      ok: false,
      status: 400,
      error: "This booking did not consume a class pack credit; nothing to restore.",
    };
  }

  // Prevent double refund: check credit_ledger & audit_logs
  const [{ data: existingRefund }, { data: existingOverride }] = await Promise.all([
    service
      .from("credit_ledger")
      .select("id")
      .eq("reference_id", booking.id)
      .eq("entry_type", "cancellation_refund")
      .gt("amount", 0)
      .maybeSingle(),
    service
      .from("audit_logs")
      .select("id")
      .eq("resource_table", "bookings")
      .eq("resource_id", booking.id)
      .eq("action", "override_late_cancellation_refund")
      .maybeSingle(),
  ]);

  if (existingRefund || existingOverride) {
    return {
      ok: false,
      status: 409,
      error: "Credit for this cancelled booking has already been refunded/overridden.",
    };
  }

  const { data: pack, error: packErr } = await service
    .from("user_packs")
    .select("id, remaining_credits, status")
    .eq("id", booking.user_pack_id)
    .single();

  if (packErr || !pack) {
    return { ok: false, status: 404, error: "Associated member class pack not found." };
  }

  const { data: memberProfile } = await service
    .from("profiles")
    .select("full_name, display_name")
    .eq("id", booking.user_id)
    .maybeSingle();

  const creditToRestore = booking.credits_deducted;
  const balanceBefore = pack.remaining_credits;
  const balanceAfter = balanceBefore + creditToRestore;

  const { error: packUpdErr } = await service
    .from("user_packs")
    .update({
      remaining_credits: balanceAfter,
      status: "active",
    })
    .eq("id", pack.id);

  if (packUpdErr) {
    return { ok: false, status: 500, error: packUpdErr.message };
  }

  const { data: ledgerRow, error: ledgerErr } = await service
    .from("credit_ledger")
    .insert({
      user_id: booking.user_id,
      user_pack_id: pack.id,
      amount: creditToRestore,
      entry_type: "cancellation_refund",
      reference_id: booking.id,
      reason: `Late-cancel override: ${cleanReason}`,
      balance_after: balanceAfter,
      created_by: params.actorId,
    })
    .select("id")
    .single();

  if (ledgerErr || !ledgerRow) {
    // Roll back pack update on ledger failure
    await service
      .from("user_packs")
      .update({ remaining_credits: balanceBefore, status: pack.status })
      .eq("id", pack.id);
    return { ok: false, status: 500, error: ledgerErr?.message || "Failed to write credit ledger." };
  }

  const updatedCancellationNote = booking.cancellation_reason
    ? `${booking.cancellation_reason} | [OVERRIDE REFUNDED: ${cleanReason}]`
    : `[OVERRIDE REFUNDED: ${cleanReason}]`;

  await service
    .from("bookings")
    .update({ cancellation_reason: updatedCancellationNote })
    .eq("id", booking.id);

  const audit = await recordStudioAuditLog({
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: "override_late_cancellation_refund",
    resourceTable: "bookings",
    resourceId: booking.id,
    oldData: { remaining_credits: balanceBefore, status: booking.status },
    newData: {
      member_id: booking.user_id,
      member_name: memberProfile?.full_name || memberProfile?.display_name || booking.user_id,
      user_pack_id: pack.id,
      credit_delta: creditToRestore,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      reason: cleanReason,
      staff_name: params.actorName,
      ledger_entry_id: ledgerRow.id,
    },
  });

  return {
    ok: true,
    bookingId: booking.id,
    memberId: booking.user_id,
    creditRestored: creditToRestore,
    balanceBefore,
    balanceAfter,
    ledgerEntryId: ledgerRow.id,
    auditId: audit?.id || null,
  };
}

/**
 * Real Postgres manual credit adjustment with DB-enforced front-desk daily cap
 * (±2 cumulative absolute credits per member per IST calendar day).
 */
export async function adjustMemberCreditsInDb(params: {
  memberId: string;
  creditDelta: number;
  reason: string;
  userPackId?: string;
  actorId: string;
  actorRole: string;
  actorName: string;
  isFrontDeskCapped: boolean;
}): Promise<
  | {
      ok: true;
      memberId: string;
      memberName: string;
      userPackId: string;
      creditDelta: number;
      balanceBefore: number;
      balanceAfter: number;
      cumulativeDailyTotal?: number;
      dailyCap: number | "unlimited";
      ledgerEntryId: string;
      auditId: string | null;
    }
  | {
      ok: false;
      status: number;
      error: string;
      currentTodayCredits?: number;
      attemptedCredits?: number;
      dailyCap?: number;
    }
> {
  const service = createServiceRoleClient();
  const cleanReason = params.reason.trim();

  const { data: profile } = await service
    .from("profiles")
    .select("id, full_name, display_name")
    .eq("id", params.memberId)
    .maybeSingle();

  if (!profile) {
    return { ok: false, status: 404, error: "Member profile not found." };
  }

  let currentTodayCredits = 0;
  if (params.isFrontDeskCapped) {
    const dayStartIso = getIstDayStartIso();
    const { data: todayAudits, error: auditQueryErr } = await service
      .from("audit_logs")
      .select("new_data")
      .eq("action", "manual_credit_adjustment")
      .eq("actor_role", "front_desk")
      .gte("created_at", dayStartIso);

    if (auditQueryErr) {
      return { ok: false, status: 500, error: "Failed to verify daily front-desk credit cap." };
    }

    for (const row of todayAudits || []) {
      const nd = row.new_data as Record<string, any> | null;
      if (nd?.member_id === params.memberId) {
        currentTodayCredits += Math.abs(Number(nd.credit_delta || 0));
      }
    }

    const proposedTotal = currentTodayCredits + Math.abs(params.creditDelta);
    if (proposedTotal > 2) {
      return {
        ok: false,
        status: 403,
        error: `Front desk daily cumulative adjustment cap exceeded: Front desk is capped at ±2 credits per member per IST calendar day. Member already has ${currentTodayCredits} credit adjustment(s) today (attempted: ${params.creditDelta > 0 ? "+" : ""}${params.creditDelta}, proposed daily total: ${proposedTotal}). Manager or Owner authorization required.`,
        currentTodayCredits,
        attemptedCredits: params.creditDelta,
        dailyCap: 2,
      };
    }
  }

  // Locate target user_pack
  let targetPack: any = null;
  if (params.userPackId) {
    const { data } = await service
      .from("user_packs")
      .select("id, user_id, remaining_credits, initial_credits, status, expires_at")
      .eq("id", params.userPackId)
      .eq("user_id", params.memberId)
      .maybeSingle();
    targetPack = data;
    if (!targetPack) {
      return { ok: false, status: 404, error: "Specified class pack not found for this member." };
    }
  } else {
    const { data: memberPacks } = await service
      .from("user_packs")
      .select("id, user_id, remaining_credits, initial_credits, status, expires_at")
      .eq("user_id", params.memberId)
      .order("expires_at", { ascending: false });

    targetPack =
      (memberPacks || []).find((p) => p.status === "active") ||
      (memberPacks || [])[0] ||
      null;
  }

  let balanceBefore = 0;
  let balanceAfter = 0;
  let packId = "";
  let createdFreshPack = false;

  if (!targetPack) {
    if (params.creditDelta < 0) {
      return {
        ok: false,
        status: 400,
        error: "Member has no active class pack to deduct credits from.",
      };
    }

    // Create a 30-day goodwill credit pack tied to an existing pack_type
    const { data: fallbackType } = await service
      .from("pack_types")
      .select("id")
      .order("credits", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!fallbackType) {
      return {
        ok: false,
        status: 400,
        error: "No pack tier configured in database to attach goodwill credits.",
      };
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    const { data: newPack, error: createPackErr } = await service
      .from("user_packs")
      .insert({
        user_id: params.memberId,
        pack_type_id: fallbackType.id,
        initial_credits: params.creditDelta,
        remaining_credits: params.creditDelta,
        expires_at: expiresAt.toISOString(),
        status: "active",
      })
      .select("id, remaining_credits")
      .single();

    if (createPackErr || !newPack) {
      return { ok: false, status: 500, error: createPackErr?.message || "Failed to create credit pack." };
    }

    packId = newPack.id;
    balanceBefore = 0;
    balanceAfter = params.creditDelta;
    createdFreshPack = true;
  } else {
    balanceBefore = Number(targetPack.remaining_credits || 0);
    balanceAfter = balanceBefore + params.creditDelta;

    if (balanceAfter < 0) {
      return {
        ok: false,
        status: 400,
        error: `Cannot deduct ${Math.abs(params.creditDelta)} credit(s): member only has ${balanceBefore} credit(s) remaining.`,
      };
    }

    packId = targetPack.id;
    const { error: updPackErr } = await service
      .from("user_packs")
      .update({
        remaining_credits: balanceAfter,
        status: balanceAfter > 0 ? "active" : "depleted",
      })
      .eq("id", packId);

    if (updPackErr) {
      return { ok: false, status: 500, error: updPackErr.message };
    }
  }

  const { data: ledgerRow, error: ledgerErr } = await service
    .from("credit_ledger")
    .insert({
      user_id: params.memberId,
      user_pack_id: packId,
      amount: params.creditDelta,
      entry_type: "admin_adjustment",
      reason: cleanReason,
      balance_after: balanceAfter,
      created_by: params.actorId,
    })
    .select("id")
    .single();

  if (ledgerErr || !ledgerRow) {
    // Compensating rollback
    if (createdFreshPack) {
      await service.from("user_packs").delete().eq("id", packId);
    } else if (targetPack) {
      await service
        .from("user_packs")
        .update({ remaining_credits: balanceBefore, status: targetPack.status })
        .eq("id", packId);
    }
    return { ok: false, status: 500, error: ledgerErr?.message || "Failed to write credit ledger entry." };
  }

  const memberName = profile.full_name || profile.display_name || params.memberId;
  const audit = await recordStudioAuditLog({
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: "manual_credit_adjustment",
    resourceTable: "credit_ledger",
    resourceId: ledgerRow.id,
    oldData: { balance_before: balanceBefore, user_pack_id: packId },
    newData: {
      member_id: params.memberId,
      member_name: memberName,
      user_pack_id: packId,
      credit_delta: params.creditDelta,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      reason: cleanReason,
      staff_name: params.actorName,
    },
  });

  const newDailyTotal = params.isFrontDeskCapped
    ? currentTodayCredits + Math.abs(params.creditDelta)
    : undefined;

  return {
    ok: true,
    memberId: params.memberId,
    memberName,
    userPackId: packId,
    creditDelta: params.creditDelta,
    balanceBefore,
    balanceAfter,
    cumulativeDailyTotal: newDailyTotal,
    dailyCap: params.isFrontDeskCapped ? 2 : "unlimited",
    ledgerEntryId: ledgerRow.id,
    auditId: audit?.id || null,
  };
}

/**
 * Persists feedback resolution status in real Postgres `feedback` table +
 * records resolution notes/actor in `audit_logs` (and native columns if present).
 */
export async function updateFeedbackStatusInDb(params: {
  feedbackId: string;
  status: "pending" | "reviewed" | "resolved";
  resolutionNotes?: string | null;
  actorId: string;
  actorRole: string;
  actorName: string;
}): Promise<
  | {
      ok: true;
      feedback: Record<string, any>;
      resolvedAt: string | null;
    }
  | { ok: false; status: number; error: string }
> {
  const service = createServiceRoleClient();
  const { data: existing, error: fetchErr } = await service
    .from("feedback")
    .select("*")
    .eq("id", params.feedbackId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { ok: false, status: 404, error: "Feedback record not found." };
  }

  const nowIso = new Date().toISOString();
  const cleanNotes = params.resolutionNotes?.trim() || null;
  const resolvedAt = params.status === "resolved" ? nowIso : null;

  // Attempt native resolution columns first (post-Migration 07), fall back cleanly to `status` only
  let updatedRow: any = null;
  const fullUpdate: Record<string, any> = { status: params.status };
  if (cleanNotes !== null) fullUpdate.resolution_notes = cleanNotes;
  if (params.status === "resolved") {
    fullUpdate.resolved_by = params.actorId;
    fullUpdate.resolved_at = nowIso;
  }

  const attemptFull = await service
    .from("feedback")
    .update(fullUpdate)
    .eq("id", params.feedbackId)
    .select("*")
    .single();

  if (!attemptFull.error && attemptFull.data) {
    updatedRow = attemptFull.data;
  } else {
    const fallbackUpdate = await service
      .from("feedback")
      .update({ status: params.status })
      .eq("id", params.feedbackId)
      .select("*")
      .single();

    if (fallbackUpdate.error || !fallbackUpdate.data) {
      return {
        ok: false,
        status: 500,
        error: fallbackUpdate.error?.message || "Failed to update feedback status.",
      };
    }
    updatedRow = fallbackUpdate.data;
  }

  await recordStudioAuditLog({
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: "feedback_status_updated",
    resourceTable: "feedback",
    resourceId: params.feedbackId,
    oldData: { status: existing.status },
    newData: {
      status: params.status,
      resolution_notes: cleanNotes,
      resolved_by: params.actorName,
      resolved_by_id: params.actorId,
      resolved_at: resolvedAt || nowIso,
    },
  });

  return {
    ok: true,
    feedback: {
      ...updatedRow,
      resolution_notes: updatedRow.resolution_notes ?? cleanNotes ?? undefined,
      resolved_by: params.actorName,
      resolved_at: updatedRow.resolved_at ?? resolvedAt ?? undefined,
    },
    resolvedAt,
  };
}

/**
 * Management-only creation of a studio feedback record in real Postgres.
 */
export async function createFeedbackInDb(params: {
  userId?: string | null;
  targetType: "booking" | "cafe_order" | "trainer" | "overall";
  targetId?: string | null;
  rating: number;
  comments: string;
  tags?: string[];
  source?: string;
  actorId: string;
  actorRole: string;
}) {
  const service = createServiceRoleClient();
  const sentiment =
    params.rating >= 4 ? "positive" : params.rating <= 2 ? "negative" : "neutral";

  const { data, error } = await service
    .from("feedback")
    .insert({
      user_id: params.userId || params.actorId,
      target_type: params.targetType,
      target_id: params.targetId || null,
      rating: params.rating,
      comments: params.comments.trim(),
      tags: (params.tags || []).map((t) => t.trim()).filter(Boolean),
      source: params.source || "web",
      sentiment,
      status: "pending",
    })
    .select("*")
    .single();

  if (error || !data) {
    return { ok: false as const, status: 400, error: error?.message || "Failed to save feedback." };
  }

  return { ok: true as const, feedback: data };
}
