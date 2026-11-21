import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { overrideLateCancelRefundInDb } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { booking_id, reason } = body || {};

    if (!booking_id || !UUID_REGEX.test(String(booking_id))) {
      return NextResponse.json(
        { success: false, error: "Valid booking_id (UUID) is required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // Strict validation: Reason is non-negotiable for late-cancellation overrides
    if (!reason || typeof reason !== "string" || reason.trim().length < 5) {
      return NextResponse.json(
        {
          success: false,
          error:
            "A mandatory override reason (minimum 5 characters) is strictly required to reverse a late cancellation.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = await overrideLateCancelRefundInDb({
      bookingId: String(booking_id),
      reason: reason.trim(),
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
        member_id: result.memberId,
        status: "refund_overridden",
        credit_restored: result.creditRestored,
        balance_before: result.balanceBefore,
        balance_after: result.balanceAfter,
        ledger_entry_id: result.ledgerEntryId,
        audit_id: result.auditId,
        reason: reason.trim(),
        message: `Late cancellation policy overridden. ${result.creditRestored} credit restored (new balance: ${result.balanceAfter}).`,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to process late refund override" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
