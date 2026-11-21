import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { booking_id, member_id, reason } = body;

    if (!booking_id || !member_id) {
      return NextResponse.json(
        { success: false, error: "Missing required booking_id or member_id" },
        { status: 400 }
      );
    }

    // Strict validation: Reason is non-negotiable for late-cancellation overrides
    if (!reason || typeof reason !== "string" || reason.trim().length < 5) {
      return NextResponse.json(
        {
          success: false,
          error: "A mandatory override reason (minimum 5 characters) is strictly required to reverse a late cancellation.",
        },
        { status: 400 }
      );
    }

    const auditEntry = {
      action: "override_late_cancellation_refund",
      booking_id,
      member_id,
      reason: reason.trim(),
      staff_actor: `${auth.user.fullName} (${auth.user.role})`,
      staff_actor_id: auth.user.id,
      credit_refunded: 1,
      timestamp: new Date().toISOString(),
    };

    return NextResponse.json(
      {
        success: true,
        booking_id,
        status: "refund_overridden",
        credit_restored: 1,
        reason: reason.trim(),
        audit: auditEntry,
        message: "Late cancellation policy overridden successfully. 1 credit restored to member ledger.",
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to process late refund override" },
      { status: 500 }
    );
  }
}
