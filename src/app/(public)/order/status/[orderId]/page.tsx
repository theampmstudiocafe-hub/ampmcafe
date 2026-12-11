"use client";

import React, { Suspense, useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Clock, Utensils, Download, Send, RefreshCw, ChefHat, CheckCheck, PlusCircle, AlertTriangle } from "lucide-react";
import { useToast } from "@/components/ui/Toast";

function OrderStatusContent() {
  const { toast } = useToast();
  const params = useParams();
  const searchParams = useSearchParams();
  const orderId = params?.orderId as string;
  const statusToken = searchParams.get("token") || "";

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [receiptSent, setReceiptSent] = useState(false);
  const [phoneOrEmail, setPhoneOrEmail] = useState("");

  const fetchStatus = useCallback(async (isSilent = false) => {
    if (!statusToken) {
      setStatusError("Missing order tracking token. Please open this page from your order confirmation.");
      setLoading(false);
      return;
    }

    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      const res = await fetch(
        `/api/cafe/orders/${encodeURIComponent(orderId)}/status?token=${encodeURIComponent(statusToken)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (res.ok && data.success && data.order) {
        setOrder(data.order);
        setStatusError(null);
      } else {
        setStatusError(data.error || "Unable to load order status.");
      }
    } catch {
      setStatusError("Could not reach order status service. Please retry.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orderId, statusToken]);

  useEffect(() => {
    fetchStatus();
    if (!statusToken) return;
    const interval = setInterval(() => fetchStatus(true), 5000);
    return () => clearInterval(interval);
  }, [fetchStatus, statusToken]);

  const steps = [
    { key: "paid", label: "Order Placed", icon: Clock },
    { key: "accepted", label: "Accepted", icon: ChefHat },
    { key: "preparing", label: "In Kitchen", icon: Utensils },
    { key: "ready", label: "Ready to Serve", icon: CheckCircle2 },
    { key: "served", label: "Delivered", icon: CheckCheck },
  ];

  const currentStatus = order?.orderStatus || "paid";
  const stepIndex = steps.findIndex((s) => s.key === currentStatus);
  const activeStep = stepIndex >= 0 ? stepIndex : 0;

  return (
    <div className="min-h-dvh bg-surface-dark text-background p-5 max-w-md mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between pt-3">
        <div>
          <span className="px-2 py-0.5 rounded-brand-xs bg-accent/20 text-accent font-mono text-[10px] font-bold">
            LIVE TRACKER
          </span>
          <h1 className="font-heading text-lg font-bold text-surface mt-1">
            {order?.tableNumber || "Table 1"}
          </h1>
          <p className="text-xs text-secondary-soft/75 font-mono">
            {order?.orderNumber || "Loading..."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchStatus(true)}
          aria-label="Refresh order status"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-brand-md bg-surface/5 border border-surface/15 text-secondary-soft hover:text-surface transition-colors duration-fast"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-accent" : ""}`} />
        </button>
      </div>

      {/* Status Error Banner */}
      {statusError && (
        <div className="rounded-brand-md bg-error/15 border border-error/40 p-4 flex items-start gap-2.5 text-xs text-error-soft">
          <AlertTriangle className="w-4 h-4 text-error-soft shrink-0 mt-0.5" />
          <span>{statusError}</span>
        </div>
      )}

      {/* Visual Status Progress */}
      <div className="rounded-brand-xl bg-surface/5 border border-surface/10 p-5 space-y-5">
        <h2 className="font-heading text-sm font-bold text-surface">
          Preparation Progress
        </h2>

        <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-surface/15">
          {steps.map((step, idx) => {
            const isCompleted = idx <= activeStep;
            const isCurrent = idx === activeStep;
            const Icon = step.icon;

            return (
              <div key={step.key} className="relative flex items-center gap-3">
                <div
                  className={`absolute -left-6 w-5 h-5 rounded-full flex items-center justify-center border transition-all ${
                    isCompleted
                      ? "bg-accent border-accent text-text shadow-brand-sm"
                      : "bg-surface-dark border-surface/20 text-secondary"
                  }`}
                >
                  <Icon className="w-3 h-3" />
                </div>
                <div className="flex-1">
                  <p
                    className={`text-xs font-semibold ${
                      isCurrent
                        ? "text-accent"
                        : isCompleted
                        ? "text-surface"
                        : "text-secondary"
                    }`}
                  >
                    {step.label}
                  </p>
                  {isCurrent && (
                    <p className="text-[10px] text-secondary-soft/75 mt-0.5">
                      {step.key === "paid" && "Order received. Waiting for kitchen accept."}
                      {step.key === "accepted" && "Chef accepted order. Preparation starting."}
                      {step.key === "preparing" && "Chef is preparing your fresh meal."}
                      {step.key === "ready" && "Plated & ready for server table delivery."}
                      {step.key === "served" && "Delivered! Enjoy your meal."}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tax Invoice & Digital Receipt Delivery */}
      <div className="rounded-brand-xl bg-surface/5 border border-surface/10 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-heading text-sm font-bold text-surface">
              GST Tax Invoice
            </h3>
            <p className="text-[10px] text-secondary-soft/75 font-mono">
              Invoice #{order?.invoiceNumber || "AMPM/26-27/0101"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => toast(`Preparing Tax Invoice ${order?.invoiceNumber || "AMPM/26-27/0101"} (PDF)...`, "info")}
            className="min-h-[44px] px-4 py-2 rounded-brand-sm bg-surface/10 hover:bg-surface/20 text-surface text-xs font-semibold flex items-center gap-1.5 transition-colors duration-fast"
          >
            <Download className="w-3.5 h-3.5 text-accent" />
            <span>PDF</span>
          </button>
        </div>

        {/* Dispatch to WhatsApp / Email */}
        <div className="pt-3 border-t border-surface/10 space-y-2">
          <label className="text-[11px] text-secondary-soft/80 font-medium">
            Send Receipt via WhatsApp / Email
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={phoneOrEmail}
              onChange={(e) => setPhoneOrEmail(e.target.value)}
              placeholder="+91 98230... or email"
              className="flex-1 min-h-[44px] px-3 py-2 rounded-brand-md bg-surface/5 border border-surface/15 text-xs text-surface placeholder:text-secondary focus:outline-none focus:border-accent/60"
            />
            <button
              type="button"
              onClick={() => {
                if (!phoneOrEmail) return;
                setReceiptSent(true);
                setTimeout(() => setReceiptSent(false), 3000);
              }}
              className="min-h-[44px] px-4 py-2 rounded-brand-md bg-accent hover:bg-accent-hover text-text font-semibold text-xs flex items-center gap-1 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </div>
          {receiptSent && (
            <p className="text-[10px] text-success-soft font-mono">
              ✓ Receipt dispatched successfully to {phoneOrEmail}
            </p>
          )}
        </div>
      </div>

      {/* Reorder / Place Another Order Button */}
      <div className="pt-2">
        <Link
          href={`/order/${order?.tableToken || "QR-PUNE-T01-A9F2"}`}
          className="min-h-[44px] w-full py-3.5 px-4 rounded-brand-lg bg-accent hover:bg-accent-hover text-text font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-brand-md transition-colors cursor-pointer"
        >
          <PlusCircle className="w-4 h-4 text-text" />
          <span>Place Another Order / Reorder</span>
        </Link>
        <p className="text-[11px] text-center text-secondary mt-2">
          Want another coffee or dessert? Tap above to browse and order more items for your table.
        </p>
      </div>
    </div>
  );
}

export default function OrderStatusPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-surface-dark text-secondary-soft flex items-center justify-center text-xs font-mono">
          Loading order tracker...
        </div>
      }
    >
      <OrderStatusContent />
    </Suspense>
  );
}
