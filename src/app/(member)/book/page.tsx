"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  User,
  MapPin,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  Loader2,
  ArrowRight,
  ShieldCheck,
  CreditCard,
  X,
} from "lucide-react";
import { ScheduleSkeleton } from "@/components/ui/Skeleton";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

interface Session {
  id: string;
  room: string;
  start_time: string;
  end_time: string;
  capacity: number;
  status: string;
  bookedCount: number;
  spotsRemaining: number;
  isFull: boolean;
  class_types: {
    id: string;
    name: string;
    slug: string;
    description: string;
    duration_minutes: number;
    color_hex: string;
  };
  trainers: {
    id: string;
    name: string;
    slug: string;
    specialties: string[];
  };
}

export default function BookClassPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [highlightedSession, setHighlightedSession] = useState<Session | null>(null);
  const [bookingMode, setBookingMode] = useState<"trial" | "pack_credit">("pack_credit");
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<any | null>(null);

  // User state
  const [userData, setUserData] = useState<{
    authenticated: boolean;
    userPacks?: any[];
    totalCredits?: number;
    hasUsedTrial?: boolean;
  }>({ authenticated: false });

  // Fetch sessions and user stats
  useEffect(() => {
    async function init() {
      try {
        setLoading(true);
        const [sessRes, userRes] = await Promise.all([
          fetch("/api/booking/sessions"),
          fetch("/api/booking/user"),
        ]);

        const sessData = await sessRes.json();
        if (sessData.sessions) {
          setSessions(sessData.sessions);
          // Set initial date to first available session date
          if (sessData.sessions.length > 0) {
            const firstDate = new Date(sessData.sessions[0].start_time).toDateString();
            setSelectedDate(firstDate);
          }
        }

        if (userRes.ok) {
          const uData = await userRes.json();
          if (uData.success) {
            setUserData({
              authenticated: true,
              totalCredits: uData.data.totalCredits,
              hasUsedTrial: uData.data.hasUsedTrial,
            });
            // Default to trial if user hasn't used trial yet
            if (!uData.data.hasUsedTrial) {
              setBookingMode("trial");
            }
          }
        }
      } catch (err) {
        console.error("Failed to load booking data", err);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  // Filter dates
  const availableDates = Array.from(
    new Set(sessions.map((s) => new Date(s.start_time).toDateString()))
  );

  const filteredSessions = sessions.filter(
    (s) => new Date(s.start_time).toDateString() === selectedDate
  );

  const handleBook = async () => {
    if (!selectedSession) return;
    setBookingLoading(true);
    setBookingError(null);

    try {
      const res = await fetch("/api/booking/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: selectedSession.id,
          paymentOption: bookingMode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Booking failed");
      }

      setBookingSuccess(data);
      // Refresh session spots
      setSessions((prev) =>
        prev.map((s) =>
          s.id === selectedSession.id
            ? { ...s, bookedCount: s.bookedCount + 1, spotsRemaining: Math.max(0, s.spotsRemaining - 1) }
            : s
        )
      );
    } catch (err: any) {
      setBookingError(err?.message || "Failed to confirm booking.");
    } finally {
      setBookingLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-background py-8 sm:py-10 px-4 sm:px-6 lg:px-8 pb-28 sm:pb-12">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-7 gap-4 pb-5 border-b border-border-subtle">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="shala-badge bg-primary-soft text-primary">
                Interactive Schedule
              </span>
              <span className="text-xs text-muted font-medium">Main Shala • Pune</span>
            </div>
            <h1 className="text-fluid-h1 font-heading font-bold text-text">
              Reserve Your Practice Spot
            </h1>
            <p className="text-sm text-muted mt-1">
              Select your preferred day, explore our teachers, and confirm your mat.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {userData.authenticated ? (
              <div className="flex items-center gap-3 bg-surface border border-border-subtle px-4 py-2 rounded-brand-md shadow-brand-xs">
                <div className="text-right">
                  <div className="text-xs text-muted">Available Credits</div>
                  <div className="text-base font-bold text-primary">
                    {userData.totalCredits || 0} Credits
                  </div>
                </div>
                <Link
                  href="/packs"
                  className="min-h-[44px] inline-flex items-center text-xs font-semibold bg-primary text-primary-foreground px-4 py-2 rounded-brand-sm hover:bg-primary-hover transition-colors duration-fast"
                >
                  Buy Packs
                </Link>
              </div>
            ) : (
              <Link
                href="/login?redirect=/book"
                className="min-h-[44px] inline-flex items-center text-xs font-semibold bg-surface border border-border-subtle text-text px-4 py-2.5 rounded-brand-md shadow-brand-xs hover:border-primary transition-colors duration-fast"
              >
                Sign in to book
              </Link>
            )}
          </div>
        </div>

        {/* Date Selector Tabs & Sessions (skeleton reserves space for < 0.1 CLS) */}
        {loading ? (
          <ScheduleSkeleton />
        ) : (
          <>
            {availableDates.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-3 mb-5 no-scrollbar">
                {availableDates.map((dateStr) => {
                  const d = new Date(dateStr);
                  const isSelected = selectedDate === dateStr;
                  const dayName = d.toLocaleDateString("en-IN", { weekday: "short" });
                  const monthDay = d.toLocaleDateString("en-IN", { month: "short", day: "numeric" });

                  return (
                    <button
                      type="button"
                      key={dateStr}
                      onClick={() => {
                        setSelectedDate(dateStr);
                        setHighlightedSession(null);
                      }}
                      className={`min-h-[60px] flex flex-col items-center justify-center min-w-[92px] py-2.5 px-4 rounded-brand-md border transition-colors duration-fast shrink-0 ${
                        isSelected
                          ? "bg-primary border-primary text-primary-foreground shadow-brand-xs"
                          : "bg-surface border-border-subtle text-text hover:border-primary/50"
                      }`}
                    >
                      <span className={`text-xs font-semibold uppercase ${isSelected ? "text-primary-foreground/90" : "text-muted"}`}>
                        {dayName}
                      </span>
                      <span className="text-sm font-bold mt-0.5">{monthDay}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {filteredSessions.length === 0 ? (
              <div className="bg-surface rounded-brand-xl border border-border-subtle p-12 text-center text-muted">
                <Calendar className="w-10 h-10 mx-auto text-border mb-3" />
                <p className="text-base font-semibold text-text">No sessions scheduled on this date.</p>
                <p className="text-xs mt-1">Please select another date above.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredSessions.map((session) => {
                  const startTime = new Date(session.start_time).toLocaleTimeString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                  const endTime = new Date(session.end_time).toLocaleTimeString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                  const isPicked = highlightedSession?.id === session.id;

                  return (
                    <div
                      key={session.id}
                      onClick={() => {
                        if (!session.isFull) setHighlightedSession(session);
                      }}
                      className={`bg-surface rounded-brand-xl border p-5 transition-colors duration-fast shadow-brand-xs flex flex-col justify-between ${
                        isPicked
                          ? "border-primary ring-2 ring-primary/20"
                          : "border-border-subtle hover:border-primary/60"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div>
                            <span
                              className="inline-block text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-brand-pill mb-1.5"
                              style={{
                                backgroundColor: `${session.class_types.color_hex}18`,
                                color: session.class_types.color_hex,
                              }}
                            >
                              {session.class_types.duration_minutes} mins
                            </span>
                            <h2 className="text-lg font-heading font-bold text-text">
                              {session.class_types.name}
                            </h2>
                          </div>

                          <div
                            className={`text-xs font-semibold px-2.5 py-1 rounded-brand-pill shrink-0 ${
                              session.isFull
                                ? "bg-error-soft text-error border border-error/30"
                                : session.spotsRemaining <= 3
                                ? "bg-accent-soft text-primary border border-accent/40"
                                : "bg-success-soft text-success border border-success/25"
                            }`}
                          >
                            {session.isFull ? "Full" : `${session.spotsRemaining} spots left`}
                          </div>
                        </div>

                        <p className="text-xs text-muted line-clamp-2 mb-4">
                          {session.class_types.description}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-text mb-5">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span>
                              {startTime} – {endTime}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-success shrink-0" />
                            <span>{session.trainers.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 sm:col-span-2">
                            <MapPin className="w-3.5 h-3.5 text-secondary shrink-0" />
                            <span>{session.room}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={session.isFull}
                        onClick={(e) => {
                          e.stopPropagation();
                          setHighlightedSession(session);
                          setSelectedSession(session);
                          setBookingError(null);
                          setBookingSuccess(null);
                        }}
                        className={`min-h-[44px] w-full py-2.5 rounded-brand-md font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-transform duration-fast active:scale-[0.98] ${
                          session.isFull
                            ? "bg-surface-muted text-muted cursor-not-allowed"
                            : "bg-primary hover:bg-primary-hover text-primary-foreground shadow-brand-xs"
                        }`}
                      >
                        <span>{session.isFull ? "Class Full" : "Book Spot"}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Sticky Mobile Quick-Book Bar */}
        {!loading && (highlightedSession || filteredSessions.find((s) => !s.isFull)) && (
          <div className="sm:hidden fixed bottom-0 inset-x-0 z-sticky bg-surface/95 backdrop-blur-md border-t border-border-subtle px-4 py-3 pb-safe shadow-brand-lg">
            {(() => {
              const target = highlightedSession || filteredSessions.find((s) => !s.isFull)!;
              const t = new Date(target.start_time).toLocaleTimeString("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
              });
              return (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-text truncate">
                      {target.class_types.name}
                    </div>
                    <div className="text-[11px] text-muted truncate">
                      {t} • {target.trainers.name}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSession(target);
                      setBookingError(null);
                      setBookingSuccess(null);
                    }}
                    className="min-h-[44px] px-5 bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-bold uppercase tracking-wider rounded-brand-md shrink-0 transition-transform duration-fast active:scale-[0.98]"
                  >
                    Reserve
                  </button>
                </div>
              );
            })()}
          </div>
        )}

        {/* Accessible Booking Modal (max-h-90dvh, scroll locked, Escape & backdrop close) */}
        <Modal
          open={Boolean(selectedSession)}
          onClose={() => setSelectedSession(null)}
          title="Confirm Class Booking"
        >
          {selectedSession && (
            bookingSuccess ? (
              <div className="text-center py-4">
                <div className="w-14 h-14 bg-success-soft text-success rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-heading font-bold text-text mb-2">
                  Spot Confirmed!
                </h3>
                <p className="text-sm text-muted mb-5">
                  {bookingSuccess.message} A confirmation has been sent to your email.
                </p>
                <div className="bg-background border border-border-subtle p-4 rounded-brand-md text-left text-xs space-y-1.5 mb-5">
                  <div><strong>Class:</strong> {bookingSuccess.sessionDetails?.className}</div>
                  <div><strong>Teacher:</strong> {bookingSuccess.sessionDetails?.trainerName}</div>
                  <div><strong>Time:</strong> {bookingSuccess.sessionDetails?.formattedDate}</div>
                  <div><strong>Location:</strong> {bookingSuccess.sessionDetails?.room}</div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <Link
                    href="/dashboard"
                    className="min-h-[44px] flex-1 flex items-center justify-center bg-primary text-primary-foreground rounded-brand-md text-xs font-semibold hover:bg-primary-hover transition-colors duration-fast"
                  >
                    View in Dashboard
                  </Link>
                  <button
                    type="button"
                    onClick={() => setSelectedSession(null)}
                    className="min-h-[44px] flex-1 bg-background text-text border border-border rounded-brand-md text-xs font-semibold hover:bg-surface-muted transition-colors duration-fast"
                  >
                    Book Another
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <h3 className="text-xl font-heading font-bold text-text pr-10 mb-1">
                  Confirm Class Booking
                </h3>
                <p className="text-xs text-muted mb-5">
                  {selectedSession.class_types.name} with {selectedSession.trainers.name}
                </p>

                {!userData.authenticated ? (
                  <div className="space-y-4">
                    <div className="p-4 rounded-brand-md bg-background border border-border-subtle text-sm text-text space-y-1">
                      <p className="font-semibold">Sign in to reserve your mat</p>
                      <p className="text-xs text-muted">
                        New members receive 1 complimentary trial class after signing up.
                      </p>
                    </div>
                    <div className="flex flex-col gap-2.5">
                      <Link
                        href="/login?redirect=/book"
                        className="min-h-[44px] w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary-hover text-primary-foreground font-semibold rounded-brand-md text-sm"
                      >
                        <span>Sign In to Continue</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                      <Link
                        href="/signup"
                        className="min-h-[44px] w-full flex items-center justify-center bg-surface border border-border text-text font-semibold rounded-brand-md text-sm hover:bg-background"
                      >
                        Create Account (Free Trial)
                      </Link>
                    </div>
                  </div>
                ) : (
                  <>
                    {bookingError && (
                      <div className="mb-4 p-3 bg-error-soft border border-error/30 rounded-brand-sm flex items-center gap-2 text-xs text-error">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{bookingError}</span>
                      </div>
                    )}

                    <div className="space-y-3 mb-5">
                      {!userData.hasUsedTrial && (
                        <label
                          className={`min-h-[56px] flex items-start gap-3 p-3.5 rounded-brand-md border cursor-pointer transition-colors duration-fast ${
                            bookingMode === "trial"
                              ? "bg-primary-soft border-primary text-primary"
                              : "bg-background border-border-subtle text-text"
                          }`}
                        >
                          <input
                            type="radio"
                            name="option"
                            checked={bookingMode === "trial"}
                            onChange={() => setBookingMode("trial")}
                            className="mt-1 text-primary focus:ring-primary"
                          />
                          <div className="text-xs">
                            <div className="font-bold flex items-center gap-1.5">
                              <span>Use Complimentary Free Trial</span>
                              <span className="text-[10px] bg-primary text-primary-foreground px-2 py-0.5 rounded-brand-pill uppercase">
                                ₹0
                              </span>
                            </div>
                            <p className="text-muted mt-0.5">
                              First-time member benefit (1 per person).
                            </p>
                          </div>
                        </label>
                      )}

                      <label
                        className={`min-h-[56px] flex items-start gap-3 p-3.5 rounded-brand-md border cursor-pointer transition-colors duration-fast ${
                          bookingMode === "pack_credit"
                            ? "bg-success-soft border-success text-success"
                            : "bg-background border-border-subtle text-text"
                        }`}
                      >
                        <input
                          type="radio"
                          name="option"
                          checked={bookingMode === "pack_credit"}
                          onChange={() => setBookingMode("pack_credit")}
                          className="mt-1 text-success focus:ring-success"
                        />
                        <div className="text-xs">
                          <div className="font-bold flex items-center gap-1.5">
                            <span>Use Class Pack Credit (1 Credit)</span>
                            <span className="text-[10px] bg-success text-primary-foreground px-2 py-0.5 rounded-brand-pill">
                              Balance: {userData.totalCredits || 0}
                            </span>
                          </div>
                          <p className="text-muted mt-0.5">
                            Deducted from your active pack balance.
                          </p>
                        </div>
                      </label>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-muted mb-5 bg-background p-3 rounded-brand-sm border border-border-subtle">
                      <ShieldCheck className="w-4 h-4 text-success shrink-0" />
                      <span>
                        Full credit refund if cancelled at least 12 hours prior to start time.
                      </span>
                    </div>

                    <Button
                      type="button"
                      onClick={handleBook}
                      loading={bookingLoading}
                      fullWidth
                    >
                      <span>Confirm Reservation</span>
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </>
                )}
              </div>
            )
          )}
        </Modal>
      </div>
    </div>
  );
}
