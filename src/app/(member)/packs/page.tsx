"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import {
  CheckCircle,
  CreditCard,
  Sparkles,
  ShieldCheck,
  Loader2,
  ArrowRight,
  Clock,
  Layers,
  AlertCircle,
} from "lucide-react";

interface PackType {
  id: string;
  name: string;
  description: string;
  price_inr: number;
  credits: number;
  validity_days: number;
}

export default function PacksPage() {
  const router = useRouter();
  const [packs, setPacks] = useState<PackType[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadPacks() {
      try {
        const res = await fetch("/api/packs");
        const data = await res.json();
        if (data.packs) {
          setPacks(data.packs);
        }
      } catch (err) {
        console.error("Failed to load packs", err);
      } finally {
        setLoading(false);
      }
    }
    loadPacks();
  }, []);

  const handlePurchase = async (pack: PackType) => {
    setPurchasingId(pack.id);
    setError(null);
    setSuccessMsg(null);

    try {
      // 1. Create server-side Razorpay order
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemType: "pack_purchase",
          itemId: pack.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          router.push("/login?redirect=/packs");
          return;
        }
        throw new Error(data.error || "Failed to create payment order");
      }

      // Check if Razorpay script is available or in simulation mode
      const isSimulated = data.order.orderId.startsWith("order_sim_");

      if (isSimulated) {
        // In local sandbox / mock mode, simulate immediate signed webhook confirmation
        console.log("[Simulation] Triggering simulated Razorpay capture webhook...");
        const simRes = await fetch("/api/webhooks/razorpay", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-razorpay-signature": "simulated_signature",
          },
          body: JSON.stringify({
            event: "order.paid",
            payload: {
              payment: {
                entity: {
                  id: `pay_sim_${Date.now()}`,
                  order_id: data.order.orderId,
                  amount: data.order.amount,
                  status: "captured",
                },
              },
            },
          }),
        });

        if (simRes.ok) {
          setSuccessMsg(`Successfully purchased ${pack.name}! ${pack.credits} credits added to your ledger.`);
          setTimeout(() => {
            router.push("/dashboard");
          }, 1800);
          return;
        }
      }

      // Live Razorpay Checkout
      if (typeof window !== "undefined" && (window as any).Razorpay) {
        const rzp = new (window as any).Razorpay({
          key: data.order.keyId,
          amount: data.order.amount,
          currency: data.order.currency,
          name: "THE AM:PM STUDIO",
          description: `Purchase ${pack.name}`,
          order_id: data.order.orderId,
          prefill: {
            email: data.user.email,
          },
          theme: {
            color: "#625B36",
          },
          handler: function () {
            setSuccessMsg("Payment successful! Your credits are being credited.");
            setTimeout(() => {
              router.push("/dashboard");
            }, 1500);
          },
        });
        rzp.open();
      } else {
        // If razorpay script not yet injected
        setSuccessMsg(`Order ${data.order.orderId} generated. Waiting for payment webhook confirmation.`);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to initiate payment");
    } finally {
      setPurchasingId(null);
    }
  };

  return (
    <div className="min-h-dvh bg-background py-12 px-4 sm:px-6 lg:px-8">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <div className="max-w-5xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-overline text-primary bg-primary-soft px-3.5 py-1 rounded-brand-pill inline-block">
            Flexible Class Packs
          </span>
          <h1 className="text-fluid-h1 font-heading font-bold text-text mt-3 mb-2">
            Invest In Your Daily Practice
          </h1>
          <p className="text-sm text-muted">
            No rigid memberships. Purchase packs with an immutable credit ledger, generous validity, and full cancellation flexibility.
          </p>
        </div>

        {error && (
          <div className="mb-8 p-3.5 bg-error-soft border border-error/30 rounded-brand-lg flex items-center gap-2 text-sm text-error max-w-md mx-auto">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-8 p-3.5 bg-success-soft border border-success/30 rounded-brand-lg flex items-center gap-2 text-sm text-success max-w-md mx-auto">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-muted">
            <Loader2 className="w-8 h-8 animate-spin mb-3 text-primary" />
            <p className="text-sm">Loading studio packs...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {packs.map((pack) => {
              const perClassCost = Math.round(pack.price_inr / pack.credits);
              const isPopular = pack.credits === 10;

              return (
                <div
                  key={pack.id}
                  className={`bg-surface rounded-brand-xl border p-6 flex flex-col justify-between transition-all relative ${
                    isPopular
                      ? "border-primary shadow-brand-md ring-1 ring-primary"
                      : "border-border-subtle shadow-brand-sm hover:border-border"
                  }`}
                >
                  {isPopular && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-[10px] font-bold uppercase tracking-wider px-3 py-0.5 rounded-brand-pill shadow-brand-xs flex items-center gap-1 whitespace-nowrap">
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>Most Popular</span>
                    </div>
                  )}

                  <div>
                    <h3 className="text-lg font-heading font-bold text-text mb-1">{pack.name}</h3>
                    <p className="text-xs text-muted mb-4 min-h-[32px]">{pack.description}</p>

                    <div className="mb-4">
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-text">₹{pack.price_inr.toLocaleString("en-IN")}</span>
                        <span className="text-xs text-muted">total</span>
                      </div>
                      <div className="text-xs font-semibold text-primary mt-0.5">
                        ₹{perClassCost} / class
                      </div>
                    </div>

                    <div className="space-y-2 pt-4 border-t border-border-subtle text-xs text-muted mb-6">
                      <div className="flex items-center gap-2">
                        <Layers className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span><strong className="text-text">{pack.credits} Credits</strong> for any regular class</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-secondary shrink-0" />
                        <span>Valid for <strong className="text-text">{pack.validity_days} days</strong></span>
                      </div>
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" />
                        <span>Full credit return on 12h cancel</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePurchase(pack)}
                    disabled={purchasingId !== null}
                    className={`min-h-[44px] w-full py-2.5 rounded-brand-md font-semibold text-xs flex items-center justify-center gap-2 shadow-brand-xs transition-colors disabled:opacity-60 ${
                      isPopular
                        ? "bg-primary hover:bg-primary-hover text-primary-foreground"
                        : "bg-surface-dark hover:bg-text/90 text-surface"
                    }`}
                  >
                    {purchasingId === pack.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Buy Pack</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-16 bg-primary-soft border border-primary/25 rounded-brand-xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-surface rounded-brand-md flex items-center justify-center text-primary shrink-0 shadow-brand-xs">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-base font-heading font-bold text-text">New to our Koregaon Park shala?</h4>
              <p className="text-xs text-muted">
                You get 1 complimentary trial class when you create an account with zero payment required.
              </p>
            </div>
          </div>
          <Link
            href="/book"
            className="min-h-[44px] inline-flex items-center px-5 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold rounded-brand-md shadow-brand-xs transition-colors shrink-0"
          >
            Claim Free Trial
          </Link>
        </div>
      </div>
    </div>
  );
}
