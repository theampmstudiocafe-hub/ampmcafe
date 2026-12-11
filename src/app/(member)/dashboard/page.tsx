"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import {
  Calendar,
  Layers,
  Clock,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Plus,
  MessageSquare,
} from "lucide-react";

export default function MemberDashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<{
    bookings: any[];
    userPacks: any[];
    ledgerEntries: any[];
    hasUsedTrial: boolean;
    totalCredits: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelModalBooking, setCancelModalBooking] = useState<any | null>(null);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const loadData = async () => {
    try {
      const res = await fetch("/api/booking/user");
      if (res.status === 401) {
        router.push("/login?redirect=/dashboard");
        return;
      }
      const json = await res.json();
      if (json.success) {
        setData(json.data);
      }
    } catch (err) {
      console.error("Failed to load dashboard data", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCancelBooking = async () => {
    if (!cancelModalBooking) return;
    setCancellingId(cancelModalBooking.id);
    setMessage(null);

    try {
      const res = await fetch("/api/booking/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: cancelModalBooking.id }),
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || "Failed to cancel booking");
      }

      setMessage({ text: result.message, isError: !result.refunded });
      setCancelModalBooking(null);
      await loadData();
    } catch (err: any) {
      setMessage({ text: err?.message || "Cancellation failed.", isError: true });
    } finally {
      setCancellingId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-background flex items-center justify-center text-muted">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-2" />
        <span className="text-sm ml-2">Loading member portal...</span>
      </div>
    );
  }

  const upcomingBookings = data?.bookings?.filter((b) => b.status === "confirmed") || [];

  return (
    <div className="min-h-dvh bg-background py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-6 border-b border-border-subtle">
          <div>
            <span className="text-overline text-primary bg-primary-soft px-3 py-1 rounded-brand-pill inline-block">
              Member Sanctuary
            </span>
            <h1 className="text-fluid-h1 font-heading font-bold text-text mt-2">
              Welcome Back to Your Practice
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/community"
              className="min-h-[44px] px-4 py-2.5 bg-accent-soft hover:bg-accent/25 border border-accent/35 text-text text-xs font-semibold rounded-brand-md shadow-brand-xs flex items-center gap-1.5 transition-colors"
            >
              <MessageSquare className="w-4 h-4 text-primary" />
              <span>Community Circle</span>
            </Link>
            <Link
              href="/book"
              className="min-h-[44px] px-4 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold rounded-brand-md shadow-brand-xs flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Book A Class</span>
            </Link>
            <Link
              href="/packs"
              className="min-h-[44px] inline-flex items-center px-4 py-2.5 bg-surface border border-border-subtle text-text text-xs font-semibold rounded-brand-md shadow-brand-xs hover:border-primary transition-colors"
            >
              Buy Class Packs
            </Link>
          </div>
        </div>

        {/* Notifications */}
        {message && (
          <div
            className={`mb-6 p-4 rounded-brand-lg flex items-center gap-2 text-sm border ${
              message.isError
                ? "bg-accent-soft text-text border-accent/40"
                : "bg-success-soft text-success border-success/30"
            }`}
          >
            {message.isError ? (
              <AlertCircle className="w-5 h-5 shrink-0 text-primary" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-success" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        {/* Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className="bg-surface p-5 rounded-brand-xl border border-border-subtle shadow-brand-sm">
            <div className="flex items-center justify-between text-xs text-muted mb-2">
              <span>Remaining Credits</span>
              <Layers className="w-4 h-4 text-primary" />
            </div>
            <div className="text-3xl font-bold text-text">{data?.totalCredits || 0}</div>
            <p className="text-[11px] text-muted mt-1">Applicable to all regular shala classes</p>
          </div>

          <div className="bg-surface p-5 rounded-brand-xl border border-border-subtle shadow-brand-sm">
            <div className="flex items-center justify-between text-xs text-muted mb-2">
              <span>Upcoming Classes</span>
              <Calendar className="w-4 h-4 text-secondary" />
            </div>
            <div className="text-3xl font-bold text-text">{upcomingBookings.length}</div>
            <p className="text-[11px] text-muted mt-1">Confirmed spots reserved</p>
          </div>

          <div className="bg-surface p-5 rounded-brand-xl border border-border-subtle shadow-brand-sm">
            <div className="flex items-center justify-between text-xs text-muted mb-2">
              <span>Free Trial Benefit</span>
              <ShieldCheck className="w-4 h-4 text-success" />
            </div>
            <div className="text-lg font-bold text-text">
              {data?.hasUsedTrial ? "Claimed" : "Available"}
            </div>
            <p className="text-[11px] text-muted mt-1">
              {data?.hasUsedTrial
                ? "Complimentary class used"
                : "Ready to use on your next booking"}
            </p>
          </div>
        </div>

        {/* Main 2-column layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Upcoming Classes */}
          <div className="lg:col-span-2 space-y-8">
            <div>
              <h2 className="text-xl font-heading font-bold text-text mb-4">
                Upcoming Reserved Spots
              </h2>

              {upcomingBookings.length === 0 ? (
                <div className="bg-surface border border-border-subtle rounded-brand-xl p-8 text-center text-muted shadow-brand-sm">
                  <Calendar className="w-10 h-10 text-border mx-auto mb-2" />
                  <p className="text-sm font-medium text-text">No upcoming classes booked.</p>
                  <p className="text-xs text-muted mt-1 mb-4">
                    Reserve a spot to deepen your flow this week.
                  </p>
                  <Link
                    href="/book"
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2.5 bg-primary text-primary-foreground text-xs font-semibold rounded-brand-md hover:bg-primary-hover transition-colors"
                  >
                    <span>Browse Schedule</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {upcomingBookings.map((b) => {
                    const session = b.class_sessions;
                    const dateStr = new Date(session.start_time).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    });

                    return (
                      <div
                        key={b.id}
                        className="bg-surface border border-border-subtle rounded-brand-xl p-5 shadow-brand-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-bold text-text">
                              {session.class_types.name}
                            </span>
                            {b.is_trial && (
                              <span className="text-[10px] bg-primary-soft text-primary font-semibold px-2 py-0.5 rounded-brand-pill uppercase">
                                Free Trial
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted flex flex-wrap items-center gap-2 sm:gap-3">
                            <span>Teacher: <strong className="text-text">{session.trainers.name}</strong></span>
                            <span>•</span>
                            <span>When: <strong className="text-text">{dateStr}</strong></span>
                            <span>•</span>
                            <span>{session.room}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setCancelModalBooking(b)}
                          className="min-h-[40px] text-xs font-medium text-error hover:bg-error-soft px-3.5 py-1.5 rounded-brand-md border border-error/30 transition-colors shrink-0 self-start sm:self-auto"
                        >
                          Cancel Booking
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Credit Ledger Table */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-heading font-bold text-text">
                  Credit Activity Ledger
                </h2>
                <span className="text-xs text-muted">Immutable Audit Record</span>
              </div>

              <div className="bg-surface border border-border-subtle rounded-brand-xl shadow-brand-sm overflow-hidden">
                {(!data?.ledgerEntries || data.ledgerEntries.length === 0) ? (
                  <div className="p-8 text-center text-xs text-muted">
                    No transactions recorded in your credit ledger yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-background border-b border-border-subtle text-muted font-semibold uppercase tracking-wider text-[10px]">
                        <tr>
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Type</th>
                          <th className="py-3 px-4">Change</th>
                          <th className="py-3 px-4">Reason</th>
                          <th className="py-3 px-4 text-right">Balance After</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle text-text">
                        {data.ledgerEntries.map((entry) => (
                          <tr key={entry.id} className="hover:bg-background/60 transition-colors">
                            <td className="py-3 px-4 text-muted whitespace-nowrap">
                              {new Date(entry.created_at).toLocaleDateString("en-IN", {
                                month: "short",
                                day: "numeric",
                              })}
                            </td>
                            <td className="py-3 px-4 capitalize font-medium">
                              {entry.entry_type.replace("_", " ")}
                            </td>
                            <td className="py-3 px-4 font-bold">
                              <span
                                className={
                                  entry.amount > 0 ? "text-success" : "text-primary"
                                }
                              >
                                {entry.amount > 0 ? `+${entry.amount}` : entry.amount}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-muted max-w-[240px] truncate">
                              {entry.reason}
                            </td>
                            <td className="py-3 px-4 text-right font-semibold">
                              {entry.balance_after}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Active Packs */}
          <div>
            <h2 className="text-xl font-heading font-bold text-text mb-4">
              Your Active Packs
            </h2>

            {(!data?.userPacks || data.userPacks.length === 0) ? (
              <div className="bg-surface border border-border-subtle rounded-brand-xl p-6 text-center text-muted shadow-brand-sm">
                <p className="text-xs mb-3">You have no active class packs.</p>
                <Link
                  href="/packs"
                  className="min-h-[44px] inline-flex items-center justify-center w-full py-2.5 bg-primary text-primary-foreground text-xs font-semibold rounded-brand-md hover:bg-primary-hover transition-colors"
                >
                  Explore Class Packs
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {data.userPacks.map((pack) => {
                  const expiryDate = new Date(pack.expires_at).toLocaleDateString("en-IN", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  });

                  return (
                    <div
                      key={pack.id}
                      className="bg-surface border border-border-subtle rounded-brand-xl p-5 shadow-brand-sm"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-sm font-bold text-text">
                          {pack.pack_types?.name}
                        </h3>
                        <span className="text-[10px] bg-success-soft text-success font-semibold px-2 py-0.5 rounded-brand-pill uppercase">
                          Active
                        </span>
                      </div>

                      <div className="flex items-baseline gap-1 my-3">
                        <span className="text-2xl font-bold text-primary">
                          {pack.remaining_credits}
                        </span>
                        <span className="text-xs text-muted">
                          / {pack.initial_credits} credits remaining
                        </span>
                      </div>

                      <div className="text-[11px] text-muted flex items-center gap-1.5 pt-3 border-t border-border-subtle">
                        <Clock className="w-3.5 h-3.5 text-secondary" />
                        <span>Expires on {expiryDate}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Cancellation Confirmation Modal */}
        <Modal
          open={Boolean(cancelModalBooking)}
          onClose={() => setCancelModalBooking(null)}
          title="Cancel Class Booking?"
        >
          {cancelModalBooking && (
            <div>
              <h3 className="text-lg font-heading font-bold text-text mb-2 pr-8">
                Cancel Class Booking?
              </h3>
              <p className="text-xs text-muted mb-4">
                Are you sure you want to cancel your reservation for{" "}
                <strong className="text-text">
                  {cancelModalBooking.class_sessions?.class_types?.name}
                </strong>
                ?
              </p>

              <div className="bg-background border border-border-subtle p-3 rounded-brand-md text-xs text-muted space-y-1 mb-5">
                <div className="flex items-center gap-1.5 font-semibold text-text">
                  <ShieldCheck className="w-4 h-4 text-success" />
                  <span>Cancellation Window Policy:</span>
                </div>
                <p className="text-[11px] text-muted">
                  Cancellations made <strong className="text-text">12+ hours</strong> prior to class start return 1 credit directly to your pack ledger. Late cancellations within 12 hours forfeit the credit.
                </p>
              </div>

              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  fullWidth
                  onClick={() => setCancelModalBooking(null)}
                >
                  Keep Reservation
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  fullWidth
                  loading={cancellingId !== null}
                  onClick={handleCancelBooking}
                >
                  Confirm Cancel
                </Button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
}
