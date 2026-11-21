import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { listPersistedOrders } from "@/lib/cafe/db-cafe-store";
import { listKotsFromDb } from "@/lib/cafe/kot-router";
import { getAllTables } from "@/lib/cafe/table-service";

export const dynamic = "force-dynamic";

function computeAvgPrepMinutes(kots: any[]): number {
  const durations: number[] = [];
  for (const k of kots) {
    if (k.createdAt && k.completedAt) {
      const mins =
        (new Date(k.completedAt).getTime() - new Date(k.createdAt).getTime()) / 60000;
      if (mins > 0 && mins < 240) durations.push(mins);
    }
  }
  if (durations.length === 0) return 0;
  return Number(
    (durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1)
  );
}

export async function GET() {
  const auth = await requireRole(["owner", "admin", "manager", "kitchen_staff"]);
  if (!auth.ok) return auth.response;

  const [orders, tables, kots] = await Promise.all([
    listPersistedOrders(200),
    getAllTables(),
    listKotsFromDb({ includeServed: true }),
  ]);

  let totalGrossInr = 0;
  let totalCashCollectedInr = 0;
  let totalUpiInr = 0;
  let totalCardInr = 0;
  let totalGstInr = 0;
  let pendingCashApprovalCount = 0;

  // Real IST hourly distribution initialized strictly to 0
  const hourlyOrders: Record<string, number> = {
    "08:00": 0, "09:00": 0, "10:00": 0, "11:00": 0,
    "12:00": 0, "13:00": 0, "14:00": 0, "15:00": 0,
    "16:00": 0, "17:00": 0, "18:00": 0, "19:00": 0,
    "20:00": 0, "21:00": 0,
  };

  let dineInCount = 0;
  let takeawayCount = 0;
  let aggregatorCount = 0;

  const hourFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: false,
  });

  for (const ord of orders) {
    if (
      ord.status === "paid" ||
      ord.status === "served" ||
      ord.status === "ready" ||
      ord.status === "preparing"
    ) {
      const gross = (ord.totalGrossPaise || 0) / 100;
      totalGrossInr += gross;
      totalGstInr += ((ord.cgstPaise || 0) + (ord.sgstPaise || 0)) / 100;

      if (ord.tenderMode === "cash") {
        totalCashCollectedInr += gross;
      } else if (ord.tenderMode === "card_swipe") {
        totalCardInr += gross;
      } else {
        totalUpiInr += gross;
      }

      if (ord.source === "aggregator") aggregatorCount++;
      else if (ord.orderType === "dine_in" || ord.tableToken) dineInCount++;
      else takeawayCount++;

      if (ord.createdAt) {
        const hh = `${hourFormatter.format(new Date(ord.createdAt))}:00`;
        if (hh in hourlyOrders) hourlyOrders[hh]++;
      }
    }

    if (ord.status === "cash_verification_pending") {
      pendingCashApprovalCount++;
    }
  }

  const pendingKots = kots.filter(
    (k) => k.status !== "served" && k.status !== "rejected"
  );
  const foodKots = pendingKots.filter((k) => k.station === "food");
  const bevKots = pendingKots.filter((k) => k.station === "beverage");
  const dessertKots = pendingKots.filter((k) => k.station === "dessert");

  const itemCounts: Record<
    string,
    { name: string; count: number; revenuePaise: number }
  > = {};
  for (const ord of orders) {
    if (
      ord.status === "cancelled" ||
      ord.status === "payment_failed" ||
      ord.status === "rejected"
    ) {
      continue;
    }
    for (const it of ord.items || []) {
      if (!itemCounts[it.name]) {
        itemCounts[it.name] = { name: it.name, count: 0, revenuePaise: 0 };
      }
      itemCounts[it.name].count += it.quantity || 1;
      itemCounts[it.name].revenuePaise +=
        (it.unitPricePaise || 0) * (it.quantity || 1);
    }
  }

  const topItems = Object.values(itemCounts)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return NextResponse.json(
    {
      success: true,
      kpis: {
        totalGrossInr: Number(totalGrossInr.toFixed(2)),
        totalCashCollectedInr: Number(totalCashCollectedInr.toFixed(2)),
        totalUpiInr: Number(totalUpiInr.toFixed(2)),
        totalCardInr: Number(totalCardInr.toFixed(2)),
        totalGstInr: Number(totalGstInr.toFixed(2)),
        activeOrdersCount: pendingKots.length,
        pendingCashApprovalCount,
        occupiedTablesCount: tables.filter((t) => t.status !== "available").length,
        totalTablesCount: tables.length,
      },
      channels: {
        dineIn: dineInCount,
        takeaway: takeawayCount,
        aggregator: aggregatorCount,
      },
      tenders: {
        cash: Number(totalCashCollectedInr.toFixed(2)),
        upi: Number(totalUpiInr.toFixed(2)),
        card: Number(totalCardInr.toFixed(2)),
      },
      hourlyOrders,
      stations: {
        food: {
          count: foodKots.length,
          avgPrepMins: computeAvgPrepMinutes(
            kots.filter((k) => k.station === "food")
          ),
        },
        beverage: {
          count: bevKots.length,
          avgPrepMins: computeAvgPrepMinutes(
            kots.filter((k) => k.station === "beverage")
          ),
        },
        dessert: {
          count: dessertKots.length,
          avgPrepMins: computeAvgPrepMinutes(
            kots.filter((k) => k.station === "dessert")
          ),
        },
      },
      topSellingItems: topItems,
      hardware: [],
    },
    { headers: NO_STORE_HEADERS }
  );
}
