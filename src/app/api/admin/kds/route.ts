import { NextResponse } from 'next/server';
import { requireRole, NO_STORE_HEADERS } from '@/lib/auth/session';
import { listKotsFromDb } from '@/lib/cafe/kot-router';
import { listPersistedOrders } from '@/lib/cafe/db-cafe-store';
import { deriveOrderStatus } from '@/lib/cafe/kot-state-derivation';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireRole(['owner', 'admin', 'manager', 'kitchen_staff', 'front_desk']);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const station = searchParams.get('station') || 'all';

    const [activeKots, allKots, orders] = await Promise.all([
      listKotsFromDb({ station, includeServed: false }),
      listKotsFromDb({ includeServed: true }),
      listPersistedOrders(100),
    ]);

    const ordersById = new Map(orders.map((o) => [o.id, o]));

    const enriched = activeKots.map((kot) => {
      const order = ordersById.get(kot.orderId);
      const allOrderKots = allKots.filter((k) => k.orderId === kot.orderId);
      const derived = deriveOrderStatus((order?.status || 'paid') as any, allOrderKots as any);

      const elapsedMs = Date.now() - new Date(kot.createdAt).getTime();
      const elapsedMins = Math.floor(elapsedMs / 60000);

      return {
        ...kot,
        tableNumber: order?.tableNumber || 'Counter',
        orderNumber: order?.orderNumber || 'AMPM-ORDER',
        orderStatus: derived.orderStatus,
        elapsedMinutes: elapsedMins,
        slaTier: elapsedMins < 10 ? 'green' : elapsedMins < 20 ? 'yellow' : 'red',
      };
    });

    return NextResponse.json(
      {
        success: true,
        kots: enriched,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'KDS error' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
