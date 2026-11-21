import { NextResponse } from 'next/server';
import { requireRole, NO_STORE_HEADERS } from '@/lib/auth/session';
import { MANAGEMENT_ROLES } from '@/lib/auth/roles';
import {
  getPersistedOrderById,
  listPersistedOrders,
  updatePersistedOrder,
} from '@/lib/cafe/db-cafe-store';
import { enqueuePrintJobInDb, routeOrderToStations } from '@/lib/cafe/kot-router';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireRole(['owner', 'admin', 'manager', 'front_desk']);
  if (!auth.ok) return auth.response;

  const allOrders = await listPersistedOrders(100);
  const pendingOrders = allOrders.filter((o) => o.status === 'cash_verification_pending');

  return NextResponse.json(
    {
      success: true,
      count: pendingOrders.length,
      orders: pendingOrders,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const callerRole = auth.user.role;
    const staffName = auth.user.fullName;

    const body = await request.json();
    const { orderId, approved = true } = body;

    const order = await getPersistedOrderById(orderId);
    if (!order) {
      return NextResponse.json(
        { success: false, error: 'Order not found' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (!approved) {
      const rejected = await updatePersistedOrder(order.id, (meta) => ({
        ...meta,
        workflowStatus: 'rejected',
        cashReceivedApproved: false,
      }));
      return NextResponse.json(
        {
          success: true,
          message: 'Cash payment rejected',
          order: rejected,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Approve cash payment in Postgres
    const approvedOrder = await updatePersistedOrder(order.id, (meta) => ({
      ...meta,
      workflowStatus: 'paid',
      cashReceivedApproved: true,
      cashApprovedBy: `${staffName} (${callerRole})`,
      cashApprovedAt: new Date().toISOString(),
    }));

    // Enqueue cash drawer pulse job in Postgres
    await enqueuePrintJobInDb({
      orderId: order.id,
      station: null,
      jobType: 'drawer_kick',
      printerTarget: 'printer_pos',
      jobData: {
        orderNumber: order.orderNumber,
        tableNumber: order.tableNumber,
        type: 'test_slip',
        createdAt: new Date().toISOString(),
        openCashDrawer: true,
        items: [],
      },
    });

    // Dispatch KOTs & receipt jobs to Postgres
    const routingResult = await routeOrderToStations({
      orderId: order.id,
      orderNumber: order.orderNumber,
      tableNumber: order.tableNumber,
      items: order.items,
      subtotalPaise: order.subtotalPaise,
      cgstPaise: order.cgstPaise,
      sgstPaise: order.sgstPaise,
      totalGrossPaise: order.totalGrossPaise,
      gstin: '27AAAAA0000A1Z5',
      specialInstructions: order.specialInstructions || undefined,
    });

    return NextResponse.json(
      {
        success: true,
        message: `Cash payment of Rs. ${(order.totalGrossPaise / 100).toFixed(2)} approved by ${staffName}. KOTs dispatched and cash drawer pulse enqueued.`,
        order: {
          ...approvedOrder,
          kots: routingResult.kots,
          printJobIds: routingResult.printJobIds,
        },
        kickCashDrawer: true,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Approval failed' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
