import { NextResponse } from 'next/server';
import crypto from 'crypto';
import {
  getPersistedOrderByRazorpayId,
  updatePersistedOrder,
} from '@/lib/cafe/db-cafe-store';
import { handleLatePaymentDecision, lockTableOrderInProgress } from '@/lib/cafe/table-service';
import { routeOrderToStations } from '@/lib/cafe/kot-router';
import { nextDocumentNumber } from '@/lib/cafe/document-counter';
import { paymentProvider } from '@/lib/providers/payment/razorpay-provider';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
    if (!webhookSecret) {
      return NextResponse.json(
        { success: false, error: 'Webhook secret not configured' },
        { status: 500 }
      );
    }

    const rawBody = await request.text();
    const signature = request.headers.get('x-razorpay-signature') || '';

    // Verify HMAC-SHA256 signature (constant-time)
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSignature, 'utf8');
    const isSignatureValid =
      sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);

    if (!isSignatureValid) {
      return NextResponse.json(
        { success: false, error: 'Invalid webhook signature' },
        { status: 400 }
      );
    }

    const payload = JSON.parse(rawBody);
    const event = payload.event;

    if (event !== 'order.paid' && event !== 'payment.captured') {
      return NextResponse.json({ success: true, message: `Ignored event ${event}` });
    }

    const paymentEntity = payload.payload?.payment?.entity || payload.payment || {};
    const razorpayOrderId = paymentEntity.order_id || payload.order_id;
    const paymentId = paymentEntity.id || `pay_${Date.now()}`;

    // Lookup persisted order in Postgres
    const order = await getPersistedOrderByRazorpayId(razorpayOrderId);
    if (!order) {
      return NextResponse.json(
        { success: false, error: `Order for Razorpay Order ${razorpayOrderId} not found` },
        { status: 404 }
      );
    }

    // Idempotency check: if already paid, return 200 OK immediately
    if (
      order.status === 'paid' ||
      order.status === 'accepted' ||
      order.status === 'preparing' ||
      order.status === 'ready' ||
      order.status === 'served'
    ) {
      return NextResponse.json({
        success: true,
        message: 'Order already processed (idempotent)',
        orderNumber: order.orderNumber,
        invoiceNumber: order.invoiceNumber,
      });
    }

    // 1. Check Table State & Late Payment Decision in Postgres
    if (order.tableToken) {
      const lateDecision = await handleLatePaymentDecision(
        order.tableToken,
        order.id,
        order.totalGrossPaise
      );

      if (lateDecision.action === 'refunded') {
        const refundRes = await paymentProvider.refundPayment(
          paymentId,
          Number((order.totalGrossPaise / 100).toFixed(2)),
          'Late payment arrived after table hold expired and table was reassigned'
        );

        await updatePersistedOrder(order.id, (meta) => ({
          ...meta,
          workflowStatus: 'rejected',
          razorpayPaymentId: paymentId,
          invoiceNumber: lateDecision.creditNoteNumber || null,
        }));

        return NextResponse.json({
          success: true,
          action: 'auto_refunded',
          reason: 'Late payment arrived after table hold expired and table was reassigned',
          creditNoteNumber: lateDecision.creditNoteNumber,
          refundId: refundRes.refundId || lateDecision.refundId,
        });
      }

      // 2. Lock table to 'order_in_progress' in Postgres
      await lockTableOrderInProgress(order.tableToken, order.id);
    }

    // 3. Generate DB-backed gapless <= 16-char FY Invoice Number (AM/26-27/XXXX)
    const invoiceNumber = await nextDocumentNumber('AM');
    await updatePersistedOrder(order.id, (meta) => ({
      ...meta,
      workflowStatus: 'paid',
      razorpayPaymentId: paymentId,
      invoiceNumber,
    }));

    // 4. Decompose line items into Station KOTs & Print Jobs in Postgres
    const routingResult = await routeOrderToStations({
      orderId: order.id,
      orderNumber: order.orderNumber,
      tableNumber: order.tableNumber,
      items: order.items,
      subtotalPaise: order.subtotalPaise,
      serviceChargePaise: order.serviceChargePaise,
      cgstPaise: order.cgstPaise,
      sgstPaise: order.sgstPaise,
      totalGrossPaise: order.totalGrossPaise,
      gstin: '27AAAAA0000A1Z5',
      specialInstructions: order.specialInstructions || undefined,
    });

    return NextResponse.json({
      success: true,
      message: 'Payment verified, invoice generated, and KOTs dispatched to stations.',
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        tableNumber: order.tableNumber,
        status: 'paid',
        invoiceNumber,
        kots: routingResult.kots,
        printJobIds: routingResult.printJobIds,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Webhook error' },
      { status: 500 }
    );
  }
}
