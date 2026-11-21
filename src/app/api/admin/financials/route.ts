import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { listPersistedOrders } from "@/lib/cafe/db-cafe-store";
import { fetchManagementFinancialSnapshot } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

export interface FinancialPLReport {
  period: string;
  is_stocktake_bounded: boolean;
  revenue_recognition_mode: "cash" | "consumption";
  revenue: {
    gross_collections_inr: number;
    output_gst_liability_inr: number;
    taxable_revenue_inr: number;
    yoga_packs_recognized_inr: number;
    drop_ins_recognized_inr: number;
    cafe_sales_recognized_inr: number;
    deferred_revenue_liability_inr: number;
  };
  cogs: {
    mode: "periodic_bounded" | "purchase_movement_estimate";
    label: string;
    beginning_inventory_inr: number;
    purchases_inr: number;
    ending_inventory_inr: number;
    total_cogs_inr: number;
    valuation_method: string;
    is_estimate: boolean;
    disclaimer: string;
  };
  operating_expenses: {
    total_inr: number;
    breakdown: {
      category: string;
      amount_inr: number;
      is_real_gateway_fee?: boolean;
    }[];
  };
  summary: {
    gross_profit_inr: number;
    gross_margin_pct: number;
    net_operating_income_inr: number;
    net_profit_margin_pct: number;
    gst_net_payable_inr: number;
  };
}

export async function GET(request: Request) {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const mode = (searchParams.get("mode") as "cash" | "consumption") || "cash";
    const periodBounded = searchParams.get("bounded") !== "false";

    const [persistedOrders, snapshot] = await Promise.all([
      listPersistedOrders(500),
      fetchManagementFinancialSnapshot(),
    ]);

    // 1. Live Café Revenue from Postgres `orders`
    let cafeTaxableInr = 0;
    let cafeGstInr = 0;
    let cafeGrossInr = 0;
    for (const ord of persistedOrders) {
      if (
        ord.status !== "cancelled" &&
        ord.status !== "payment_failed" &&
        ord.status !== "rejected"
      ) {
        cafeTaxableInr += (ord.subtotalPaise || 0) / 100;
        cafeGstInr += ((ord.cgstPaise || 0) + (ord.sgstPaise || 0)) / 100;
        cafeGrossInr += (ord.totalGrossPaise || 0) / 100;
      }
    }

    // 2. Live Studio Revenue from captured Postgres `payments` minus processed `refunds`
    let packGrossInr = 0;
    let dropInGrossInr = 0;
    let gatewayFeesInr = 0;
    for (const pay of snapshot.payments) {
      const amt = Number(pay.amount_inr || 0);
      gatewayFeesInr += Number(pay.commission_amount_inr || 0);
      if (pay.item_type === "pack" || pay.item_type === "pack_type") {
        packGrossInr += amt;
      } else if (pay.item_type !== "cafe_order") {
        dropInGrossInr += amt;
      }
    }

    const totalRefundsGrossInr = snapshot.refunds.reduce(
      (sum: number, r: any) => sum + Number(r.amount_inr || 0),
      0
    );

    const netPackGrossInr = Math.max(0, packGrossInr - totalRefundsGrossInr);
    const packTaxableInr = netPackGrossInr / 1.18;
    const packGstInr = netPackGrossInr - packTaxableInr;

    const dropInTaxableInr = dropInGrossInr / 1.18;
    const dropInGstInr = dropInGrossInr - dropInTaxableInr;

    const grossCollections = cafeGrossInr + netPackGrossInr + dropInGrossInr;
    const outputGstLiability = cafeGstInr + packGstInr + dropInGstInr;
    const totalTaxableCashBasis = cafeTaxableInr + packTaxableInr + dropInTaxableInr;

    // 3. Real Deferred Revenue in Consumption Mode from unconsumed `user_packs` credits
    let deferredRevenue = 0;
    if (mode === "consumption") {
      for (const up of snapshot.userPacks) {
        const initCred = Number(up.initial_credits || 0);
        const remCred = Number(up.remaining_credits || 0);
        const packPriceInr = Number((up.pack_types as any)?.price_inr || 0);
        if (initCred > 0 && remCred > 0 && packPriceInr > 0) {
          const taxablePackPrice = packPriceInr / 1.18;
          deferredRevenue += taxablePackPrice * (remCred / initCred);
        }
      }
      deferredRevenue = Math.min(deferredRevenue, packTaxableInr);
    }

    const recognizedTaxableRevenue = Math.max(0, totalTaxableCashBasis - deferredRevenue);

    // 4. Real COGS from Postgres `deliveries` and `stock_movements`
    const purchases = snapshot.deliveries.reduce(
      (sum: number, d: any) => sum + Number(d.invoice_amount || 0),
      0
    );
    const depletionCogs = snapshot.stockMovements
      .filter((m: any) => m.movement_type === "dish_sale_depletion")
      .reduce(
        (sum: number, m: any) =>
          sum + Math.abs(Number(m.quantity || 0)) * Number(m.cost_per_unit || 0),
        0
      );

    const totalCogs = periodBounded ? depletionCogs : purchases;
    const cogsData = periodBounded
      ? {
          mode: "periodic_bounded" as const,
          label: "Recorded Inventory Depletion COGS (Postgres Ledger)",
          beginning_inventory_inr: 0,
          purchases_inr: Number(purchases.toFixed(2)),
          ending_inventory_inr: 0,
          total_cogs_inr: Number(totalCogs.toFixed(2)),
          valuation_method: "Weighted Average Cost (WAC)",
          is_estimate: false,
          disclaimer:
            "Computed strictly from persisted Postgres stock_movements and verified supplier deliveries.",
        }
      : {
          mode: "purchase_movement_estimate" as const,
          label: "Purchase-Based Inventory Movement Estimate",
          beginning_inventory_inr: 0,
          purchases_inr: Number(purchases.toFixed(2)),
          ending_inventory_inr: 0,
          total_cogs_inr: Number(purchases.toFixed(2)),
          valuation_method: "Purchase Invoice Cost",
          is_estimate: true,
          disclaimer:
            "Computed strictly from persisted supplier delivery invoices in Postgres.",
        };

    // 5. Real Operating Expenses (gateway fees from captured payments; no hardcoded estimates)
    const opexBreakdown =
      gatewayFeesInr > 0
        ? [
            {
              category: "Payment Gateway Fees (Captured Settlements)",
              amount_inr: Number(gatewayFeesInr.toFixed(2)),
              is_real_gateway_fee: true,
            },
          ]
        : [];
    const totalOpex = opexBreakdown.reduce((acc, it) => acc + it.amount_inr, 0);

    // 6. Profit & Margins (safe division when revenue is 0)
    const grossProfit = recognizedTaxableRevenue - cogsData.total_cogs_inr;
    const grossMarginPct =
      recognizedTaxableRevenue > 0
        ? Number(((grossProfit / recognizedTaxableRevenue) * 100).toFixed(1))
        : 0;
    const netOperatingIncome = grossProfit - totalOpex;
    const netProfitMarginPct =
      recognizedTaxableRevenue > 0
        ? Number(((netOperatingIncome / recognizedTaxableRevenue) * 100).toFixed(1))
        : 0;

    const currentMonthLabel = new Date().toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    });

    const report: FinancialPLReport = {
      period: `${currentMonthLabel} (Live Postgres Ledger)`,
      is_stocktake_bounded: periodBounded,
      revenue_recognition_mode: mode,
      revenue: {
        gross_collections_inr: Number(grossCollections.toFixed(2)),
        output_gst_liability_inr: Number(outputGstLiability.toFixed(2)),
        taxable_revenue_inr: Number(recognizedTaxableRevenue.toFixed(2)),
        yoga_packs_recognized_inr: Number(Math.max(0, packTaxableInr - deferredRevenue).toFixed(2)),
        drop_ins_recognized_inr: Number(dropInTaxableInr.toFixed(2)),
        cafe_sales_recognized_inr: Number(cafeTaxableInr.toFixed(2)),
        deferred_revenue_liability_inr: Number(deferredRevenue.toFixed(2)),
      },
      cogs: cogsData,
      operating_expenses: {
        total_inr: Number(totalOpex.toFixed(2)),
        breakdown: opexBreakdown,
      },
      summary: {
        gross_profit_inr: Number(grossProfit.toFixed(2)),
        gross_margin_pct: grossMarginPct,
        net_operating_income_inr: Number(netOperatingIncome.toFixed(2)),
        net_profit_margin_pct: netProfitMarginPct,
        gst_net_payable_inr: Number(outputGstLiability.toFixed(2)),
      },
    };

    return NextResponse.json({ success: true, report }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to generate financial statement" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
