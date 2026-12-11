import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { hasAnyRole, MANAGEMENT_ROLES, OWNER_ONLY_ROLES } from "@/lib/auth/roles";
import { listPersistedOrders } from "@/lib/cafe/db-cafe-store";
import { getAllTables } from "@/lib/cafe/table-service";
import { fetchDashboardStudioSnapshot } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

function getTodayIstRange(): { startIso: string; endIso: string } {
  const istDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return {
    startIso: new Date(`${istDate}T00:00:00+05:30`).toISOString(),
    endIso: new Date(`${istDate}T23:59:59.999+05:30`).toISOString(),
  };
}

export async function GET() {
  const auth = await requireRole(OWNER_ONLY_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const isManagementRole = hasAnyRole(auth.user.roles, MANAGEMENT_ROLES);
    const { startIso, endIso } = getTodayIstRange();
    const startMs = new Date(startIso).getTime();
    const endMs = new Date(endIso).getTime();

    const [persistedOrders, allTables, studio] = await Promise.all([
      listPersistedOrders(200),
      getAllTables(),
      fetchDashboardStudioSnapshot(startIso, endIso),
    ]);

    // 1. Real today's café orders & revenue from Postgres
    let liveCafeTaxablePaise = 0;
    let liveCafeGstPaise = 0;
    let liveCafeGrossPaise = 0;
    let liveCafeOrdersCount = 0;
    for (const ord of persistedOrders) {
      const ordTime = ord.createdAt ? new Date(ord.createdAt).getTime() : 0;
      const isToday = ordTime >= startMs && ordTime <= endMs;
      if (
        isToday &&
        ord.status !== "cancelled" &&
        ord.status !== "payment_failed" &&
        ord.status !== "rejected"
      ) {
        liveCafeTaxablePaise += ord.subtotalPaise || 0;
        liveCafeGstPaise += (ord.cgstPaise || 0) + (ord.sgstPaise || 0);
        liveCafeGrossPaise += ord.totalGrossPaise || 0;
        liveCafeOrdersCount++;
      }
    }

    const occupiedTablesCount = allTables.filter((t) => t.status !== "available").length;
    const tableOccupancyPercent =
      allTables.length > 0 ? Math.round((occupiedTablesCount / allTables.length) * 100) : 0;

    // 2. Real today's studio bookings & capacity from Postgres
    const totalCapacity = studio.todaySessions.reduce(
      (sum: number, s: any) => sum + Number(s.capacity || 0),
      0
    );
    const attendedCount = studio.todayBookings.filter((b: any) => b.status === "attended").length;
    const confirmedCount = studio.todayBookings.filter((b: any) => b.status === "confirmed").length;
    const cancelledCount = studio.todayBookings.filter((b: any) => b.status === "cancelled").length;
    const activeBooked = attendedCount + confirmedCount;
    const capacityPercent =
      totalCapacity > 0 ? Math.min(100, Math.round((activeBooked / totalCapacity) * 100)) : 0;

    // 3. Real today's studio revenue from captured Postgres payments (18% GST inclusive)
    const studioGrossInr = studio.todayPayments.reduce(
      (sum: number, p: any) => sum + Number(p.amount_inr || 0),
      0
    );
    const studioTaxableInr = Math.round(studioGrossInr / 1.18);
    const studioGstInr = studioGrossInr - studioTaxableInr;

    const cafeTaxableInr = Math.round(liveCafeTaxablePaise / 100);
    const cafeGstInr = Math.round(liveCafeGstPaise / 100);
    const cafeGrossInr = Math.round(liveCafeGrossPaise / 100);

    // 4. Real low-stock alerts from Postgres ingredients + latest stock_movements
    const latestBalanceByIng = new Map<string, number>();
    for (const mv of studio.stockMovements) {
      if (!latestBalanceByIng.has(mv.ingredient_id)) {
        latestBalanceByIng.set(mv.ingredient_id, Number(mv.balance_after || 0));
      }
    }

    const lowStockAlerts = studio.ingredients
      .map((ing: any) => {
        const currentStock = latestBalanceByIng.get(ing.id) ?? 0;
        const minStock = Number(ing.minimum_stock_level || 0);
        return {
          ingredient_id: ing.id,
          name: ing.name,
          unit: ing.units_of_measure?.symbol || "units",
          current_stock: currentStock,
          minimum_stock_level: minStock,
          suggested_reorder_qty: Number(ing.reorder_quantity || 0),
          status: currentStock <= minStock * 0.5 ? "critical_low" : "warning_low",
        };
      })
      .filter((item: any) => item.current_stock <= item.minimum_stock_level);

    // 5. Real trial duplicate alerts
    const pendingTrialAlerts = studio.flaggedTrials.map((t: any) => ({
      id: t.id,
      user_name: t.profiles?.full_name || t.normalized_name || "Member",
      email: t.profiles?.email || t.normalized_email || "",
      matched_existing_user: t.flag_reason || "Flagged duplicate trial heuristic",
      created_at: t.created_at,
      status: "pending_review",
    }));

    // 6. Real community moderation alerts
    const communityAlerts = studio.pendingReports.map((r: any) => ({
      id: r.id,
      reporter_display_name:
        r.profiles?.display_name || r.profiles?.full_name || "Member",
      message_excerpt: r.community_messages?.content || "(message unavailable)",
      author_display_name: r.community_messages?.sender_display_name || "Member",
      reason: r.reason || "reported",
      created_at: r.created_at,
    }));

    // 7. Real recent audit log entries
    const recentAudit = studio.recentAudits.map((a: any) => {
      const nd = (a.new_data || {}) as Record<string, any>;
      const detailParts = [
        nd.member_name ? `Member: ${nd.member_name}` : null,
        nd.invoice_number ? `Invoice: ${nd.invoice_number}` : null,
        nd.reason ? `Reason: ${nd.reason}` : null,
        nd.status ? `Status: ${nd.status}` : null,
      ].filter(Boolean);
      return {
        id: a.id,
        action: a.action,
        actor: nd.staff_name || a.actor_role || "system",
        details:
          detailParts.join(" • ") ||
          `Updated ${a.resource_table}`,
        created_at: a.created_at,
      };
    });

    const retentionPercent =
      studio.totalMembers > 0
        ? Math.round((studio.activePackHoldersCount / studio.totalMembers) * 100)
        : 0;

    const stats = {
      todayBookings: {
        total: studio.todayBookings.length,
        attended: attendedCount,
        confirmed: confirmedCount,
        cancelled: cancelledCount,
        capacityPercent,
      },
      todayRevenue: isManagementRole
        ? {
            taxableNetInr: studioTaxableInr + cafeTaxableInr,
            outputGstInr: studioGstInr + cafeGstInr,
            grossCashInr: studioGrossInr + cafeGrossInr,
            activePacksSoldToday: studio.todayPacksCount,
          }
        : null,
      todayCafe: {
        taxableNetInr: isManagementRole ? cafeTaxableInr : null,
        ordersCount: liveCafeOrdersCount,
        tableOccupancyPercent,
        activeDiningTables: occupiedTablesCount,
        totalTables: allTables.length,
      },
      members: {
        total: studio.totalMembers,
        activePackHolders: studio.activePackHoldersCount,
        packRetentionPercent: retentionPercent,
      },
      lowStockIngredientsCount: lowStockAlerts.length,
    };

    return NextResponse.json(
      {
        success: true,
        role: auth.user.role,
        stats,
        alerts: {
          trialDuplicates: pendingTrialAlerts,
          lowStock: lowStockAlerts,
          communityReports: communityAlerts,
        },
        recentAudit,
        timestamp: Date.now(),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("[PMS Dashboard API Error]", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to load dashboard metrics" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
