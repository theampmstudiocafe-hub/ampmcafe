import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { requireRole, NO_STORE_HEADERS } from '@/lib/auth/session';
import { calculateOrderBill } from '@/lib/cafe/pricing-tax-engine';
import { routeOrderToStations } from '@/lib/cafe/kot-router';
import {
  createPersistedOrder,
  generateOrderStatusToken,
  loadPricingSettingsFromDb,
  resolveMenuItemsFromDb,
} from '@/lib/cafe/db-cafe-store';
import { getTableByToken, lockTableOrderInProgress } from '@/lib/cafe/table-service';
import { nextDocumentNumber } from '@/lib/cafe/document-counter';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requireRole(['owner', 'admin', 'manager', 'front_desk']);
  if (!auth.ok) return auth.response;

  try {
    const callerRole = auth.user.role;
    const staffName = auth.user.fullName;

    const body = await request.json();
    const {
      terminalId = 'POS1',
      orderType = 'takeaway',
      tableNumber,
      tableToken,
      items,
      tenderMode,
      upiUtrReference,
      discountPercent = 0,
      discountReason,
      invoicingMode = 'per_terminal_series',
      clientMutationId,
      notes,
      cashReceivedApproved = true,
      cashReceivedPaise,
      cashApprovedBy,
      customerName,
      customerGstin,
      specialInstructions,
    } = body;

    // Strict Studio / Cafe Separation
    if (body.chargeMemberCredits || body.memberPackId || tenderMode === 'member_account') {
      return NextResponse.json(
        {
          success: false,
          error: 'Forbidden: Studio class pack credits cannot be cross-billed or deducted for café orders (Strict Studio/Café Separation Policy)',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'A valid items array is required' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // Role-based discount caps
    const discount = Number(discountPercent) || 0;
    if (discount > 0) {
      if (!discountReason || discountReason.trim().length < 5) {
        return NextResponse.json(
          { success: false, error: 'A mandatory audit reason of at least 5 characters is required for any discount' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      if (callerRole === 'front_desk' && discount > 10) {
        return NextResponse.json(
          { success: false, error: 'Permission denied: Front Desk staff discount is capped at maximum 10%. Overrides require Manager or Owner.' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      if (callerRole === 'manager' && discount > 25) {
        return NextResponse.json(
          { success: false, error: 'Permission denied: Manager discount is capped at maximum 25%. Overrides require Owner.' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
    }

    // Authoritative server-side price lookup from Postgres `menu_items`
    const authoritativeItems = await resolveMenuItemsFromDb(items);
    const pricingSettings = await loadPricingSettingsFromDb();
    const baseBill = calculateOrderBill(authoritativeItems, pricingSettings);
    let finalSubtotalPaise = baseBill.subtotalPaise;

    if (discount > 0) {
      const discountPaise = Math.round((baseBill.subtotalPaise * discount) / 100);
      finalSubtotalPaise = baseBill.subtotalPaise - discountPaise;
    }

    const halfGst = pricingSettings.foodGstPercent / 2;
    const cgstPaise = Math.round((finalSubtotalPaise * halfGst) / 100);
    const sgstPaise = Math.round((finalSubtotalPaise * halfGst) / 100);
    const totalGrossPaise = finalSubtotalPaise + cgstPaise + sgstPaise;

    // DB-backed <= 16-char GST invoice number (e.g. P1/26-27/0001 = 13 chars, PR/26-27/0001 = 13 chars)
    const invoiceNumber = await nextDocumentNumber(
      invoicingMode === 'provisional_slip' ? 'PR' : terminalId
    );

    const orderNumber = `POS-${terminalId}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const isCash = tenderMode === 'cash';
    const isApproved = !isCash || Boolean(cashReceivedApproved);
    const initialStatus = isApproved ? 'paid' : 'cash_verification_pending';
    const cashPaise = cashReceivedPaise || (isCash ? totalGrossPaise : 0);
    const changeDuePaise = isCash ? Math.max(0, cashPaise - totalGrossPaise) : 0;

    let resolvedTableId: string | null = null;
    let resolvedTableNumber = orderType === 'dine_in' ? tableNumber || 'Table 1' : `Counter (${orderType})`;
    if (orderType === 'dine_in' && tableToken) {
      const tbl = await getTableByToken(tableToken);
      if (tbl) {
        resolvedTableId = tbl.id;
        resolvedTableNumber = tbl.table_number;
      }
    }

    const persisted = await createPersistedOrder({
      tableId: resolvedTableId,
      source: 'counter',
      orderNumber,
      idempotencyKey: clientMutationId || null,
      subtotalPaise: finalSubtotalPaise,
      serviceChargePaise: 0,
      taxGstPaise: cgstPaise + sgstPaise,
      totalGrossPaise,
      meta: {
        workflowStatus: initialStatus,
        statusToken: generateOrderStatusToken(),
        tableToken: tableToken || null,
        tableNumber: resolvedTableNumber,
        orderType,
        tenderMode,
        invoiceNumber,
        cashReceivedApproved: isApproved,
        cashApprovedBy: isApproved ? (cashApprovedBy || staffName) : null,
        cashApprovedAt: isApproved ? new Date().toISOString() : null,
        cashReceivedPaise: isCash ? cashPaise : null,
        changeDuePaise: isCash ? changeDuePaise : null,
        cgstPaise,
        sgstPaise,
        discountPercent: discount,
        discountReason: discountReason || null,
        customerName: customerName || null,
        customerGstin: customerGstin || null,
        upiUtrReference: upiUtrReference || null,
        specialInstructions: specialInstructions || notes || null,
        createdBy: `${staffName} (${callerRole})`,
        items: authoritativeItems,
      },
    });

    if (orderType === 'dine_in' && tableToken) {
      await lockTableOrderInProgress(tableToken, persisted.id);
    }

    let routingResult: any = { kots: [], printJobIds: [] };
    if (isApproved) {
      routingResult = await routeOrderToStations({
        orderId: persisted.id,
        orderNumber: persisted.orderNumber,
        tableNumber: persisted.tableNumber,
        items: authoritativeItems,
        subtotalPaise: finalSubtotalPaise,
        cgstPaise,
        sgstPaise,
        totalGrossPaise,
        gstin: '27AAAAA0000A1Z5',
        specialInstructions: persisted.specialInstructions || undefined,
      });
    }

    return NextResponse.json(
      {
        success: true,
        kickCashDrawer: isCash && isApproved,
        order: {
          id: persisted.id,
          orderNumber: persisted.orderNumber,
          invoiceNumber,
          tableNumber: persisted.tableNumber,
          status: persisted.status,
          tenderMode,
          cashReceivedApproved: isApproved,
          cashReceivedPaise: isCash ? cashPaise : null,
          changeDuePaise: isCash ? changeDuePaise : null,
          customerName: customerName || null,
          customerGstin: customerGstin || null,
          subtotalPaise: finalSubtotalPaise,
          cgstPaise,
          sgstPaise,
          totalGrossPaise,
          kots: routingResult.kots,
          printJobIds: routingResult.printJobIds,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'POS billing failed' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
