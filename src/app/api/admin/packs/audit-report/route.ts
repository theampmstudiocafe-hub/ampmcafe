import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { fetchStudioAuditLogs } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const rawLogs = await fetchStudioAuditLogs({
      actions: ["manual_credit_adjustment", "override_late_cancellation_refund"],
      limit: 100,
    });

    const formatted = rawLogs.map((row: any) => {
      const nd = (row.new_data || {}) as Record<string, any>;
      const deltaNum = Number(nd.credit_delta ?? 0);
      const deltaStr = deltaNum > 0 ? `+${deltaNum}` : `${deltaNum}`;
      return {
        id: row.id,
        type:
          row.action === "override_late_cancellation_refund"
            ? "cancellation_override"
            : "credit_adjustment",
        timestamp: row.created_at,
        staff_actor: nd.staff_name || row.actor_id || "Staff",
        staff_role: row.actor_role || "staff",
        member_name: nd.member_name || nd.member_id || "Member",
        member_id: nd.member_id || "",
        delta: deltaStr,
        reason: nd.reason || "",
        balance_after: nd.balance_after ?? "—",
      };
    });

    // Compute repeat adjustment counts per member from real Postgres records
    const memberAdjustmentCounts: Record<string, number> = {};
    for (const log of formatted) {
      if (log.member_id) {
        memberAdjustmentCounts[log.member_id] =
          (memberAdjustmentCounts[log.member_id] || 0) + 1;
      }
    }

    const processedLogs = formatted.map((log) => {
      const count = log.member_id ? memberAdjustmentCounts[log.member_id] || 1 : 1;
      const isRepeat = count > 1;
      return {
        ...log,
        is_repeat: isRepeat,
        repeat_count: count,
        repeat_warning: isRepeat
          ? `Repeat Adjustment Alert: ${log.member_name} has received ${count} staff credit adjustments/overrides.`
          : null,
      };
    });

    return NextResponse.json(
      {
        success: true,
        report_title: "Owner Audit: Staff Overrides & Credit Adjustments",
        total_records: processedLogs.length,
        repeat_flagged_count: processedLogs.filter((r) => r.is_repeat).length,
        audit_records: processedLogs,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to load audit report" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
