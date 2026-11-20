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
    <div className="min-h-dvh bg-studio-linen py-8 sm:py-10 px-4 sm:px-6 lg:px-8 pb-28 sm:pb-12">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-7 gap-4 pb-5 border-b border-studio-linen-border">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="shala-badge bg-studio-sage-light text-studio-sage">
                Interactive Schedule
              </span>
              <span className="text-xs text-studio-slate-light font-medium">Main Shala • Pune</span>
            </div>
            <h1 className="text-fluid-h1 font-serif font-bold text-studio-slate">
              Reserve Your Practice Spot
            </h1>
            <p className="text-sm text-studio-slate-light mt-1">
              Select your preferred day, explore our teachers, and confirm your mat.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {userData.authenticated ? (
              <div className="flex items-center gap-3 bg-white border border-studio-linen-border px-4 py-2 rounded-studio-md shadow-studio-xs">
                <div className="text-right">
                  <div className="text-xs text-studio-slate-light">Available Credits</div>
                  <div className="text-base font-bold text-studio-terracotta">
                    {userData.totalCredits || 0} Credits
                  </div>
                </div>
                <Link
                  href="/packs"
                  className="min-h-[44px] inline-flex items-center text-xs font-semibold bg-studio-terracotta text-white px-4 py-2 rounded-studio-sm hover:bg-studio-terracotta-hover transition-colors duration-fast"
                >
                  Buy Packs
                </Link>
              </div>
            ) : (
              <Link
                href="/login?redirect=/book"
                className="min-h-[44px] inline-flex items-center text-xs font-semibold bg-white border border-studio-linen-border text-studio-slate px-4 py-2.5 rounded-studio-md shadow-studio-xs hover:border-studio-terracotta transition-colors duration-fast"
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
                      className={`min-h-[60px] flex flex-col items-center justify-center min-w-[92px] py-2.5 px-4 rounded-studio-md border transition-colors duration-fast shrink-0 ${
                        isSelected
                          ? "bg-studio-terracotta border-studio-terracotta text-white shadow-studio-xs"
                          : "bg-white border-studio-linen-border text-studio-slate hover:border-studio-terracotta/50"
                      }`}
                    >
                      <span className={`text-xs font-semibold uppercase ${isSelected ? "text-white/90" : "text-studio-slate-light"}`}>
                        {dayName}
                      </span>
                      <span className="text-sm font-bold mt-0.5">{monthDay}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {filteredSessions.length === 0 ? (
              <div className="bg-white rounded-studio-xl border border-studio-linen-border p-12 text-center text-studio-slate-light">
                <Calendar className="w-10 h-10 mx-auto text-stone-300 mb-3" />
                <p className="text-base font-semibold text-studio-slate">No sessions scheduled on this date.</p>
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
                      className={`bg-white rounded-studio-xl border p-5 transition-colors duration-fast shadow-studio-xs flex flex-col justify-between ${
                        isPicked
                          ? "border-studio-terracotta ring-2 ring-studio-terracotta/20"
                          : "border-studio-linen-border hover:border-studio-terracotta/60"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div>
                            <span
                              className="inline-block text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full mb-1.5"
                              style={{
                                backgroundColor: `${session.class_types.color_hex}18`,
                                color: session.class_types.color_hex,
                              }}
                            >
                              {session.class_types.duration_minutes} mins
                            </span>
                            <h2 className="text-lg font-serif font-bold text-studio-slate">
                              {session.class_types.name}
                            </h2>
                          </div>

                          <div
                            className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                              session.isFull
                                ? "bg-red-50 text-red-700 border border-red-200"
                                : session.spotsRemaining <= 3
                                ? "bg-amber-50 text-amber-800 border border-amber-200"
                                : "bg-studio-sage-light text-studio-sage border border-studio-sage/25"
                            }`}
                          >
                            {session.isFull ? "Full" : `${session.spotsRemaining} spots left`}
                          </div>
                        </div>

                        <p className="text-xs text-studio-slate-light line-clamp-2 mb-4">
                          {session.class_types.description}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-studio-slate mb-5">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-studio-terracotta shrink-0" />
                            <span>
                              {startTime} – {endTime}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-studio-sage shrink-0" />
                            <span>{session.trainers.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 sm:col-span-2">
                            <MapPin className="w-3.5 h-3.5 text-stone-500 shrink-0" />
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
                        className={`min-h-[44px] w-full py-2.5 rounded-studio-md font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-transform duration-fast active:scale-[0.98] ${
                          session.isFull
                            ? "bg-stone-100 text-stone-500 cursor-not-allowed"
                            : "bg-studio-terracotta hover:bg-studio-terracotta-hover text-white shadow-studio-xs"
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
          <div className="sm:hidden fixed bottom-0 inset-x-0 z-sticky bg-white/95 backdrop-blur-md border-t border-studio-linen-border px-4 py-3 pb-safe shadow-studio-lg">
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
                    <div className="text-xs font-bold text-studio-slate truncate">
                      {target.class_types.name}
                    </div>
                    <div className="text-[11px] text-studio-slate-light truncate">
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
                    className="min-h-[44px] px-5 bg-studio-terracotta hover:bg-studio-terracotta-hover text-white text-xs font-bold uppercase tracking-wider rounded-studio-md shrink-0 transition-transform duration-fast active:scale-[0.98]"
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
                <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-serif font-bold text-studio-slate mb-2">
                  Spot Confirmed!
                </h3>
                <p className="text-sm text-studio-slate-light mb-5">
                  {bookingSuccess.message} A confirmation has been sent to your email.
                </p>
                <div className="bg-studio-linen border border-studio-linen-border p-4 rounded-studio-md text-left text-xs space-y-1.5 mb-5">
                  <div><strong>Class:</strong> {bookingSuccess.sessionDetails?.className}</div>
                  <div><strong>Teacher:</strong> {bookingSuccess.sessionDetails?.trainerName}</div>
                  <div><strong>Time:</strong> {bookingSuccess.sessionDetails?.formattedDate}</div>
                  <div><strong>Location:</strong> {bookingSuccess.sessionDetails?.room}</div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <Link
                    href="/dashboard"
                    className="min-h-[44px] flex-1 flex items-center justify-center bg-studio-terracotta text-white rounded-studio-md text-xs font-semibold hover:bg-studio-terracotta-hover transition-colors duration-fast"
                  >
                    View in Dashboard
                  </Link>
                  <button
                    type="button"
                    onClick={() => setSelectedSession(null)}
                    className="min-h-[44px] flex-1 bg-studio-linen text-studio-slate rounded-studio-md text-xs font-semibold hover:bg-studio-linen-dark transition-colors duration-fast"
                  >
                    Book Another
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <h3 className="text-xl font-serif font-bold text-studio-slate pr-10 mb-1">
                  Confirm Class Booking
                </h3>
                <p className="text-xs text-studio-slate-light mb-5">
                  {selectedSession.class_types.name} with {selectedSession.trainers.name}
                </p>

                {!userData.authenticated ? (
                  <div className="space-y-4">
                    <div className="p-4 rounded-studio-md bg-studio-linen border border-studio-linen-border text-sm text-studio-slate space-y-1">
                      <p className="font-semibold">Sign in to reserve your mat</p>
                      <p className="text-xs text-studio-slate-light">
                        New members receive 1 complimentary trial class after signing up.
                      </p>
                    </div>
                    <div className="flex flex-col gap-2.5">
                      <Link
                        href="/login?redirect=/book"
                        className="min-h-[44px] w-full flex items-center justify-center gap-2 bg-studio-terracotta hover:bg-studio-terracotta-hover text-white font-semibold rounded-studio-md text-sm"
                      >
                        <span>Sign In to Continue</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                      <Link
                        href="/signup"
                        className="min-h-[44px] w-full flex items-center justify-center bg-white border border-studio-linen-border text-studio-slate font-semibold rounded-studio-md text-sm hover:bg-studio-linen"
                      >
                        Create Account (Free Trial)
                      </Link>
                    </div>
                  </div>
                ) : (
                  <>
                    {bookingError && (
                      <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-studio-sm flex items-center gap-2 text-xs text-red-700">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{bookingError}</span>
                      </div>
                    )}

                    <div className="space-y-3 mb-5">
                      {!userData.hasUsedTrial && (
                        <label
                          className={`min-h-[56px] flex items-start gap-3 p-3.5 rounded-studio-md border cursor-pointer transition-colors duration-fast ${
                            bookingMode === "trial"
                              ? "bg-studio-terracotta-light border-studio-terracotta text-studio-terracotta"
                              : "bg-studio-linen border-studio-linen-border text-studio-slate"
                          }`}
                        >
                          <input
                            type="radio"
                            name="option"
                            checked={bookingMode === "trial"}
                            onChange={() => setBookingMode("trial")}
                            className="mt-1 text-studio-terracotta focus:ring-studio-terracotta"
                          />
                          <div className="text-xs">
                            <div className="font-bold flex items-center gap-1.5">
                              <span>Use Complimentary Free Trial</span>
                              <span className="text-[10px] bg-studio-terracotta text-white px-2 py-0.5 rounded-full uppercase">
                                ₹0
                              </span>
                            </div>
                            <p className="text-studio-slate-light mt-0.5">
                              First-time member benefit (1 per person).
                            </p>
                          </div>
                        </label>
                      )}

                      <label
                        className={`min-h-[56px] flex items-start gap-3 p-3.5 rounded-studio-md border cursor-pointer transition-colors duration-fast ${
                          bookingMode === "pack_credit"
                            ? "bg-studio-sage-light border-studio-sage text-studio-sage"
                            : "bg-studio-linen border-studio-linen-border text-studio-slate"
                        }`}
                      >
                        <input
                          type="radio"
                          name="option"
                          checked={bookingMode === "pack_credit"}
                          onChange={() => setBookingMode("pack_credit")}
                          className="mt-1 text-studio-sage focus:ring-studio-sage"
                        />
                        <div className="text-xs">
                          <div className="font-bold flex items-center gap-1.5">
                            <span>Use Class Pack Credit (1 Credit)</span>
                            <span className="text-[10px] bg-studio-sage text-white px-2 py-0.5 rounded-full">
                              Balance: {userData.totalCredits || 0}
                            </span>
                          </div>
                          <p className="text-studio-slate-light mt-0.5">
                            Deducted from your active pack balance.
                          </p>
                        </div>
                      </label>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-studio-slate-light mb-5 bg-studio-linen p-3 rounded-studio-sm border border-studio-linen-border">
                      <ShieldCheck className="w-4 h-4 text-studio-sage shrink-0" />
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
