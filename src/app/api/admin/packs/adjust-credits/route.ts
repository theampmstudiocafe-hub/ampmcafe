import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { hasAnyRole, MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { adjustMemberCreditsInDb } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const auth = await requireRole(["owner", "admin", "manager", "front_desk"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const {
      member_id,
      user_pack_id,
      credit_delta,
      reason,
    } = body || {};

    // Strictly derive role & cap from verified server session (never trust request body)
    const isManagement = hasAnyRole(auth.user.roles, MANAGEMENT_ROLES);
    const staffRole = isManagement ? auth.user.role : "front_desk";

    if (!member_id || !UUID_REGEX.test(String(member_id))) {
      return NextResponse.json(
        { success: false, error: "Valid member_id (UUID) is required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (user_pack_id && !UUID_REGEX.test(String(user_pack_id))) {
      return NextResponse.json(
        { success: false, error: "Invalid user_pack_id (UUID expected)." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const deltaNum = Number(credit_delta);
    if (!Number.isInteger(deltaNum) || deltaNum === 0) {
      return NextResponse.json(
        { success: false, error: "credit_delta must be a non-zero integer." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (Math.abs(deltaNum) > 50) {
      return NextResponse.json(
        { success: false, error: "Single adjustment cannot exceed ±50 credits." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!reason || typeof reason !== "string" || reason.trim().length < 5) {
      return NextResponse.json(
        {
          success: false,
          error:
            "A mandatory adjustment reason (minimum 5 characters) is required for audit compliance.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = await adjustMemberCreditsInDb({
      memberId: String(member_id),
      creditDelta: deltaNum,
      reason: reason.trim(),
      userPackId: user_pack_id ? String(user_pack_id) : undefined,
      actorId: auth.user.id,
      actorRole: staffRole,
      actorName: auth.user.fullName,
      isFrontDeskCapped: !isManagement,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          error: result.error,
          current_today_credits: result.currentTodayCredits,
          attempted_credits: result.attemptedCredits,
          daily_cap: result.dailyCap,
        },
        { status: result.status, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        member_id: result.memberId,
        member_name: result.memberName,
        user_pack_id: result.userPackId,
        credit_delta: result.creditDelta,
        balance_before: result.balanceBefore,
        balance_after: result.balanceAfter,
        cumulative_daily_total: result.cumulativeDailyTotal,
        daily_cap: result.dailyCap,
        reason: reason.trim(),
        ledger_entry_id: result.ledgerEntryId,
        audit_id: result.auditId,
        message: `Adjusted ${deltaNum > 0 ? "+" : ""}${deltaNum} credit(s) for ${result.memberName}. New balance: ${result.balanceAfter}.`,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to adjust credits" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
