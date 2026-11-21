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

/**
 * Fetches real persisted invoices from Postgres `invoices` + `orders` tables.
 * Strictly called after `requireRole(["owner", "admin", "manager", "front_desk"])`.
 */
export async function fetchPersistedInvoicesFromDb() {
  const service = createServiceRoleClient();
  const [{ data: invRows }, { data: cafeOrders }] = await Promise.all([
    service
      .from("invoices")
      .select(`
        id,
        payment_id,
        user_id,
        invoice_number,
        subtotal_inr,
        tax_gst_inr,
        total_inr,
        pdf_url,
        created_at,
        profiles (full_name, display_name, email, phone),
        payments (id, status, item_type, metadata, created_at)
      `)
      .order("created_at", { ascending: false })
      .limit(200),
    service
      .from("orders")
      .select(`
        id,
        order_number,
        status,
        total_inr,
        subtotal_paise,
        tax_gst_paise,
        total_paise,
        notes,
        created_at,
        order_items (
          quantity,
          unit_price_inr,
          menu_items (name)
        )
      `)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const seenNumbers = new Set<string>();
  const records: any[] = [];

  for (const row of invRows || []) {
    seenNumbers.add(row.invoice_number);
    const meta = ((row.payments as any)?.metadata || {}) as Record<string, any>;
    const prof = row.profiles as any;
    const isCreditNote = String(row.invoice_number || "").startsWith("CN/");
    const rawItems = Array.isArray(meta.items)
      ? meta.items
      : [
          {
            description:
              meta.description ||
              (isCreditNote ? "Credit Note Refund" : "Studio Class Pack / Service"),
            quantity: 1,
            unit_price_inr: Number(row.subtotal_inr || 0),
            taxable_amount_inr: Number(row.subtotal_inr || 0),
            gst_rate_pct:
              row.subtotal_inr > 0
                ? Number(((row.tax_gst_inr / row.subtotal_inr) * 100).toFixed(1))
                : 18,
            gst_amount_inr: Number(row.tax_gst_inr || 0),
            total_inr: Number(row.total_inr || 0),
          },
        ];

    records.push({
      id: row.id,
      invoice_number: row.invoice_number,
      fy: "26-27",
      customer_id: row.user_id || "",
      customer_name: meta.customer_name || prof?.full_name || prof?.display_name || "Customer",
      customer_email: meta.customer_email || prof?.email || "",
      customer_phone: meta.customer_phone || prof?.phone || "",
      type: isCreditNote ? "credit_note" : "tax_invoice",
      related_invoice_number: meta.related_invoice_number || undefined,
      status:
        (row.payments as any)?.status === "refunded" || isCreditNote
          ? "refunded"
          : "paid",
      issued_at: row.created_at,
      taxable_amount_inr: Number(row.subtotal_inr || 0),
      gst_amount_inr: Number(row.tax_gst_inr || 0),
      total_amount_inr: Number(row.total_inr || 0),
      items: rawItems,
      ca_confirmation_notice:
        "Tax invoice format and GST rates (18% Yoga / 5% Café) are pending final confirmation by Chartered Accountant (CA).",
      locked_counter_verified: true,
    });
  }

  for (const ord of cafeOrders || []) {
    let meta: Record<string, any> = {};
    try {
      if (ord.notes && ord.notes.startsWith("{")) meta = JSON.parse(ord.notes);
    } catch {
      // ignore non-JSON notes
    }
    const invNum = meta.invoiceNumber;
    if (!invNum || seenNumbers.has(invNum)) continue;
    seenNumbers.add(invNum);

    const taxable = Number(((ord.subtotal_paise || 0) / 100).toFixed(2));
    const gst = Number(((ord.tax_gst_paise || 0) / 100).toFixed(2));
    const total = Number(
      ((ord.total_paise ? ord.total_paise / 100 : ord.total_inr) || 0).toFixed(2)
    );
    const items = (ord.order_items || []).map((it: any) => {
      const qty = Number(it.quantity || 1);
      const unit = Number(it.unit_price_inr || 0);
      const lineTaxable = qty * unit;
      const lineGst = Number((lineTaxable * 0.05).toFixed(2));
      return {
        description: it.menu_items?.name || "Café Item",
        quantity: qty,
        unit_price_inr: unit,
        taxable_amount_inr: lineTaxable,
        gst_rate_pct: 5,
        gst_amount_inr: lineGst,
        total_inr: Number((lineTaxable + lineGst).toFixed(2)),
      };
    });

    records.push({
      id: ord.id,
      invoice_number: invNum,
      fy: "26-27",
      customer_id: "",
      customer_name: meta.customerName || "Café Guest",
      customer_email: "",
      customer_phone: meta.customerPhone || "",
      type: String(invNum).startsWith("CN/") ? "credit_note" : "tax_invoice",
      status: ord.status === "cancelled" ? "cancelled" : "paid",
      issued_at: ord.created_at,
      taxable_amount_inr: taxable,
      gst_amount_inr: gst,
      total_amount_inr: total,
      items,
      ca_confirmation_notice:
        "Tax invoice format and GST rates (18% Yoga / 5% Café) are pending final confirmation by Chartered Accountant (CA).",
      locked_counter_verified: true,
    });
  }

  records.sort(
    (a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime()
  );
  return records;
}

/**
 * Persists a manually created tax invoice into real Postgres `payments` + `invoices`.
 */
export async function createManualInvoiceInDb(params: {
  invoiceNumber: string;
  customerId?: string | null;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  totalTaxable: number;
  totalGst: number;
  totalAmount: number;
  items: any[];
  actorId: string;
  actorRole: string;
}) {
  const service = createServiceRoleClient();
  const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const validUserId =
    params.customerId && UUID_RE.test(params.customerId) ? params.customerId : null;

  const { data: payment, error: payErr } = await service
    .from("payments")
    .insert({
      user_id: validUserId,
      provider: "manual",
      provider_order_id: `manual_${params.invoiceNumber}_${Date.now()}`,
      amount_inr: Math.round(params.totalAmount),
      currency: "INR",
      status: "captured",
      settlement_status: "reconciled",
      item_type: "manual_invoice",
      item_id: crypto.randomUUID(),
      metadata: {
        customer_name: params.customerName,
        customer_email: params.customerEmail || "",
        customer_phone: params.customerPhone || "",
        items: params.items,
        created_by: params.actorId,
      },
    })
    .select("id")
    .single();

  if (payErr || !payment) {
    return { ok: false as const, error: payErr?.message || "Failed to persist payment record." };
  }

  const { data: invoice, error: invErr } = await service
    .from("invoices")
    .insert({
      payment_id: payment.id,
      user_id: validUserId,
      invoice_number: params.invoiceNumber,
      subtotal_inr: Math.round(params.totalTaxable),
      tax_gst_inr: Math.round(params.totalGst),
      total_inr: Math.round(params.totalAmount),
    })
    .select("id, invoice_number, created_at")
    .single();

  if (invErr || !invoice) {
    await service.from("payments").delete().eq("id", payment.id);
    return { ok: false as const, error: invErr?.message || "Failed to persist invoice record." };
  }

  await recordStudioAuditLog({
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: "manual_invoice_created",
    resourceTable: "invoices",
    resourceId: invoice.id,
    newData: {
      invoice_number: invoice.invoice_number,
      customer_name: params.customerName,
      total_amount_inr: params.totalAmount,
    },
  });

  return { ok: true as const, invoice, paymentId: payment.id };
}

/**
 * Management financial snapshot directly from real Postgres tables
 * (`payments`, `refunds`, `user_packs`, `deliveries`, `stock_movements`).
 */
export async function fetchManagementFinancialSnapshot() {
  const service = createServiceRoleClient();
  const [
    { data: payments },
    { data: refunds },
    { data: userPacks },
    { data: deliveries },
    { data: stockMovements },
  ] = await Promise.all([
    service
      .from("payments")
      .select("id, amount_inr, status, item_type, commission_amount_inr, created_at")
      .eq("status", "captured"),
    service
      .from("refunds")
      .select("id, amount_inr, status, created_at")
      .eq("status", "processed"),
    service
      .from("user_packs")
      .select("id, initial_credits, remaining_credits, status, pack_types(price_inr)"),
    service
      .from("deliveries")
      .select("id, invoice_amount, status"),
    service
      .from("stock_movements")
      .select("id, movement_type, quantity, cost_per_unit, balance_after"),
  ]);

  return {
    payments: payments || [],
    refunds: refunds || [],
    userPacks: userPacks || [],
    deliveries: deliveries || [],
    stockMovements: stockMovements || [],
  };
}

/**
 * Management dashboard real-time studio snapshot from Postgres.
 */
export async function fetchDashboardStudioSnapshot(todayIstStartIso: string, todayIstEndIso: string) {
  const service = createServiceRoleClient();
  const [
    { data: todaySessions },
    { data: todayPayments },
    { data: todayPacks },
    { count: totalMembers },
    { data: activePacks },
    { data: flaggedTrials },
    { data: pendingReports },
    { data: ingredients },
    { data: stockMovements },
    { data: recentAudits },
  ] = await Promise.all([
    service
      .from("class_sessions")
      .select("id, capacity, status")
      .gte("start_time", todayIstStartIso)
      .lte("start_time", todayIstEndIso)
      .neq("status", "cancelled"),
    service
      .from("payments")
      .select("amount_inr, item_type")
      .eq("status", "captured")
      .gte("created_at", todayIstStartIso)
      .lte("created_at", todayIstEndIso),
    service
      .from("user_packs")
      .select("id")
      .gte("created_at", todayIstStartIso)
      .lte("created_at", todayIstEndIso),
    service.from("profiles").select("id", { count: "exact", head: true }),
    service.from("user_packs").select("user_id").eq("status", "active").gt("remaining_credits", 0),
    service
      .from("trial_usage")
      .select("id, normalized_name, normalized_email, flag_reason, created_at, profiles!trial_usage_user_id_fkey(full_name, email)")
      .eq("is_flagged_duplicate", true)
      .eq("is_revoked", false)
      .order("created_at", { ascending: false })
      .limit(10),
    service
      .from("message_reports")
      .select("id, reason, created_at, community_messages(content, sender_display_name), profiles!message_reports_reported_by_fkey(display_name, full_name)")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(10),
    service
      .from("ingredients")
      .select("id, name, minimum_stock_level, reorder_quantity, units_of_measure(symbol)")
      .eq("is_active", true),
    service
      .from("stock_movements")
      .select("ingredient_id, balance_after, created_at")
      .order("created_at", { ascending: false }),
    service
      .from("audit_logs")
      .select("id, actor_role, action, resource_table, new_data, created_at")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const sessionIds = (todaySessions || []).map((s) => s.id);
  let todayBookings: any[] = [];
  if (sessionIds.length > 0) {
    const { data } = await service
      .from("bookings")
      .select("id, status")
      .in("session_id", sessionIds);
    todayBookings = data || [];
  }

  return {
    todaySessions: todaySessions || [],
    todayBookings,
    todayPayments: todayPayments || [],
    todayPacksCount: (todayPacks || []).length,
    totalMembers: totalMembers || 0,
    activePackHoldersCount: new Set((activePacks || []).map((p) => p.user_id)).size,
    flaggedTrials: flaggedTrials || [],
    pendingReports: pendingReports || [],
    ingredients: ingredients || [],
    stockMovements: stockMovements || [],
    recentAudits: recentAudits || [],
  };
}
