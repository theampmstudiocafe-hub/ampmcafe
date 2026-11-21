import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { hasAnyRole, MANAGEMENT_ROLES } from "@/lib/auth/roles";
import {
  createWalkInBookingInDb,
  fetchStudioAuditLogs,
  fetchTrainerSafeAttendeeNames,
} from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

const ROSTER_ROLES = ["owner", "admin", "manager", "front_desk", "trainer"] as const;
const WALKIN_ROLES = ["owner", "admin", "manager", "front_desk"] as const;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getTodayIst(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function GET(request: Request) {
  const auth = await requireRole(ROSTER_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { supabase, user } = auth;
    const { searchParams } = new URL(request.url);
    const rawDate = searchParams.get("date") || getTodayIst();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayIst();

    const isTrainerOnly = !hasAnyRole(user.roles, WALKIN_ROLES);
    const canManageOverrides = hasAnyRole(user.roles, MANAGEMENT_ROLES);

    const dayStartIso = new Date(`${date}T00:00:00+05:30`).toISOString();
    const dayEndIso = new Date(`${date}T23:59:59.999+05:30`).toISOString();

    let sessionQuery = supabase
      .from("class_sessions")
      .select(`
        id,
        room,
        start_time,
        end_time,
        capacity,
        status,
        notes,
        class_types (
          id,
          name,
          slug,
          duration_minutes,
          color_hex
        ),
        trainers (
          id,
          user_id,
          name,
          slug
        )
      `)
      .gte("start_time", dayStartIso)
      .lte("start_time", dayEndIso)
      .order("start_time", { ascending: true });

    if (isTrainerOnly) {
      const { data: trainerRow } = await supabase
        .from("trainers")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!trainerRow) {
        return NextResponse.json(
          {
            success: true,
            date,
            sessions: [],
            can_manage_overrides: false,
            can_walk_in: false,
            is_trainer_scoped: true,
          },
          { headers: NO_STORE_HEADERS }
        );
      }
      sessionQuery = sessionQuery.eq("trainer_id", trainerRow.id);
    }

    const { data: sessionRows, error: sessionErr } = await sessionQuery;
    if (sessionErr) {
      return NextResponse.json(
        { success: false, error: sessionErr.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const sessionsList = sessionRows || [];
    const sessionIds = sessionsList.map((s: any) => s.id);

    // Fetch real bookings for the day's sessions (user-scoped RLS client)
    let bookingsList: any[] = [];
    if (sessionIds.length > 0) {
      const { data: bRows, error: bErr } = await supabase
        .from("bookings")
        .select(
          "id, user_id, session_id, user_pack_id, status, is_trial, credits_deducted, cancellation_reason, cancelled_at, created_at"
        )
        .in("session_id", sessionIds)
        .order("created_at", { ascending: true });

      if (bErr) {
        return NextResponse.json(
          { success: false, error: bErr.message },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
      bookingsList = bRows || [];
    }

    const bookingIds = bookingsList.map((b) => b.id);
    const userIds = Array.from(new Set(bookingsList.map((b) => b.user_id).filter(Boolean)));

    // Resolve attendee names/contact respecting trainer privacy
    const profileMap = new Map<string, any>();
    if (userIds.length > 0) {
      if (isTrainerOnly) {
        const safeNames = await fetchTrainerSafeAttendeeNames(user.id, sessionIds);
        safeNames.forEach((v, k) => profileMap.set(k, v));
      } else {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name, display_name, email, phone")
          .in("id", userIds);
        for (const p of profiles || []) {
          profileMap.set(p.id, p);
        }
      }
    }

    // Resolve real override & check-in audit metadata for these bookings
    const overrideMap = new Map<string, any>();
    const checkInMap = new Map<string, any>();
    const walkInNotesMap = new Map<string, string>();
    if (bookingIds.length > 0) {
      const audits = await fetchStudioAuditLogs({
        resourceTable: "bookings",
        resourceIds: bookingIds,
        actions: [
          "override_late_cancellation_refund",
          "booking_check_in",
          "manual_walk_in_booking",
        ],
        limit: 500,
      });

      for (const a of audits) {
        if (!a.resource_id) continue;
        const nd = (a.new_data || {}) as Record<string, any>;
        if (a.action === "override_late_cancellation_refund" && !overrideMap.has(a.resource_id)) {
          overrideMap.set(a.resource_id, {
            reason: nd.reason || null,
            staff_name: nd.staff_name || null,
            timestamp: a.created_at,
          });
        } else if (a.action === "booking_check_in" && !checkInMap.has(a.resource_id)) {
          checkInMap.set(a.resource_id, nd.checked_in_at || a.created_at);
        } else if (a.action === "manual_walk_in_booking" && nd.notes && !walkInNotesMap.has(a.resource_id)) {
          walkInNotesMap.set(a.resource_id, String(nd.notes));
        }
      }
    }

    const bookingsBySession = new Map<string, any[]>();
    for (const b of bookingsList) {
      const arr = bookingsBySession.get(b.session_id) || [];
      arr.push(b);
      bookingsBySession.set(b.session_id, arr);
    }

    const sessions = sessionsList.map((s: any) => {
      const rawAttendees = bookingsBySession.get(s.id) || [];
      const activeCount = rawAttendees.filter(
        (b) => b.status === "confirmed" || b.status === "attended"
      ).length;

      const attendees = rawAttendees.map((b) => {
        const prof = profileMap.get(b.user_id);
        const overrideInfo = overrideMap.get(b.id);
        const isRefundOverridden =
          Boolean(overrideInfo) ||
          String(b.cancellation_reason || "").includes("[OVERRIDE REFUNDED:");

        return {
          booking_id: b.id,
          member_id: b.user_id,
          display_name: isTrainerOnly
            ? prof?.display_name || "Member"
            : prof?.full_name || prof?.display_name || "Member",
          email: isTrainerOnly ? null : prof?.email || null,
          phone: isTrainerOnly ? null : prof?.phone || null,
          booking_type: b.is_trial
            ? "free_trial"
            : b.credits_deducted > 0
            ? "class_pack"
            : "walk_in",
          status: b.status === "cancelled" && isRefundOverridden ? "refund_overridden" : b.status,
          db_status: b.status,
          refund_overridden: isRefundOverridden,
          override_reason: overrideInfo?.reason || null,
          can_override_refund:
            canManageOverrides &&
            b.status === "cancelled" &&
            !isRefundOverridden &&
            Boolean(b.user_pack_id) &&
            Number(b.credits_deducted || 0) > 0,
          check_in_time: checkInMap.get(b.id) || null,
          credits_used: Number(b.credits_deducted || 0),
          cancellation_reason: b.cancellation_reason || null,
          practice_notes: walkInNotesMap.get(b.id) || null,
        };
      });

      return {
        id: s.id,
        title: s.class_types?.name || "Yoga Session",
        slug: s.class_types?.slug || "session",
        trainer_name: s.trainers?.name || "Studio Instructor",
        trainer_id: s.trainers?.id || null,
        room: s.room || "Main Shala",
        start_time: s.start_time,
        end_time: s.end_time,
        capacity: Number(s.capacity || 0),
        booked_count: activeCount,
        status: s.status,
        notes: s.notes || null,
        attendees,
      };
    });

    return NextResponse.json(
      {
        success: true,
        date,
        sessions,
        can_manage_overrides: canManageOverrides,
        can_walk_in: !isTrainerOnly,
        is_trainer_scoped: isTrainerOnly,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch bookings roster" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireRole(WALKIN_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const {
      session_id,
      user_id,
      payment_mode = "pack_credit",
      auto_check_in = true,
      notes,
    } = body || {};

    if (!session_id || !UUID_REGEX.test(String(session_id))) {
      return NextResponse.json(
        { success: false, error: "Valid session_id (UUID) is required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!user_id || !UUID_REGEX.test(String(user_id))) {
      return NextResponse.json(
        { success: false, error: "Valid member user_id (UUID) is required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const allowedModes = ["pack_credit", "cash_drop_in", "complimentary"] as const;
    if (!allowedModes.includes(payment_mode)) {
      return NextResponse.json(
        {
          success: false,
          error: "payment_mode must be 'pack_credit', 'cash_drop_in', or 'complimentary'.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = await createWalkInBookingInDb({
      sessionId: String(session_id),
      userId: String(user_id),
      paymentMode: payment_mode,
      autoCheckIn: Boolean(auto_check_in),
      notes: typeof notes === "string" ? notes : undefined,
      actorId: auth.user.id,
      actorRole: auth.user.role,
      actorName: auth.user.fullName,
    });

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        booking_id: result.bookingId,
        status: result.status,
        credits_deducted: result.creditsDeducted,
        remaining_credits: result.remainingCredits,
        user_pack_id: result.userPackId,
        message: result.status === "attended"
          ? "Walk-in booking created and member checked in."
          : "Walk-in booking confirmed.",
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to create walk-in booking" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
