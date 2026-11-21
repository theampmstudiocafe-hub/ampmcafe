import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { nextDocumentNumber } from "@/lib/cafe/document-counter";
import {
  createManualInvoiceInDb,
  fetchPersistedInvoicesFromDb,
} from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

const INVOICE_ALLOWED_ROLES = ["owner", "admin", "manager", "front_desk"] as const;

export interface InvoiceSnapshotItem {
  description: string;
  quantity: number;
  unit_price_inr: number;
  taxable_amount_inr: number;
  gst_rate_pct: number;
  gst_amount_inr: number;
  total_inr: number;
}

export async function GET(request: Request) {
  const auth = await requireRole(INVOICE_ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const type = searchParams.get("type");

    let filtered = await fetchPersistedInvoicesFromDb();
    if (type && type !== "all") {
      filtered = filtered.filter((i) => i.type === type);
    }
    if (search) {
      filtered = filtered.filter(
        (i) =>
          String(i.invoice_number || "").toLowerCase().includes(search) ||
          String(i.customer_name || "").toLowerCase().includes(search) ||
          String(i.customer_email || "").toLowerCase().includes(search)
      );
    }

    return NextResponse.json(
      {
        success: true,
        invoices: filtered,
        ca_confirmation_notice:
          "Tax invoice format and GST rates (18% Yoga / 5% Café) are pending final confirmation by Chartered Accountant (CA).",
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch invoices" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireRole(INVOICE_ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { customer_id, customer_name, customer_email, customer_phone, items } = body || {};

    if (!customer_name || !items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { success: false, error: "Customer details and line items are required" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // DB-backed <= 16-char gapless numbering (AM/26-27/XXXX)
    const invoice_number = await nextDocumentNumber("AM");

    let totalTaxable = 0;
    let totalGst = 0;

    const snapshotItems: InvoiceSnapshotItem[] = items.map((it: any) => {
      const qty = Number(it.quantity) || 1;
      const rate = Number(it.unit_price_inr) || 0;
      const taxable = qty * rate;
      const gstRate = Number(it.gst_rate_pct) || 18.0;
      const gstAmt = Number(((taxable * gstRate) / 100).toFixed(2));
      const total = Number((taxable + gstAmt).toFixed(2));

      totalTaxable += taxable;
      totalGst += gstAmt;

      return {
        description: it.description || "Service / Goods",
        quantity: qty,
        unit_price_inr: rate,
        taxable_amount_inr: taxable,
        gst_rate_pct: gstRate,
        gst_amount_inr: gstAmt,
        total_inr: total,
      };
    });

    const totalAmount = Number((totalTaxable + totalGst).toFixed(2));
    const persisted = await createManualInvoiceInDb({
      invoiceNumber: invoice_number,
      customerId: customer_id || null,
      customerName: String(customer_name).trim(),
      customerEmail: customer_email ? String(customer_email).trim() : "",
      customerPhone: customer_phone ? String(customer_phone).trim() : "",
      totalTaxable: Number(totalTaxable.toFixed(2)),
      totalGst: Number(totalGst.toFixed(2)),
      totalAmount,
      items: snapshotItems,
      actorId: auth.user.id,
      actorRole: auth.user.role,
    });

    if (!persisted.ok) {
      return NextResponse.json(
        { success: false, error: persisted.error },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        invoice: {
          id: persisted.invoice.id,
          invoice_number: persisted.invoice.invoice_number,
          fy: "26-27",
          customer_id: customer_id || "",
          customer_name: String(customer_name).trim(),
          customer_email: customer_email || "",
          customer_phone: customer_phone || "",
          type: "tax_invoice",
          status: "paid",
          issued_at: persisted.invoice.created_at,
          taxable_amount_inr: Number(totalTaxable.toFixed(2)),
          gst_amount_inr: Number(totalGst.toFixed(2)),
          total_amount_inr: totalAmount,
          items: snapshotItems,
          ca_confirmation_notice:
            "Tax invoice format and GST rates (18% Yoga / 5% Café) are pending final confirmation by Chartered Accountant (CA).",
          locked_counter_verified: true,
        },
        message: `Tax Invoice ${invoice_number} persisted to Postgres with DB-locked counter.`,
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to create invoice" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
