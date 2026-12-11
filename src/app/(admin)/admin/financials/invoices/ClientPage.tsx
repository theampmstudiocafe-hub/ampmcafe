"use client";

import React, { useState, useEffect } from "react";
import {
  FileText,
  Search,
  Filter,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Lock,
  Printer,
  ChevronRight,
  X,
  IndianRupee,
  CheckCircle2,
  Calendar,
  Building,
  Tag,
} from "lucide-react";

interface InvoiceSnapshotItem {
  description: string;
  quantity: number;
  unit_price_inr: number;
  taxable_amount_inr: number;
  gst_rate_pct: number;
  gst_amount_inr: number;
  total_inr: number;
}

interface InvoiceRecord {
  id: string;
  invoice_number: string;
  fy: string;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone?: string;
  type: "tax_invoice" | "credit_note";
  related_invoice_number?: string;
  status: "paid" | "refunded" | "cancelled";
  issued_at: string;
  taxable_amount_inr: number;
  gst_amount_inr: number;
  total_amount_inr: number;
  items: InvoiceSnapshotItem[];
  ca_confirmation_notice: string;
  locked_counter_verified: boolean;
}

export default function AdminInvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);

  // Role Simulator for refund authorization
  const [callerRole, setCallerRole] = useState<"owner" | "manager" | "front_desk">("owner");

  // Refund Modal State
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [refundTargetCustomer, setRefundTargetCustomer] = useState("");
  const [refundPackType, setRefundPackType] = useState("10-Class Practice Pack");
  const [refundTotalCredits, setRefundTotalCredits] = useState("10");
  const [refundRemainingCredits, setRefundRemainingCredits] = useState("4");
  const [refundPricePaid, setRefundPricePaid] = useState("5500");
  const [refundReason, setRefundReason] = useState("");
  const [refundError, setRefundError] = useState<string | null>(null);
  const [refundSuccessMsg, setRefundSuccessMsg] = useState<string | null>(null);

  // New Invoice Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newCustName, setNewCustName] = useState("");
  const [newCustEmail, setNewCustEmail] = useState("");
  const [newItemDesc, setNewItemDesc] = useState("Single Drop-In Pass");
  const [newItemRate, setNewItemRate] = useState("593.22"); // Taxable for ₹700 gross
  const [newItemGst, setNewItemGst] = useState("18.0");

  const fetchInvoices = () => {
    setLoading(true);
    fetch(`/api/admin/invoices?type=${typeFilter}&search=${encodeURIComponent(search)}`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setInvoices(res.invoices);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchInvoices();
  }, [typeFilter, search]);

  const handleProcessRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    setRefundError(null);
    setRefundSuccessMsg(null);

    if (callerRole === "front_desk") {
      setRefundError("Permission Denied: Front desk role cannot authorize monetary pack refunds (Amendment 6)");
      return;
    }

    if (!refundReason || refundReason.trim().length < 5) {
      setRefundError("Mandatory reason of at least 5 characters is required for audit logs (Amendment 6)");
      return;
    }

    try {
      const res = await fetch("/api/admin/financials/refund", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          customer_name: refundTargetCustomer,
          customer_email: "priya.sharma@example.com",
          total_credits: Number(refundTotalCredits),
          remaining_credits: Number(refundRemainingCredits),
          pack_price_paid_inr: Number(refundPricePaid),
          reason: refundReason,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setRefundSuccessMsg(`Pro-rata refund approved! Credit Note ${data.refund.credit_note_number} generated. Remaining credits voided and bookings cancelled.`);
        setTimeout(() => {
          setShowRefundModal(false);
          fetchInvoices();
        }, 2000);
      } else {
        setRefundError(data.error);
      }
    } catch (err: any) {
      setRefundError(err.message || "Failed to process refund");
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: newCustName,
          customer_email: newCustEmail,
          items: [
            {
              description: newItemDesc,
              quantity: 1,
              unit_price_inr: Number(newItemRate),
              gst_rate_pct: Number(newItemGst),
            },
          ],
        }),
      });

      const data = await res.json();
      if (data.success) {
        setShowCreateModal(false);
        fetchInvoices();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Live Pro-Rata Calculation in Modal
  const calculatedRefund = (
    (Number(refundPricePaid) || 0) *
    ((Number(refundRemainingCredits) || 0) / (Number(refundTotalCredits) || 1))
  ).toFixed(2);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border-subtle">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-brand-pill bg-primary-soft text-primary text-[11px] font-semibold uppercase tracking-wider border border-primary/20 mb-2">
            <FileText className="w-3.5 h-3.5 text-primary" />
            Statutory Invoicing & Tax Ledger
          </div>
          <h1 className="text-3xl font-heading text-text">
            Invoices, Credit Notes & Refunds
          </h1>
          <p className="text-xs text-muted font-light mt-1">
            Gapless FY locked counter sequence (AMPM/26-27/XXXX), immutable tax snapshots, and pro-rata monetary pack refunds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Role Simulator for Refund Permissions */}
          <div className="flex items-center gap-1.5 bg-surface-muted/60 p-1.5 rounded-brand-md border border-border-subtle text-xs">
            <span className="text-[10px] font-medium text-muted pl-1 uppercase font-mono">
              Staff Role:
            </span>
            <button
              onClick={() => setCallerRole("owner")}
              className={`px-2 py-1 rounded-brand-sm text-xs font-medium transition-all ${
                callerRole === "owner" ? "bg-surface-dark text-primary-foreground" : "text-muted hover:text-text"
              }`}
            >
              Owner
            </button>
            <button
              onClick={() => setCallerRole("manager")}
              className={`px-2 py-1 rounded-brand-sm text-xs font-medium transition-all ${
                callerRole === "manager" ? "bg-surface-dark text-primary-foreground" : "text-muted hover:text-text"
              }`}
            >
              Manager
            </button>
            <button
              onClick={() => setCallerRole("front_desk")}
              className={`px-2 py-1 rounded-brand-sm text-xs font-medium transition-all ${
                callerRole === "front_desk" ? "bg-accent text-primary-foreground" : "text-muted hover:text-text"
              }`}
            >
              Front Desk
            </button>
          </div>

          <button
            onClick={() => {
              setShowRefundModal(true);
              setRefundError(null);
              setRefundSuccessMsg(null);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-brand-md bg-accent hover:bg-accent-hover text-primary-foreground text-xs font-medium transition-colors shadow-brand-sm"
          >
            <RotateCcw className="w-4 h-4" />
            Issue Pack Refund
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-brand-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary-hover transition-colors shadow-brand-sm"
          >
            <Plus className="w-4 h-4" />
            Generate Invoice
          </button>
        </div>
      </div>

      {/* Mandatory Statutory CA Notice Banner (Amendment 3 & Approved Plan) */}
      <div className="p-4 rounded-brand-md bg-accent-soft border border-accent/30 text-text text-xs flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-accent flex-shrink-0" />
          <div>
            <span className="font-semibold uppercase tracking-wider font-mono text-[11px] block text-text">
              Statutory Disclaimer (Pending CA Confirmation):
            </span>
            <span>
              Tax invoice sequential format (<span className="font-mono">AMPM/26-27/XXXX</span>), Credit Note series (<span className="font-mono">CN/26-27/XXXX</span>), and GST rates (18% Yoga Shala / 5% Nourish Café) are marked as pending final Chartered Accountant (CA) filing signoff.
            </span>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-brand-xs bg-accent/20 text-text font-mono text-[10px] uppercase font-semibold flex-shrink-0">
          Statutory Notice
        </span>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search invoice number or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-surface border border-border-subtle rounded-brand-md text-xs text-text placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="flex items-center gap-2">
          {["all", "tax_invoice", "credit_note"].map((tab) => (
            <button
              key={tab}
              onClick={() => setTypeFilter(tab)}
              className={`px-3 py-1.5 rounded-brand-sm text-xs capitalize font-medium transition-colors ${
                typeFilter === tab
                  ? "bg-surface-dark text-primary-foreground"
                  : "bg-surface-muted/60 text-muted hover:bg-surface-muted"
              }`}
            >
              {tab.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {/* Invoices & Credit Notes Table */}
      <div className="bg-surface rounded-brand-lg border border-border-subtle overflow-hidden shadow-brand-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-background border-b border-border-subtle text-muted font-mono uppercase text-[10px]">
              <tr>
                <th className="px-5 py-3.5">Document #</th>
                <th className="px-5 py-3.5">Date</th>
                <th className="px-5 py-3.5">Customer</th>
                <th className="px-5 py-3.5">Document Type</th>
                <th className="px-5 py-3.5">Taxable (₹)</th>
                <th className="px-5 py-3.5">GST (₹)</th>
                <th className="px-5 py-3.5">Total Amount</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-background/70 transition-colors">
                  <td className="px-5 py-4 font-mono font-medium text-text">
                    {inv.invoice_number}
                  </td>
                  <td className="px-5 py-4 font-mono text-muted text-[11px]">
                    {new Date(inv.issued_at).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-5 py-4">
                    <div className="font-medium text-text">{inv.customer_name}</div>
                    <div className="text-[11px] text-muted">{inv.customer_email}</div>
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-brand-xs text-[10px] font-medium border ${
                        inv.type === "credit_note"
                          ? "bg-accent-soft text-accent border-accent/30 font-mono"
                          : "bg-primary-soft text-primary border-primary/20 font-mono"
                      }`}
                    >
                      {inv.type === "credit_note" ? "Credit Note (<=16 chars)" : "Tax Invoice"}
                    </span>
                  </td>
                  <td className="px-5 py-4 font-mono font-medium text-text">
                    ₹{inv.taxable_amount_inr.toLocaleString("en-IN")}
                  </td>
                  <td className="px-5 py-4 font-mono text-muted text-[11px]">
                    ₹{inv.gst_amount_inr.toLocaleString("en-IN")}
                  </td>
                  <td className="px-5 py-4 font-semibold text-text font-mono">
                    ₹{inv.total_amount_inr.toLocaleString("en-IN")}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-brand-xs text-[10px] font-medium uppercase tracking-wide border ${
                        inv.status === "paid"
                          ? "bg-success-soft text-success border-success/30"
                          : "bg-error-soft text-error border-error/30"
                      }`}
                    >
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      onClick={() => setSelectedInvoice(inv)}
                      className="px-3 py-1 rounded-brand-sm border border-border-subtle text-muted hover:text-text hover:bg-surface-muted/60 text-[11px] font-medium transition-colors"
                    >
                      View Snapshot
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* INVOICE SNAPSHOT DRAWER */}
      {selectedInvoice && (
        <div className="fixed inset-0 bg-surface-dark/40 backdrop-blur-sm z-50 flex justify-end">
          <div className="w-full max-w-lg bg-surface h-full shadow-brand-lg p-6 overflow-y-auto space-y-6 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-start justify-between pb-4 border-b border-border-subtle">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-muted">
                    Statutory Document Snapshot
                  </span>
                  <h2 className="text-xl font-heading font-medium text-text">
                    {selectedInvoice.invoice_number}
                  </h2>
                  <p className="text-xs text-muted capitalize">{selectedInvoice.type.replace("_", " ")}</p>
                </div>
                <button
                  onClick={() => setSelectedInvoice(null)}
                  className="p-1 rounded-brand-sm text-muted hover:text-text hover:bg-surface-muted/60"
                >
                  ✕
                </button>
              </div>

              {/* AM:PM Studio Letterhead */}
              <div className="p-4 rounded-brand-md bg-background border border-border-subtle text-xs space-y-1">
                <div className="font-heading font-semibold text-text">THE AM:PM STUDIO</div>
                <div className="text-muted">Lane 6, South Main Road, Koregaon Park, Pune 411001</div>
                <div className="text-muted font-mono text-[11px]">GSTIN: 27AABCS1429B1Z2</div>
              </div>

              {/* Customer Details */}
              <div className="p-4 rounded-brand-md bg-background border border-border-subtle text-xs space-y-1">
                <span className="text-[10px] text-muted uppercase font-mono block">Billed To</span>
                <div className="font-medium text-text">{selectedInvoice.customer_name}</div>
                <div className="text-muted">{selectedInvoice.customer_email}</div>
                {selectedInvoice.customer_phone && (
                  <div className="text-muted font-mono text-[11px]">{selectedInvoice.customer_phone}</div>
                )}
              </div>

              {/* Line Items Snapshot */}
              <div className="space-y-2">
                <span className="text-[11px] font-semibold text-muted uppercase tracking-wider">
                  Immutable Item Snapshot & GST Rate
                </span>
                <div className="border border-border-subtle rounded-brand-md overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-background border-b border-border-subtle text-muted font-mono text-[10px] uppercase">
                      <tr>
                        <th className="p-2.5">Item</th>
                        <th className="p-2.5">Rate (₹)</th>
                        <th className="p-2.5">GST %</th>
                        <th className="p-2.5 text-right">Total (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {selectedInvoice.items.map((it, idx) => (
                        <tr key={idx}>
                          <td className="p-2.5 font-medium text-text">{it.description}</td>
                          <td className="p-2.5 font-mono text-muted">₹{it.unit_price_inr.toFixed(2)}</td>
                          <td className="p-2.5 font-mono text-muted">{it.gst_rate_pct}%</td>
                          <td className="p-2.5 font-mono font-semibold text-right text-text">
                            ₹{it.total_inr.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Totals Breakdown */}
              <div className="p-4 rounded-brand-md bg-surface-muted/50 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted">Net Taxable Amount:</span>
                  <span className="font-mono font-medium text-text">
                    ₹{selectedInvoice.taxable_amount_inr.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Output GST:</span>
                  <span className="font-mono font-medium text-text">
                    ₹{selectedInvoice.gst_amount_inr.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-border-subtle font-semibold text-sm">
                  <span>Grand Total:</span>
                  <span className="font-mono text-text">
                    ₹{selectedInvoice.total_amount_inr.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* CA Notice */}
              <div className="p-3 rounded-brand-sm bg-accent-soft border border-accent/30 text-[11px] text-text">
                {selectedInvoice.ca_confirmation_notice}
              </div>
            </div>

            <button
              onClick={() => setSelectedInvoice(null)}
              className="w-full py-2.5 rounded-brand-md bg-surface-dark text-primary-foreground text-xs font-medium hover:bg-primary transition-colors"
            >
              Close Snapshot
            </button>
          </div>
        </div>
      )}

      {/* PRO-RATA PACK REFUND MODAL */}
      {showRefundModal && (
        <div className="fixed inset-0 bg-surface-dark/45 backdrop-blur-[2px] z-modal flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-surface rounded-brand-xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-6 shadow-brand-lg space-y-4 studio-pop-in">
            <div className="flex items-start justify-between pb-3 border-b border-border-subtle">
              <div>
                <span className="text-[10px] font-mono uppercase text-accent font-semibold">
                  Amendment 7 Compliance
                </span>
                <h3 className="text-lg font-heading font-medium text-text">
                  Issue Pro-Rata Monetary Pack Refund
                </h3>
                <p className="text-xs text-muted">
                  Refund unused credits, generate Credit Note, and void remaining bookings.
                </p>
              </div>
              <button
                onClick={() => setShowRefundModal(false)}
                className="p-1 rounded-brand-sm text-muted hover:text-text hover:bg-surface-muted/60"
              >
                ✕
              </button>
            </div>

            {/* Role Guard Warning if Front Desk */}
            {callerRole === "front_desk" && (
              <div className="p-3 rounded-brand-md bg-error-soft border border-error/30 text-error text-xs flex items-center gap-2">
                <Lock className="w-4 h-4 text-error flex-shrink-0" />
                <span>
                  <strong>Access Restricted:</strong> Front desk credentials cannot authorize monetary refunds. Switch to Owner or Manager role above to test authorization.
                </span>
              </div>
            )}

            {refundError && (
              <div className="p-3 rounded-brand-md bg-error-soft border border-error/30 text-error text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-error flex-shrink-0" />
                <span>{refundError}</span>
              </div>
            )}

            {refundSuccessMsg ? (
              <div className="p-4 rounded-brand-md bg-success-soft border border-success/30 text-success text-xs flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0" />
                <span>{refundSuccessMsg}</span>
              </div>
            ) : (
              <form onSubmit={handleProcessRefund} className="space-y-3.5 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-muted mb-1 font-medium">Customer</label>
                    <input
                      type="text"
                      disabled
                      value={refundTargetCustomer}
                      className="w-full px-3 py-2 bg-surface-muted/60 border border-border-subtle rounded-brand-sm text-xs text-text"
                    />
                  </div>
                  <div>
                    <label className="block text-muted mb-1 font-medium">Pack Type</label>
                    <input
                      type="text"
                      disabled
                      value={refundPackType}
                      className="w-full px-3 py-2 bg-surface-muted/60 border border-border-subtle rounded-brand-sm text-xs text-text"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-muted mb-1 font-medium">Total Credits</label>
                    <input
                      type="number"
                      required
                      value={refundTotalCredits}
                      onChange={(e) => setRefundTotalCredits(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-background border border-border-subtle rounded-brand-sm text-xs font-mono text-text"
                    />
                  </div>
                  <div>
                    <label className="block text-muted mb-1 font-medium">Unused Remaining</label>
                    <input
                      type="number"
                      required
                      value={refundRemainingCredits}
                      onChange={(e) => setRefundRemainingCredits(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-background border border-border-subtle rounded-brand-sm text-xs font-mono text-text"
                    />
                  </div>
                  <div>
                    <label className="block text-muted mb-1 font-medium">Price Paid (₹)</label>
                    <input
                      type="number"
                      required
                      value={refundPricePaid}
                      onChange={(e) => setRefundPricePaid(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-background border border-border-subtle rounded-brand-sm text-xs font-mono text-text"
                    />
                  </div>
                </div>

                {/* Pro-Rata Live Calculation Display (Fix 1) */}
                <div className="p-3.5 rounded-brand-md bg-accent-soft/80 border border-accent/30 space-y-2">
                  <div className="flex justify-between items-center text-text font-medium">
                    <span>Pro-Rata Refund Amount (Total Paid):</span>
                    <span className="text-base font-heading font-semibold">₹{calculatedRefund}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 p-2 bg-surface/80 rounded-brand-sm border border-accent/20 font-mono text-[11px]">
                    <div>
                      <span className="text-muted block text-[10px]">Taxable Reversal:</span>
                      <span className="font-semibold text-text">
                        ₹{(Number(calculatedRefund) / 1.18).toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted block text-[10px]">GST (18%) Reversal:</span>
                      <span className="font-semibold text-accent">
                        ₹{(Number(calculatedRefund) - Number(calculatedRefund) / 1.18).toFixed(2)}
                      </span>
                    </div>
                  </div>
                  <div className="text-[10px] text-muted space-y-1 pt-1 border-t border-accent/20">
                    <div>
                      <strong className="text-text">Discount / Promo Policy:</strong> Pro-rata refund applies to the actual net cash collected post-discount, not the full nominal pack price.
                    </div>
                    <div>
                      <strong className="text-text">Gateway Fees Policy:</strong> Payment gateway acquisition fees (~2% + GST) are retained by the processor and are non-recoverable.
                    </div>
                    <div className="text-muted">
                      • Remaining {refundRemainingCredits} credits will be voided in member ledger.
                      <br />• Any future booked slots using this pack are automatically cancelled.
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-muted mb-1 font-medium">
                    Mandatory Refund Reason (Min 5 Characters)
                  </label>
                  <textarea
                    rows={2}
                    required
                    placeholder="e.g. Relocating outside Pune; physician certified medical restriction..."
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border-subtle rounded-brand-sm text-xs text-text"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-border-subtle">
                  <button
                    type="button"
                    onClick={() => setShowRefundModal(false)}
                    className="px-4 py-2 rounded-brand-md text-xs text-muted hover:bg-surface-muted/60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={callerRole === "front_desk"}
                    className={`px-4 py-2 rounded-brand-md text-xs font-medium transition-colors shadow-brand-sm ${
                      callerRole === "front_desk"
                        ? "bg-surface-muted text-muted cursor-not-allowed"
                        : "bg-accent text-primary-foreground hover:bg-accent-hover"
                    }`}
                  >
                    Authorize & Disburse Refund
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* CREATE INVOICE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-surface-dark/45 backdrop-blur-[2px] z-modal flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-surface rounded-brand-xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6 shadow-brand-lg space-y-4 studio-pop-in">
            <div className="flex items-start justify-between pb-3 border-b border-border-subtle">
              <div>
                <h3 className="text-lg font-heading font-medium text-text">
                  Generate Tax Invoice
                </h3>
                <p className="text-xs text-muted">Auto-allocated next locked counter sequential number</p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-brand-sm text-muted hover:text-text hover:bg-surface-muted/60"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-muted mb-1 font-medium">Customer Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Vikram Malhotra"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border-subtle rounded-brand-sm text-xs text-text"
                />
              </div>

              <div>
                <label className="block text-muted mb-1 font-medium">Customer Email</label>
                <input
                  type="email"
                  required
                  placeholder="vikram@example.com"
                  value={newCustEmail}
                  onChange={(e) => setNewCustEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border-subtle rounded-brand-sm text-xs text-text"
                />
              </div>

              <div>
                <label className="block text-muted mb-1 font-medium">Item Description</label>
                <input
                  type="text"
                  required
                  value={newItemDesc}
                  onChange={(e) => setNewItemDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border-subtle rounded-brand-sm text-xs text-text"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted mb-1 font-medium">Taxable Unit Price (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newItemRate}
                    onChange={(e) => setNewItemRate(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border-subtle rounded-brand-sm text-xs font-mono text-text"
                  />
                </div>
                <div>
                  <label className="block text-muted mb-1 font-medium">GST Rate %</label>
                  <select
                    value={newItemGst}
                    onChange={(e) => setNewItemGst(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border-subtle rounded-brand-sm text-xs font-mono text-text"
                  >
                    <option value="18.0">18% (Yoga Studio Shala)</option>
                    <option value="5.0">5% (Nourish Café)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-brand-md text-xs text-muted hover:bg-surface-muted/60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-brand-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary-hover transition-colors shadow-brand-sm"
                >
                  Commit Gapless Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
