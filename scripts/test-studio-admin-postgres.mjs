#!/usr/bin/env node
/**
 * Real Supabase Postgres Integration Test Suite — Studio Admin
 *
 * Verifies end-to-end against real Supabase Postgres + running Next.js app:
 *   1. Production seed guards (seed-data.mjs & seed-demo-accounts.mjs)
 *   2. Bookings: daily roster, manual walk-in booking, idempotent check-in,
 *      late-cancel override with mandatory reason & anti-double-refund
 *   3. Feedback: ratings/comments CRUD + resolution status persistence
 *   4. Packs & Members: real Postgres profiles/packs/attendance, trainer PII
 *      masking, pack tier CRUD, manual credit adjustments with DB-backed
 *      front-desk ±2/day cap vs uncapped management, and owner audit report
 *
 * Usage:
 *   node scripts/test-studio-admin-postgres.mjs [BASE_URL]
 */

import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

// Load .env.local
try {
  const envContent = fs.readFileSync(".env.local", "utf8");
  for (const line of envContent.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[k]) process.env[k] = v;
    }
  }
} catch {
  // ignore
}

const BASE_URL = (process.argv[2] || "http://127.0.0.1:3099").replace(/\/$/, "");
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed++;
    console.log(`  ✅ ${msg}`);
  } else {
    failed++;
    console.error(`  ❌ FAIL: ${msg}`);
  }
}

function getTodayIst() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function extractCookieHeader(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return raw.map((c) => c.split(";")[0]).join("; ");
}

async function login(email, password = "demo1234") {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    redirect: "manual",
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, cookie: extractCookieHeader(res) };
}

async function api(method, path, cookie, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, headers: res.headers };
}

async function main() {
  console.log(`\n🧘 Running Studio Admin Real Postgres Integration Suite against ${BASE_URL}\n`);

  // Track created fixture IDs for guaranteed cleanup
  const cleanup = {
    sessionIds: [],
    bookingIds: [],
    feedbackIds: [],
    packTypeIds: [],
    auditIds: [],
    ledgerIds: [],
    memberPackSnapshot: null,
    memberId: null,
  };

  try {
    // =========================================================================
    // 1. PRODUCTION SEED GUARDS
    // =========================================================================
    console.log("[1/5] Testing production seed guards...");
    const seedSrc = fs.readFileSync("scripts/seed-data.mjs", "utf8");
    assert(
      !seedSrc.includes("createUser") && !seedSrc.includes("demo1234"),
      "seed-data.mjs never creates auth users or demo passwords"
    );

    const guard1 = spawnSync("node", ["scripts/seed-data.mjs"], {
      env: { ...process.env, NODE_ENV: "production", ALLOW_NON_PROD_SEED: "I_CONFIRM_NOT_PRODUCTION" },
      encoding: "utf8",
    });
    assert(
      guard1.status !== 0 && /REFUSED/i.test(guard1.stderr),
      "seed-data.mjs refuses to run when NODE_ENV=production (even with override flag)"
    );

    const guard2 = spawnSync("node", ["scripts/seed-data.mjs"], {
      env: { ...process.env, VERCEL_ENV: "production", ALLOW_NON_PROD_SEED: "I_CONFIRM_NOT_PRODUCTION" },
      encoding: "utf8",
    });
    assert(
      guard2.status !== 0 && /REFUSED/i.test(guard2.stderr),
      "seed-data.mjs refuses to run when VERCEL_ENV=production"
    );

    const envNoOverride = { ...process.env };
    delete envNoOverride.ALLOW_NON_PROD_SEED;
    delete envNoOverride.NODE_ENV;
    delete envNoOverride.VERCEL_ENV;
    const guard3 = spawnSync("node", ["scripts/seed-data.mjs"], {
      env: envNoOverride,
      encoding: "utf8",
    });
    assert(
      guard3.status !== 0 && /REFUSED/i.test(guard3.stderr),
      "seed-data.mjs refuses remote Supabase URL without explicit ALLOW_NON_PROD_SEED confirmation"
    );

    const guard4 = spawnSync("node", ["scripts/seed-demo-accounts.mjs"], {
      env: { ...process.env, NODE_ENV: "production", ALLOW_NON_PROD_SEED: "I_CONFIRM_NOT_PRODUCTION" },
      encoding: "utf8",
    });
    assert(
      guard4.status !== 0 && /REFUSED/i.test(guard4.stderr),
      "seed-demo-accounts.mjs refuses to create demo users when NODE_ENV=production"
    );

    // =========================================================================
    // 2. AUTHENTICATE REAL SUPABASE ACCOUNTS
    // =========================================================================
    console.log("\n[2/5] Authenticating real Supabase staff & member accounts...");
    const owner = await login("owner@ampm.com");
    const manager = await login("manager@ampm.com");
    const frontDesk = await login("frontdesk@ampm.com");
    const trainer = await login("trainer@ampm.com");
    const kitchen = await login("kitchen@ampm.com");
    const member = await login("member@ampm.com");

    assert(owner.status === 200, "Logged in as real Supabase owner");
    assert(manager.status === 200, "Logged in as real Supabase manager");
    assert(frontDesk.status === 200, "Logged in as real Supabase front_desk");
    assert(trainer.status === 200, "Logged in as real Supabase trainer");
    assert(kitchen.status === 200, "Logged in as real Supabase kitchen_staff");
    assert(member.status === 200, "Logged in as real Supabase member");

    const memberId = member.data.user.id;
    cleanup.memberId = memberId;

    // Snapshot member@ampm.com's active pack so we can restore exact balance after test
    const { data: initialPacks } = await db
      .from("user_packs")
      .select("id, remaining_credits, status")
      .eq("user_id", memberId)
      .order("expires_at", { ascending: false })
      .limit(1);

    assert(initialPacks && initialPacks.length > 0, "member@ampm.com has an active Postgres user_pack");
    const memberPack = initialPacks[0];
    cleanup.memberPackSnapshot = { ...memberPack };

    // Ensure at least 5 credits for test operations
    if (memberPack.remaining_credits < 5) {
      await db.from("user_packs").update({ remaining_credits: 10, status: "active" }).eq("id", memberPack.id);
      memberPack.remaining_credits = 10;
    }

    // =========================================================================
    // 3. BOOKINGS: DAILY ROSTER, WALK-IN, IDEMPOTENT CHECK-IN, LATE-CANCEL OVERRIDE
    // =========================================================================
    console.log("\n[3/5] Testing Bookings (daily roster, walk-in, idempotent check-in, late-cancel override)...");
    const todayIst = getTodayIst();

    // Fetch real class_types and trainers from Postgres
    const { data: trainers } = await db
      .from("trainers")
      .select("id, slug, user_id, name")
      .in("slug", ["ananya-kulkarni", "rohan-deshmukh"]);
    const ananya = trainers.find((t) => t.slug === "ananya-kulkarni");
    const rohan = trainers.find((t) => t.slug === "rohan-deshmukh");

    const { data: classTypes } = await db
      .from("class_types")
      .select("id, slug")
      .in("slug", ["vinyasa-flow", "ashtanga-primary"]);
    const vinyasa = classTypes.find((c) => c.slug === "vinyasa-flow");
    const ashtanga = classTypes.find((c) => c.slug === "ashtanga-primary");

    // Seed 3 real sessions for today (Ananya active, Rohan active, Rohan cancelled)
    const { data: createdSessions, error: sessInsErr } = await db
      .from("class_sessions")
      .insert([
        {
          class_type_id: vinyasa.id,
          trainer_id: ananya.id,
          room: "Surya Shala (Test)",
          start_time: new Date(`${todayIst}T07:30:00+05:30`).toISOString(),
          end_time: new Date(`${todayIst}T08:30:00+05:30`).toISOString(),
          capacity: 12,
          status: "scheduled",
        },
        {
          class_type_id: ashtanga.id,
          trainer_id: rohan.id,
          room: "Chandra Shala (Test)",
          start_time: new Date(`${todayIst}T09:00:00+05:30`).toISOString(),
          end_time: new Date(`${todayIst}T10:15:00+05:30`).toISOString(),
          capacity: 10,
          status: "scheduled",
        },
        {
          class_type_id: ashtanga.id,
          trainer_id: rohan.id,
          room: "Cancelled Shala (Test)",
          start_time: new Date(`${todayIst}T11:00:00+05:30`).toISOString(),
          end_time: new Date(`${todayIst}T12:00:00+05:30`).toISOString(),
          capacity: 10,
          status: "cancelled",
        },
      ])
      .select("id, room, status");

    assert(!sessInsErr && createdSessions?.length === 3, "Created 3 real Postgres class_sessions for today");
    const sessAnanya = createdSessions.find((s) => s.room === "Surya Shala (Test)");
    const sessRohan = createdSessions.find((s) => s.room === "Chandra Shala (Test)");
    const sessCancelled = createdSessions.find((s) => s.room === "Cancelled Shala (Test)");
    cleanup.sessionIds.push(sessAnanya.id, sessRohan.id, sessCancelled.id);

    // RBAC on daily roster
    const kitchenRoster = await api("GET", `/api/admin/bookings?date=${todayIst}`, kitchen.cookie);
    assert(kitchenRoster.status === 403, "kitchen_staff denied GET /api/admin/bookings with 403");

    const ownerRoster = await api("GET", `/api/admin/bookings?date=${todayIst}`, owner.cookie);
    assert(
      ownerRoster.status === 200 && ownerRoster.data.sessions?.some((s) => s.id === sessAnanya.id) && ownerRoster.data.sessions?.some((s) => s.id === sessRohan.id),
      "Owner GET /api/admin/bookings returns real Postgres sessions for today"
    );

    const trainerRoster = await api("GET", `/api/admin/bookings?date=${todayIst}`, trainer.cookie);
    assert(
      trainerRoster.status === 200 &&
        trainerRoster.data.is_trainer_scoped === true &&
        trainerRoster.data.sessions.some((s) => s.id === sessAnanya.id) &&
        !trainerRoster.data.sessions.some((s) => s.id === sessRohan.id),
      "Trainer GET /api/admin/bookings sees ONLY own assigned sessions"
    );

    // Manual walk-in booking
    const trainerWalkIn = await api("POST", "/api/admin/bookings", trainer.cookie, {
      session_id: sessAnanya.id,
      user_id: memberId,
      payment_mode: "pack_credit",
    });
    assert(trainerWalkIn.status === 403, "Trainer denied POST /api/admin/bookings walk-in (403)");

    const creditsBeforeWalkIn = memberPack.remaining_credits;
    const walkInRes = await api("POST", "/api/admin/bookings", frontDesk.cookie, {
      session_id: sessAnanya.id,
      user_id: memberId,
      payment_mode: "pack_credit",
      auto_check_in: false,
      notes: "Walk-in reception test",
    });
    assert(
      walkInRes.status === 201 && walkInRes.data.success && walkInRes.data.booking_id,
      `Front desk POST /api/admin/bookings created real Postgres walk-in (${walkInRes.data.booking_id})`
    );
    const walkInBookingId = walkInRes.data.booking_id;
    cleanup.bookingIds.push(walkInBookingId);

    const { data: packAfterWalkIn } = await db
      .from("user_packs")
      .select("remaining_credits")
      .eq("id", memberPack.id)
      .single();
    assert(
      packAfterWalkIn.remaining_credits === creditsBeforeWalkIn - 1,
      `Walk-in pack_credit deducted 1 real credit in Postgres (${creditsBeforeWalkIn} -> ${packAfterWalkIn.remaining_credits})`
    );

    // Duplicate walk-in blocked
    const dupWalkIn = await api("POST", "/api/admin/bookings", frontDesk.cookie, {
      session_id: sessAnanya.id,
      user_id: memberId,
      payment_mode: "complimentary",
    });
    assert(dupWalkIn.status === 409, "Duplicate walk-in booking for same member & session rejected with 409");

    // Trainer sees masked attendee on roster
    const trainerRosterWithAttendee = await api("GET", `/api/admin/bookings?date=${todayIst}`, trainer.cookie);
    const ananyaSess = trainerRosterWithAttendee.data.sessions.find((s) => s.id === sessAnanya.id);
    const attendeeRow = ananyaSess?.attendees?.find((a) => a.booking_id === walkInBookingId);
    assert(
      attendeeRow && attendeeRow.email === null && attendeeRow.phone === null && Boolean(attendeeRow.display_name),
      "Trainer roster shows attendee display_name while masking email & phone to null"
    );

    // Idempotent check-in
    const checkIn1 = await api("POST", "/api/admin/bookings/check-in", frontDesk.cookie, {
      booking_id: walkInBookingId,
      session_id: sessAnanya.id,
    });
    assert(
      checkIn1.status === 200 && checkIn1.data.status === "attended" && checkIn1.data.already_checked_in === false,
      "First check-in transitions real Postgres booking to 'attended'"
    );

    const { data: dbBookingAfterCheckIn } = await db
      .from("bookings")
      .select("status")
      .eq("id", walkInBookingId)
      .single();
    assert(dbBookingAfterCheckIn.status === "attended", "Postgres bookings.status confirmed as 'attended'");

    const checkIn2 = await api("POST", "/api/admin/bookings/check-in", trainer.cookie, {
      booking_id: walkInBookingId,
      session_id: sessAnanya.id,
    });
    assert(
      checkIn2.status === 200 && checkIn2.data.status === "attended" && checkIn2.data.already_checked_in === true,
      "Second check-in is idempotent (200 already_checked_in=true)"
    );

    // Check-in on cancelled session rejected with 409
    const { data: cancelledSessBooking } = await db
      .from("bookings")
      .insert({
        user_id: memberId,
        booking_type: "class_session",
        session_id: sessCancelled.id,
        status: "confirmed",
        is_trial: false,
        credits_deducted: 0,
      })
      .select("id")
      .single();
    cleanup.bookingIds.push(cancelledSessBooking.id);

    const cancelledCheckIn = await api("POST", "/api/admin/bookings/check-in", frontDesk.cookie, {
      booking_id: cancelledSessBooking.id,
    });
    assert(
      cancelledCheckIn.status === 409 && cancelledCheckIn.data.code === "SESSION_CANCELLED_WHILE_OFFLINE",
      "Check-in against cancelled session rejected with 409 SESSION_CANCELLED_WHILE_OFFLINE"
    );

    // Late-cancel override with mandatory reason
    const walkInRohan = await api("POST", "/api/admin/bookings", frontDesk.cookie, {
      session_id: sessRohan.id,
      user_id: memberId,
      payment_mode: "pack_credit",
      auto_check_in: false,
    });
    assert(walkInRohan.status === 201, "Booked member into Rohan's session for late-cancel test");
    const lateCancelBookingId = walkInRohan.data.booking_id;
    cleanup.bookingIds.push(lateCancelBookingId);

    // Trainer cannot check into another instructor's session
    const wrongTrainerCheckIn = await api("POST", "/api/admin/bookings/check-in", trainer.cookie, {
      booking_id: lateCancelBookingId,
    });
    assert(wrongTrainerCheckIn.status === 403, "Trainer denied check-in on another trainer's session (403)");

    // Simulate late cancellation (forfeited credit) in Postgres
    await db
      .from("bookings")
      .update({
        status: "cancelled",
        cancellation_reason: "Late cancellation within 12h window",
        cancelled_at: new Date().toISOString(),
      })
      .eq("id", lateCancelBookingId);

    // Front desk denied override
    const fdOverride = await api("POST", "/api/admin/bookings/override-refund", frontDesk.cookie, {
      booking_id: lateCancelBookingId,
      reason: "Front desk attempting management override",
    });
    assert(fdOverride.status === 403, "Front desk denied late-cancel override (403)");

    // Manager rejected without valid reason
    const shortReasonOverride = await api("POST", "/api/admin/bookings/override-refund", manager.cookie, {
      booking_id: lateCancelBookingId,
      reason: "ok",
    });
    assert(shortReasonOverride.status === 400, "Late-cancel override rejects short reason (<5 chars) with 400");

    const { data: packBeforeOverride } = await db
      .from("user_packs")
      .select("remaining_credits")
      .eq("id", memberPack.id)
      .single();

    const mgrOverride = await api("POST", "/api/admin/bookings/override-refund", manager.cookie, {
      booking_id: lateCancelBookingId,
      reason: "Verified medical certificate from Ruby Hall Clinic",
    });
    assert(
      mgrOverride.status === 200 &&
        mgrOverride.data.success &&
        mgrOverride.data.balance_after === packBeforeOverride.remaining_credits + 1,
      `Manager late-cancel override restored +1 credit in Postgres (${packBeforeOverride.remaining_credits} -> ${mgrOverride.data.balance_after})`
    );
    if (mgrOverride.data.ledger_entry_id) cleanup.ledgerIds.push(mgrOverride.data.ledger_entry_id);
    if (mgrOverride.data.audit_id) cleanup.auditIds.push(mgrOverride.data.audit_id);

    // Anti-double-refund guard
    const dupOverride = await api("POST", "/api/admin/bookings/override-refund", owner.cookie, {
      booking_id: lateCancelBookingId,
      reason: "Attempting second refund on same booking",
    });
    assert(dupOverride.status === 409, "Second late-cancel override on same booking blocked with 409 (no double-refund)");

    // =========================================================================
    // 4. FEEDBACK: RATINGS, COMMENTS & RESOLUTION STATUS IN POSTGRES
    // =========================================================================
    console.log("\n[4/5] Testing Feedback (real Postgres ratings, comments & resolution status)...");
    const fdFeedback = await api("GET", "/api/admin/feedback", frontDesk.cookie);
    assert(fdFeedback.status === 403, "front_desk denied GET /api/admin/feedback (403)");

    const createFb = await api("POST", "/api/admin/feedback", owner.cookie, {
      user_id: memberId,
      target_type: "booking",
      rating: 2,
      comments: "Morning Vinyasa shala felt warm during peak sun.",
      tags: ["airflow", "shala"],
      source: "web",
    });
    assert(createFb.status === 201 && createFb.data.feedback?.id, "POST /api/admin/feedback persisted real row in Postgres");
    const fbId = createFb.data.feedback.id;
    cleanup.feedbackIds.push(fbId);

    const listPending = await api("GET", "/api/admin/feedback?status=pending", manager.cookie);
    assert(
      listPending.status === 200 && listPending.data.feedback.some((f) => f.id === fbId),
      "Manager GET /api/admin/feedback?status=pending reads persisted feedback & metrics"
    );

    const markReviewed = await api("PATCH", "/api/admin/feedback", manager.cookie, {
      id: fbId,
      status: "reviewed",
    });
    assert(markReviewed.status === 200 && markReviewed.data.feedback?.status === "reviewed", "PATCH /api/admin/feedback updated status to 'reviewed'");

    const markResolved = await api("PATCH", "/api/admin/feedback", owner.cookie, {
      id: fbId,
      status: "resolved",
      resolution_notes: "Serviced shala exhaust fans and messaged member.",
    });
    assert(
      markResolved.status === 200 && markResolved.data.feedback?.status === "resolved",
      "PATCH /api/admin/feedback persisted 'resolved' status & resolution notes"
    );

    const listResolved = await api("GET", "/api/admin/feedback?status=resolved", owner.cookie);
    const resolvedItem = listResolved.data.feedback.find((f) => f.id === fbId);
    assert(
      resolvedItem &&
        resolvedItem.status === "resolved" &&
        resolvedItem.resolution_notes === "Serviced shala exhaust fans and messaged member.",
      "Re-fetched GET /api/admin/feedback?status=resolved confirms Postgres persistence of status & notes"
    );

    // =========================================================================
    // 5. PACKS & MEMBERS: REAL DATA + CREDIT ADJUSTMENTS WITH ROLE CAPS
    // =========================================================================
    console.log("\n[5/5] Testing Packs & Members (real data, trainer privacy, credit adjustments & role caps)...");
    const ownerMembers = await api("GET", "/api/admin/members?search=member@ampm.com", owner.cookie);
    const memberRecord = ownerMembers.data.members?.find((m) => m.id === memberId);
    assert(
      ownerMembers.status === 200 &&
        memberRecord &&
        memberRecord.email === "member@ampm.com" &&
        memberRecord.active_packs.length > 0,
      "Owner GET /api/admin/members reads real Postgres profile, active pack & attendance"
    );

    const trainerMembers = await api("GET", "/api/admin/members", trainer.cookie);
    const trainerMemberRow = trainerMembers.data.members?.find((m) => m.id === memberId);
    assert(
      trainerMembers.status === 200 &&
        trainerMembers.data.trainer_privacy_applied === true &&
        trainerMemberRow &&
        trainerMemberRow.email === null &&
        trainerMemberRow.phone === null &&
        trainerMemberRow.lifetime_spend_inr === null,
      "Trainer GET /api/admin/members enforces server-side PII & spend masking"
    );

    // Pack tiers CRUD
    const fdGetPacks = await api("GET", "/api/admin/packs", frontDesk.cookie);
    assert(fdGetPacks.status === 200 && fdGetPacks.data.packs.length >= 4, "Front desk GET /api/admin/packs reads real Postgres pack_types");

    const fdCreatePack = await api("POST", "/api/admin/packs", frontDesk.cookie, {
      name: "Unauthorized Pack",
      price_inr: 1000,
      credits: 2,
      validity_days: 15,
    });
    assert(fdCreatePack.status === 403, "Front desk denied POST /api/admin/packs (403)");

    const ownerCreatePack = await api("POST", "/api/admin/packs", owner.cookie, {
      name: "Temp Test 5-Class Pack",
      description: "Temporary automated test tier",
      price_inr: 2999,
      credits: 5,
      validity_days: 45,
      active: false,
      display_order: 99,
    });
    assert(ownerCreatePack.status === 200 && ownerCreatePack.data.pack?.id, "Owner POST /api/admin/packs created real Postgres pack_type");
    cleanup.packTypeIds.push(ownerCreatePack.data.pack.id);

    const ownerPatchPack = await api("PATCH", "/api/admin/packs", owner.cookie, {
      id: ownerCreatePack.data.pack.id,
      price_inr: 3199,
    });
    assert(ownerPatchPack.status === 200 && ownerPatchPack.data.pack?.price_inr === 3199, "Owner PATCH /api/admin/packs persisted updated price in Postgres");

    // Credit adjustments with DB-backed front_desk ±2/day cap
    const { data: packBeforeAdj } = await db
      .from("user_packs")
      .select("remaining_credits")
      .eq("id", memberPack.id)
      .single();
    const startBal = packBeforeAdj.remaining_credits;

    const fdAdj1 = await api("POST", "/api/admin/packs/adjust-credits", frontDesk.cookie, {
      member_id: memberId,
      credit_delta: 1,
      reason: "Goodwill credit #1 for studio AC maintenance",
    });
    assert(
      fdAdj1.status === 200 && fdAdj1.data.balance_after === startBal + 1 && fdAdj1.data.cumulative_daily_total === 1,
      `Front desk +1 credit adjustment persisted in Postgres (${startBal} -> ${fdAdj1.data.balance_after}, daily=1/2)`
    );
    if (fdAdj1.data.ledger_entry_id) cleanup.ledgerIds.push(fdAdj1.data.ledger_entry_id);
    if (fdAdj1.data.audit_id) cleanup.auditIds.push(fdAdj1.data.audit_id);

    const fdAdj2 = await api("POST", "/api/admin/packs/adjust-credits", frontDesk.cookie, {
      member_id: memberId,
      credit_delta: 1,
      reason: "Goodwill credit #2 for schedule change",
    });
    assert(
      fdAdj2.status === 200 && fdAdj2.data.balance_after === startBal + 2 && fdAdj2.data.cumulative_daily_total === 2,
      `Front desk second +1 adjustment persisted (${startBal + 1} -> ${fdAdj2.data.balance_after}, daily=2/2)`
    );
    if (fdAdj2.data.ledger_entry_id) cleanup.ledgerIds.push(fdAdj2.data.ledger_entry_id);
    if (fdAdj2.data.audit_id) cleanup.auditIds.push(fdAdj2.data.audit_id);

    // 3rd front-desk adjustment MUST be rejected with 403 (even with spoofed staff_role: "owner")
    const fdAdj3Blocked = await api("POST", "/api/admin/packs/adjust-credits", frontDesk.cookie, {
      member_id: memberId,
      credit_delta: 1,
      reason: "Attempting 3rd front desk adjustment today",
      staff_role: "owner",
    });
    assert(
      fdAdj3Blocked.status === 403 && fdAdj3Blocked.data.daily_cap === 2,
      "Front desk 3rd credit adjustment rejected with 403 (DB-backed ±2/day cap enforced, body role spoof ignored)"
    );

    // Manager is uncapped -> +3 succeeds and persists to Postgres
    const mgrAdj = await api("POST", "/api/admin/packs/adjust-credits", manager.cookie, {
      member_id: memberId,
      credit_delta: 3,
      reason: "Manager promotional renewal bonus credits",
    });
    assert(
      mgrAdj.status === 200 && mgrAdj.data.balance_after === startBal + 5 && mgrAdj.data.daily_cap === "unlimited",
      `Manager +3 uncapped credit adjustment persisted in Postgres (${startBal + 2} -> ${mgrAdj.data.balance_after})`
    );
    if (mgrAdj.data.ledger_entry_id) cleanup.ledgerIds.push(mgrAdj.data.ledger_entry_id);
    if (mgrAdj.data.audit_id) cleanup.auditIds.push(mgrAdj.data.audit_id);

    // Owner audit report reads real Postgres audit_logs
    const fdAudit = await api("GET", "/api/admin/packs/audit-report", frontDesk.cookie);
    assert(fdAudit.status === 403, "Front desk denied GET /api/admin/packs/audit-report (403)");

    const ownerAudit = await api("GET", "/api/admin/packs/audit-report", owner.cookie);
    const memberAuditRows = (ownerAudit.data.audit_records || []).filter((r) => r.member_id === memberId);
    assert(
      ownerAudit.status === 200 &&
        memberAuditRows.length >= 4 &&
        memberAuditRows.every((r) => r.is_repeat === true),
      `Owner audit report returns real Postgres credit adjustments & overrides (${memberAuditRows.length} rows, repeat flagged)`
    );
  } finally {
    console.log("\n🧹 Cleaning up temporary test rows from Supabase Postgres...");
    if (cleanup.bookingIds.length > 0) {
      await db.from("credit_ledger").delete().in("reference_id", cleanup.bookingIds);
      await db.from("audit_logs").delete().in("resource_id", cleanup.bookingIds);
      await db.from("bookings").delete().in("id", cleanup.bookingIds);
    }
    if (cleanup.sessionIds.length > 0) {
      await db.from("class_sessions").delete().in("id", cleanup.sessionIds);
    }
    if (cleanup.feedbackIds.length > 0) {
      await db.from("audit_logs").delete().in("resource_id", cleanup.feedbackIds);
      await db.from("feedback").delete().in("id", cleanup.feedbackIds);
    }
    if (cleanup.ledgerIds.length > 0) {
      await db.from("audit_logs").delete().in("resource_id", cleanup.ledgerIds);
      await db.from("credit_ledger").delete().in("id", cleanup.ledgerIds);
    }
    if (cleanup.auditIds.length > 0) {
      await db.from("audit_logs").delete().in("id", cleanup.auditIds);
    }
    if (cleanup.packTypeIds.length > 0) {
      await db.from("pack_types").delete().in("id", cleanup.packTypeIds);
    }
    if (cleanup.memberPackSnapshot) {
      await db
        .from("user_packs")
        .update({
          remaining_credits: cleanup.memberPackSnapshot.remaining_credits,
          status: cleanup.memberPackSnapshot.status,
        })
        .eq("id", cleanup.memberPackSnapshot.id);
    }
    console.log("✓ Cleanup complete.");
  }

  console.log(`\n════════════════════════════════════════════════════════════`);
  console.log(`Studio Admin Real Postgres Suite: ${passed} passed, ${failed} failed`);
  console.log(`════════════════════════════════════════════════════════════\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Fatal test error:", err);
  process.exit(1);
});
