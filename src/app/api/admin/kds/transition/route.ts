import { NextResponse } from 'next/server';
import { requireRole, NO_STORE_HEADERS } from '@/lib/auth/session';
import {
  enqueuePrintJobInDb,
  getKotByIdFromDb,
  listKotsFromDb,
  updateKotInDb,
} from '@/lib/cafe/kot-router';
import {
  getPersistedOrderById,
  updatePersistedOrder,
} from '@/lib/cafe/db-cafe-store';
import { deriveOrderStatus } from '@/lib/cafe/kot-state-derivation';
import { reopenTable } from '@/lib/cafe/table-service';
import { depleteStockForKot } from '@/lib/services/recipe-depletion-service';
import { nextDocumentNumber } from '@/lib/cafe/document-counter';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requireRole(['owner', 'admin', 'manager', 'kitchen_staff']);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { kotId, action, rejectionReason } = body;

    if (!kotId || !action) {
      return NextResponse.json(
        { success: false, error: 'kotId and action are required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const kot = await getKotByIdFromDb(kotId);
    if (!kot) {
      return NextResponse.json(
        { success: false, error: `KOT ${kotId} not found.` },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const order = await getPersistedOrderById(kot.orderId);
    let nextStatus = kot.status;
    let refundDetails: any = null;
    const nowIso = new Date().toISOString();
    const patch: Parameters<typeof updateKotInDb>[1] = { workflowStatus: nextStatus };

    switch (action) {
      case 'accept':
        nextStatus = 'accepted';
        patch.workflowStatus = nextStatus;
        patch.acceptedAt = nowIso;
        break;

      case 'start_prep':
        nextStatus = 'preparing';
        patch.workflowStatus = nextStatus;
        patch.startedPrepAt = nowIso;
        if (kot.items && kot.items.length > 0) {
          depleteStockForKot(kot.id, kot.kotNumber, kot.station, kot.items);
        }
        break;

      case 'ready':
        nextStatus = 'ready';
        patch.workflowStatus = nextStatus;
        break;

      case 'serve':
      case 'handed_over_to_rider':
        nextStatus = 'served';
        patch.workflowStatus = nextStatus;
        patch.completedAt = nowIso;
        break;

      case 'undo':
      case 'recall':
        if (kot.status === 'served') nextStatus = 'ready';
        else if (kot.status === 'ready') nextStatus = 'preparing';
        else if (kot.status === 'preparing') nextStatus = 'accepted';
        patch.workflowStatus = nextStatus;
        break;

      case 'reprint_kot': {
        const nextReprintCount = (kot.reprintCount || 0) + 1;
        patch.reprintCount = nextReprintCount;

        const printerTarget =
          kot.station === 'food'
            ? 'printer_food'
            : kot.station === 'beverage'
            ? 'printer_bev'
            : 'printer_dessert';

        await enqueuePrintJobInDb({
          orderId: kot.orderId,
          kotId: kot.id,
          station: kot.station,
          jobType: 'kot_ticket',
          printerTarget,
          jobData: {
            orderNumber: order?.orderNumber || kot.kotNumber,
            tableNumber: order?.tableNumber || 'Table',
            kotNumber: kot.kotNumber,
            station: kot.station,
            type: 'kot_ticket',
            createdAt: kot.createdAt,
            reprintCount: nextReprintCount,
            originalPrintedAt: kot.createdAt,
            reprintedAt: nowIso,
            specialInstructions: order?.specialInstructions || undefined,
            items: (kot.items || []).map((it: any) => ({
              name: it.name,
              quantity: it.quantity,
              specialInstructions: it.specialInstructions,
              modifiers: it.modifiers?.map((m: any) => m.name || m),
            })),
          },
        });
        break;
      }

      case 'reject': {
        nextStatus = 'rejected';
        const reason = rejectionReason || 'Kitchen station unable to fulfill item';
        const rejectedItemsSubtotal = (kot.items || []).reduce(
          (sum: number, item: any) => sum + (item.unitPricePaise || 0) * (item.quantity || 1),
          0
        );
        const rejectedGst = Math.round((rejectedItemsSubtotal * 5) / 100);
        const refundGrossPaise = rejectedItemsSubtotal + rejectedGst;
        const creditNoteNumber = await nextDocumentNumber('CN');
        const refundId = `rfnd_${Date.now().toString().slice(-10)}`;

        refundDetails = {
          refundId,
          creditNoteNumber,
          refundGrossPaise,
          taxableReversedPaise: rejectedItemsSubtotal,
          gstReversedPaise: rejectedGst,
          reason,
        };

        patch.workflowStatus = nextStatus;
        patch.textReason = reason;
        patch.refundDetails = refundDetails;
        break;
      }

      default:
        return NextResponse.json(
          { success: false, error: `Invalid action: ${action}` },
          { status: 400, headers: NO_STORE_HEADERS }
        );
    }

    const updatedKot = await updateKotInDb(kot.id, patch);

    // Derive aggregate order status from all persisted KOTs for this order
    const allOrderKots = await listKotsFromDb({ orderId: kot.orderId, includeServed: true });
    const derived = deriveOrderStatus((order?.status || 'paid') as any, allOrderKots as any);

    if (order) {
      await updatePersistedOrder(order.id, (meta) => ({
        ...meta,
        workflowStatus: derived.orderStatus,
      }));
    }

    let tableReopened = false;
    if (derived.allNonRejectedServed && order?.tableToken) {
      tableReopened = await reopenTable(order.tableToken);
    }

    return NextResponse.json(
      {
        success: true,
        kot: {
          id: updatedKot.id,
          status: updatedKot.status,
          station: updatedKot.station,
        },
        order: {
          id: order?.id,
          status: derived.orderStatus,
          allNonRejectedServed: derived.allNonRejectedServed,
          hasPartialRejection: derived.hasPartialRejection,
        },
        refundDetails,
        tableReopened,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Transition error' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
