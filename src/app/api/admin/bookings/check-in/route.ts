import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { hasAnyRole } from "@/lib/auth/roles";
import {
  recordStudioAuditLog,
  trainerCheckInBookingInDb,
} from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

const CHECKIN_ROLES = ["owner", "admin", "manager", "front_desk", "trainer"] as const;
const FRONT_DESK_AND_MGMT = ["owner", "admin", "manager", "front_desk"] as const;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const auth = await requireRole(CHECKIN_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { booking_id, client_mutation_id } = body || {};

    if (!booking_id || !UUID_REGEX.test(String(booking_id))) {
      return NextResponse.json(
        { success: false, error: "Missing or invalid booking_id (UUID required)." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const isTrainerOnly = !hasAnyRole(auth.user.roles, FRONT_DESK_AND_MGMT);

    if (isTrainerOnly) {
      const result = await trainerCheckInBookingInDb({
        bookingId: String(booking_id),
        trainerUserId: auth.user.id,
        trainerName: auth.user.fullName,
      });

      if (!result.ok) {
        return NextResponse.json(
          {
            success: false,
            status: result.status === 409 ? "rejected" : undefined,
            code: result.code,
            error: result.error,
            client_mutation_id: client_mutation_id || null,
          },
          { status: result.status, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          success: true,
          booking_id: String(booking_id),
          session_id: result.sessionId,
          status: "attended",
          already_checked_in: result.alreadyCheckedIn,
          check_in_time: result.checkInTime,
          client_mutation_id: client_mutation_id || null,
          message: result.alreadyCheckedIn
            ? "Member was already checked in (idempotent)."
            : "Member successfully checked in.",
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Owner / Admin / Manager / Front Desk -> user-scoped RLS client
    const { supabase } = auth;
    const { data: booking, error: fetchErr } = await supabase
      .from("bookings")
      .select("id, status, session_id, class_sessions (id, status)")
      .eq("id", booking_id)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json(
        { success: false, error: fetchErr.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    if (!booking) {
      return NextResponse.json(
        { success: false, error: "Booking not found." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const sessionStatus = (booking.class_sessions as any)?.status;
    if (sessionStatus === "cancelled") {
      return NextResponse.json(
        {
          success: false,
          status: "rejected",
          code: "SESSION_CANCELLED_WHILE_OFFLINE",
          error:
            "Check-in rejected: The class session was cancelled on the server. No credits were deducted.",
          conflict_resolution: {
            action_taken: "check_in_aborted",
            credits_deducted: 0,
            member_credit_status: "preserved",
          },
          client_mutation_id: client_mutation_id || null,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    if (booking.status === "cancelled") {
      return NextResponse.json(
        {
          success: false,
          status: "rejected",
          code: "BOOKING_CANCELLED",
          error: "Cannot check in a cancelled booking.",
          client_mutation_id: client_mutation_id || null,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const nowIso = new Date().toISOString();

    // Idempotent: already attended -> return 200 without duplicating mutations/audit logs
    if (booking.status === "attended") {
      return NextResponse.json(
        {
          success: true,
          booking_id: booking.id,
          session_id: booking.session_id,
          status: "attended",
          already_checked_in: true,
          check_in_time: nowIso,
          client_mutation_id: client_mutation_id || null,
          message: "Member was already checked in (idempotent).",
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const { error: updErr } = await supabase
      .from("bookings")
      .update({ status: "attended" })
      .eq("id", booking.id);

    if (updErr) {
      return NextResponse.json(
        { success: false, error: updErr.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    await recordStudioAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "booking_check_in",
      resourceTable: "bookings",
      resourceId: booking.id,
      oldData: { status: booking.status },
      newData: {
        status: "attended",
        checked_in_by: auth.user.fullName,
        checked_in_at: nowIso,
        client_mutation_id: client_mutation_id || null,
      },
    });

    return NextResponse.json(
      {
        success: true,
        booking_id: booking.id,
        session_id: booking.session_id,
        status: "attended",
        already_checked_in: false,
        check_in_time: nowIso,
        client_mutation_id: client_mutation_id || null,
        message: "Member successfully checked in.",
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to check in member" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
