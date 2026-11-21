import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getTableByToken, reserveTableAtomic } from '@/lib/cafe/table-service';
import { calculateOrderBill } from '@/lib/cafe/pricing-tax-engine';
import {
  createPersistedOrder,
  generateOrderStatusToken,
  loadPricingSettingsFromDb,
  resolveMenuItemsFromDb,
} from '@/lib/cafe/db-cafe-store';
import { paymentProvider } from '@/lib/providers/payment/razorpay-provider';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      tableToken,
      items,
      idempotencyKey,
      specialInstructions,
      isReorder,
    } = body;

    if (!tableToken || !items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Table token and valid items array are required.' },
        { status: 400 }
      );
    }

    const table = await getTableByToken(tableToken);
    if (!table) {
      return NextResponse.json(
        { success: false, error: 'Invalid or inactive table QR token.' },
        { status: 404 }
      );
    }

    // 1. Authoritative server-side price & availability lookup from Postgres `menu_items`
    const authoritativeItems = await resolveMenuItemsFromDb(items);
    const pricingSettings = await loadPricingSettingsFromDb();
    const bill = calculateOrderBill(authoritativeItems, pricingSettings);

    const statusToken = generateOrderStatusToken();
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const orderNumber = `AMPM-${dateStamp}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    // 2. Create Razorpay Order (live test/prod API when configured, fallback ID otherwise)
    const rzpOrder = await paymentProvider.createOrder({
      amountInr: Number((bill.totalGrossPaise / 100).toFixed(2)),
      receipt: orderNumber,
      itemType: 'cafe_order' as any,
      itemId: table.id,
      notes: {
        tableToken,
        tableNumber: table.table_number,
        orderNumber,
      },
    });

    // 3. Persist order + order_items in Postgres `orders`
    const persisted = await createPersistedOrder({
      tableId: table.id,
      source: 'dine_in_qr',
      orderNumber,
      externalOrderId: rzpOrder.orderId,
      idempotencyKey: idempotencyKey || null,
      subtotalPaise: bill.subtotalPaise,
      serviceChargePaise: bill.serviceChargePaise,
      taxGstPaise: bill.totalGstPaise,
      totalGrossPaise: bill.totalGrossPaise,
      meta: {
        workflowStatus: 'payment_pending',
        statusToken,
        tableToken,
        tableNumber: table.table_number,
        orderType: 'dine_in',
        razorpayOrderId: rzpOrder.orderId,
        cgstPaise: bill.cgstPaise,
        sgstPaise: bill.sgstPaise,
        specialInstructions: specialInstructions || null,
        items: authoritativeItems,
      },
    });

    // 4. Atomic table hold reservation in Postgres `dining_tables` (4 min TTL)
    const reserveResult = await reserveTableAtomic(
      tableToken,
      persisted.id,
      4,
      Boolean(isReorder)
    );
    if (!reserveResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: reserveResult.error || 'Table is not available for reservation.',
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      razorpayLiveConfigured: paymentProvider.isLiveConfigured(),
      order: {
        id: persisted.id,
        orderNumber: persisted.orderNumber,
        tableNumber: persisted.tableNumber,
        subtotalPaise: bill.subtotalPaise,
        cgstPaise: bill.cgstPaise,
        sgstPaise: bill.sgstPaise,
        totalGrossPaise: bill.totalGrossPaise,
        razorpayOrderId: rzpOrder.orderId,
        razorpayKeyId: rzpOrder.keyId,
        statusToken: persisted.statusToken,
        status: 'payment_pending',
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to create order' },
      { status: 500 }
    );
  }
}
