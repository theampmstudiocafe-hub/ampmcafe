import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { memoryOrdersMap } from "@/lib/cafe/order-store";
import { memoryKotsStore } from "@/lib/cafe/kot-router";
import { deriveOrderStatus } from "@/lib/cafe/kot-state-derivation";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { NO_STORE_HEADERS } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

function tokensMatch(expected: string | null | undefined, provided: string | null | undefined): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Minimal public guest-facing order status endpoint scoped strictly to the
 * cryptographic order status token (`?token=...`). Never leaks admin/KDS data
 * or other guests' orders.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const { orderId } = await context.params;
  const token = request.nextUrl.searchParams.get("token");

  if (!orderId || !token) {
    return NextResponse.json(
      { success: false, error: "Order token is required to view status." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  // 1. Check persisted Postgres orders first (when orderId is a UUID)
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(orderId)) {
    try {
      const service = createServiceRoleClient();
      const { data: dbOrder } = await service
        .from("orders")
        .select(
          "id, order_number, status, notes, table_id, dining_tables(table_number, qr_code_token), order_items(item_name, quantity), kots(status, station, kot_number)"
        )
        .eq("id", orderId)
        .maybeSingle();

      if (dbOrder) {
        // Token stored either in order_status_token column or notes metadata
        const storedToken = (dbOrder as any).order_status_token;
        if (!tokensMatch(storedToken, token)) {
          return NextResponse.json(
            { success: false, error: "Invalid order status token." },
            { status: 403, headers: NO_STORE_HEADERS }
          );
        }

        const kots = ((dbOrder as any).kots || []) as Array<{ status: string; station: string; kot_number: string }>;
        const derivedStatus =
          kots.length > 0
            ? deriveOrderStatus(
                dbOrder.status,
                kots.map((k, idx) => ({
                  id: `kot-${idx}`,
                  orderId: dbOrder.id,
                  kotNumber: k.kot_number,
                  station: k.station as any,
                  status: k.status as any,
                  items: [],
                }))
              ).orderStatus
            : dbOrder.status;

        const tableInfo = Array.isArray((dbOrder as any).dining_tables)
          ? (dbOrder as any).dining_tables[0]
          : (dbOrder as any).dining_tables;

        return NextResponse.json(
          {
            success: true,
            order: {
              id: dbOrder.id,
              orderNumber: dbOrder.order_number,
              tableNumber: tableInfo?.table_number || "Table",
              tableToken: tableInfo?.qr_code_token || null,
              orderStatus: derivedStatus,
              items: ((dbOrder as any).order_items || []).map((i: any) => ({
                name: i.item_name,
                quantity: i.quantity,
              })),
              invoiceNumber: (dbOrder as any).invoice_number || null,
            },
          },
          { headers: NO_STORE_HEADERS }
        );
      }
    } catch {
      // Fall through to transient store check
    }
  }

  // 2. Fallback lookup for in-flight orders (removed once Milestone 5 completes DB persistence)
  const memOrder = memoryOrdersMap.get(orderId);
  if (!memOrder) {
    return NextResponse.json(
      { success: false, error: "Order not found." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (!tokensMatch(memOrder.statusToken, token)) {
    return NextResponse.json(
      { success: false, error: "Invalid order status token." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const orderKots = Array.from(memoryKotsStore.values()).filter(
    (k) => k.orderId === orderId
  );
  const derivedStatus =
    orderKots.length > 0
      ? deriveOrderStatus(memOrder.status || "paid", orderKots as any).orderStatus
      : memOrder.status;

  return NextResponse.json(
    {
      success: true,
      order: {
        id: memOrder.id,
        orderNumber: memOrder.orderNumber,
        tableNumber: memOrder.tableNumber,
        tableToken: memOrder.tableToken,
        orderStatus: derivedStatus,
        items: (memOrder.items || []).map((i: any) => ({
          name: i.name || i.itemName,
          quantity: i.quantity,
        })),
        invoiceNumber: memOrder.invoiceNumber || null,
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}
