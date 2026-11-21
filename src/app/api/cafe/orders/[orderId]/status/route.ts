import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { listKotsFromDb } from "@/lib/cafe/kot-router";
import { getPersistedOrderById } from "@/lib/cafe/db-cafe-store";
import { deriveOrderStatus } from "@/lib/cafe/kot-state-derivation";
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
 * Minimal public guest-facing order status endpoint backed by Postgres and scoped
 * strictly to the cryptographic order status token (`?token=...`).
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

  const order = await getPersistedOrderById(orderId);
  if (!order) {
    return NextResponse.json(
      { success: false, error: "Order not found." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (!tokensMatch(order.statusToken, token)) {
    return NextResponse.json(
      { success: false, error: "Invalid order status token." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const orderKots = await listKotsFromDb({ orderId: order.id, includeServed: true });
  const derivedStatus =
    orderKots.length > 0
      ? deriveOrderStatus(order.status || "paid", orderKots as any).orderStatus
      : order.status;

  return NextResponse.json(
    {
      success: true,
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        tableNumber: order.tableNumber,
        tableToken: order.tableToken,
        orderStatus: derivedStatus,
        items: (order.items || []).map((i) => ({
          name: i.name,
          quantity: i.quantity,
        })),
        invoiceNumber: order.invoiceNumber || null,
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}
