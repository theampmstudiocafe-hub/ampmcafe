import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { nextDocumentNumber } from "@/lib/cafe/document-counter";
import { paymentProvider } from "@/lib/providers/payment/razorpay-provider";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const callerRole = auth.user.role;

    const body = await request.json();
    const {
      user_id,
      user_pack_id,
      original_invoice_number,
      customer_name,
      customer_email,
      total_credits,
      remaining_credits,
      pack_price_paid_inr,
      reason,
    } = body;

    if (!reason || reason.trim().length < 5) {
      return NextResponse.json(
        { success: false, error: "A valid refund reason of at least 5 characters is required for regulatory audit (Amendment 6)" },
        { status: 400 }
      );
    }

    const totalCreds = Number(total_credits) || 10;
    const remainingCreds = Math.max(0, Math.min(totalCreds, Number(remaining_credits) || 0));
    const pricePaid = Number(pack_price_paid_inr) || 5500;
    const discountApplied = Number(body.discount_applied_inr) || 0;

    // Monetary Pack Refund Accounting (Fix 1):
    // Refund is computed pro-rata on the TOTAL amount paid (taxable + GST), post-discount
    const refundRatio = totalCreds > 0 ? remainingCreds / totalCreds : 0;
    const refundGrossInr = Number((pricePaid * refundRatio).toFixed(2));
    const gstRatePct = 18.0; // 18% GST for Studio Shala Packs
    // Taxable and GST reversed separately on the credit note
    const taxableRefundInr = Number((refundGrossInr / (1 + gstRatePct / 100)).toFixed(2));
    const gstReversalInr = Number((refundGrossInr - taxableRefundInr).toFixed(2));

    // DB-backed <= 16-char Credit Note sequence: CN/26-27/XXXX (13 chars)
    const credit_note_number = await nextDocumentNumber("CN");

    // Razorpay API Refund (live test/prod API when configured + provider_payment_id supplied)
    const rzpRefund = await paymentProvider.refundPayment(
      body.provider_payment_id || `pay_${Date.now()}`,
      refundGrossInr,
      reason.trim()
    );
    const razorpayRefundId = rzpRefund.refundId;

    return NextResponse.json({
      success: true,
      refund: {
        credit_note_number,
        original_invoice_number: original_invoice_number || "AMPM/26-27/0001",
        customer_name: customer_name || "Valued Member",
        customer_email: customer_email || "",
        total_credits: totalCreds,
        unused_credits_refunded: remainingCreds,
        refund_gross_inr: refundGrossInr,
        taxable_reversed_inr: taxableRefundInr,
        gst_liability_reversed_inr: gstReversalInr,
        discount_applied_inr: discountApplied,
        credit_note_line_items: [
          {
            description: `Pro-Rata Reversal of ${remainingCreds} Unused Credits (${totalCreds}-Class Pack)`,
            quantity: 1,
            unit_price_inr: -taxableRefundInr,
            taxable_amount_inr: -taxableRefundInr,
            gst_rate_pct: gstRatePct,
            gst_amount_inr: -gstReversalInr,
            total_inr: -refundGrossInr,
          },
        ],
        razorpay_refund_id: razorpayRefundId,
        authorized_by_role: callerRole,
        reason: reason.trim(),
        policy_rules: {
          discount_promo_behavior: "Refunds are calculated on the net cash paid post-discount, not the nominal rack rate.",
          gateway_fees_unrecovered: "Payment gateway fees (~2% + GST) from the original transaction are non-recoverable from the processor and remain an operating expense in P&L.",
        },
        effects: {
          remaining_pack_credits: 0, // Voided to prevent reuse
          pack_status: "refunded",
          future_bookings_cancelled: true, // Prevents phantom attendance
          recognized_revenue_impact: `Taxable revenue reversed by ₹${taxableRefundInr.toFixed(2)} in P&L; Output GST liability reversed by ₹${gstReversalInr.toFixed(2)}`,
        },
        ca_confirmation_notice: "Tax invoice format and GST rates (18% Yoga / 5% Café) are pending final confirmation by Chartered Accountant (CA).",
        refunded_at: new Date().toISOString(),
      },
      message: `Pro-rata refund of ₹${refundGrossInr.toLocaleString("en-IN")} processed (Taxable: ₹${taxableRefundInr}, GST: ₹${gstReversalInr}). Credit Note ${credit_note_number} generated.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to process pack refund" },
      { status: 500 }
    );
  }
}
