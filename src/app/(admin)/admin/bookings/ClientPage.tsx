"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  Printer,
  UserPlus,
  Users,
  AlertCircle,
  RotateCcw,
  Search,
  Check,
  X,
} from "lucide-react";
import { offlineSyncManager } from "@/lib/services/offline-sync";
import { useToast } from "@/components/ui/Toast";

function getTodayIst(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default function AdminBookingsPage() {
  const { toast } = useToast();
  const [selectedDate, setSelectedDate] = useState(getTodayIst);
  const [sessions, setSessions] = useState<any[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [canManageOverrides, setCanManageOverrides] = useState(false);
  const [canWalkIn, setCanWalkIn] = useState(false);
  const [isTrainerScoped, setIsTrainerScoped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [checkingInId, setCheckingInId] = useState<string | null>(null);

  // Manual Walk-In Booking Modal State
  const [walkInModal, setWalkInModal] = useState<{
    isOpen: boolean;
    members: any[];
    loadingMembers: boolean;
    userId: string;
    paymentMode: "pack_credit" | "cash_drop_in" | "complimentary";
    autoCheckIn: boolean;
    notes: string;
    submitting: boolean;
    error: string | null;
  }>({
    isOpen: false,
    members: [],
    loadingMembers: false,
    userId: "",
    paymentMode: "pack_credit",
    autoCheckIn: true,
    notes: "",
    submitting: false,
    error: null,
  });

  // Override Late Cancellation Modal State
  const [overrideModal, setOverrideModal] = useState<{
    isOpen: boolean;
    booking: any | null;
    reason: string;
    submitting: boolean;
    error: string | null;
  }>({
    isOpen: false,
    booking: null,
    reason: "",
    submitting: false,
    error: null,
  });

  const fetchRoster = useCallback((date: string, keepSessionId?: string) => {
    setLoading(true);
    setLoadError(null);
    fetch(`/api/admin/bookings?date=${encodeURIComponent(date)}`)
      .then((res) => res.json())
      .then((res) => {
        if (!res.success) {
          setLoadError(res.error || "Failed to load daily class roster.");
          setSessions([]);
          return;
        }
        const list = res.sessions || [];
        setSessions(list);
        setCanManageOverrides(Boolean(res.can_manage_overrides));
        setCanWalkIn(Boolean(res.can_walk_in));
        setIsTrainerScoped(Boolean(res.is_trainer_scoped));

        const preferred =
          (keepSessionId && list.find((s: any) => s.id === keepSessionId)?.id) ||
          list[0]?.id ||
          "";
        setSelectedSessionId(preferred);

        if (list.length > 0 && offlineSyncManager.cacheRoster) {
          const first = list.find((s: any) => s.id === preferred) || list[0];
          offlineSyncManager.cacheRoster({
            session_id: first.id,
            class_name: first.title,
            start_time: first.start_time,
            room: first.room,
            cached_at: Date.now(),
            attendees: (first.attendees || []).map((a: any) => ({
              booking_id: a.booking_id,
              attendee_id: a.member_id,
              display_name: a.display_name,
              status: a.db_status || a.status,
            })),
          });
        }
      })
      .catch((err) => {
        console.error(err);
        setLoadError("Unable to reach server to load class roster.");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchRoster(selectedDate);
  }, [selectedDate, fetchRoster]);

  const activeSession =
    sessions.find((s) => s.id === selectedSessionId) || sessions[0] || null;

  const handleCheckIn = async (bookingId: string) => {
    setCheckingInId(bookingId);
    const prevSessions = sessions;

    // Optimistic update
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== activeSession?.id) return s;
        return {
          ...s,
          attendees: s.attendees.map((a: any) =>
            a.booking_id === bookingId ? { ...a, status: "attended" } : a
          ),
        };
      })
    );

    try {
      const res = await fetch("/api/admin/bookings/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: bookingId,
          session_id: activeSession?.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSessions(prevSessions);
        toast(data.error || `Check-in failed (HTTP ${res.status})`, "error");
        return;
      }

      toast(data.message || "Attendee checked in.", "success");
    } catch {
      // Network failure -> fall back to IndexedDB offline sync queue
      if (offlineSyncManager.queueMutation) {
        await offlineSyncManager.queueMutation("FRONT_DESK_CHECKIN", {
          booking_id: bookingId,
          session_id: activeSession?.id,
        });
        toast("Check-in queued offline and will sync once connection resumes.", "info");
      } else {
        setSessions(prevSessions);
        toast("Unable to complete check-in due to network error.", "error");
      }
    } finally {
      setCheckingInId(null);
    }
  };

  const handleOpenWalkIn = async () => {
    if (!activeSession) return;
    setWalkInModal((prev) => ({
      ...prev,
      isOpen: true,
      loadingMembers: true,
      error: null,
      notes: "",
    }));

    try {
      const res = await fetch("/api/admin/members");
      const data = await res.json();
      const memberList = data.success ? data.members || [] : [];
      setWalkInModal((prev) => ({
        ...prev,
        members: memberList,
        userId: memberList[0]?.id || "",
        loadingMembers: false,
      }));
    } catch {
      setWalkInModal((prev) => ({
        ...prev,
        loadingMembers: false,
        error: "Failed to load members list.",
      }));
    }
  };

  const handleSubmitWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !walkInModal.userId) {
      setWalkInModal((prev) => ({ ...prev, error: "Please select a member." }));
      return;
    }

    setWalkInModal((prev) => ({ ...prev, submitting: true, error: null }));
    try {
      const res = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: activeSession.id,
          user_id: walkInModal.userId,
          payment_mode: walkInModal.paymentMode,
          auto_check_in: walkInModal.autoCheckIn,
          notes: walkInModal.notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setWalkInModal((prev) => ({
          ...prev,
          submitting: false,
          error: data.error || "Failed to add walk-in booking.",
        }));
        return;
      }

      toast(data.message || "Walk-in booking created.", "success");
      setWalkInModal((prev) => ({
        ...prev,
        isOpen: false,
        submitting: false,
        notes: "",
        error: null,
      }));
      fetchRoster(selectedDate, activeSession.id);
    } catch (err: any) {
      setWalkInModal((prev) => ({
        ...prev,
        submitting: false,
        error: err.message || "Network error creating walk-in booking.",
      }));
    }
  };

  const handleOpenOverride = (booking: any) => {
    setOverrideModal({
      isOpen: true,
      booking,
      reason: "",
      submitting: false,
      error: null,
    });
  };

  const handleSubmitOverride = async () => {
    if (!overrideModal.reason || overrideModal.reason.trim().length < 5) {
      setOverrideModal((prev) => ({
        ...prev,
        error: "A mandatory override reason (min 5 characters) is required.",
      }));
      return;
    }

    setOverrideModal((prev) => ({ ...prev, submitting: true, error: null }));

    try {
      const res = await fetch("/api/admin/bookings/override-refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: overrideModal.booking.booking_id,
          reason: overrideModal.reason.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to override refund");
      }

      toast(data.message || "Credit restored to member pack.", "success");

      setOverrideModal({
        isOpen: false,
        booking: null,
        reason: "",
        submitting: false,
        error: null,
      });
      fetchRoster(selectedDate, activeSession?.id);
    } catch (err: any) {
      setOverrideModal((prev) => ({
        ...prev,
        submitting: false,
        error: err.message || "Failed to process override",
      }));
    }
  };

  const handlePrintRoster = () => {
    window.print();
  };

  const filteredAttendees = (activeSession?.attendees || []).filter(
    (a: any) =>
      a.display_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.booking_id?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border-subtle">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-brand-pill bg-accent-soft text-accent text-[11px] font-semibold uppercase tracking-wider border border-accent/30 mb-2">
            <Users className="w-3.5 h-3.5 text-accent" />
            {isTrainerScoped ? "Instructor Roster" : "Studio Front Desk"}
          </div>
          <h1 className="text-3xl font-heading text-text">
            Class Sessions &amp; Attendance Roster
          </h1>
          <p className="text-xs text-muted font-light mt-1">
            Live check-in desk, walk-in bookings, and 12-hour cancellation policy overrides backed by Postgres.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canWalkIn && activeSession && (
            <button
              type="button"
              onClick={handleOpenWalkIn}
              className="min-h-[44px] px-4 py-2 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-md text-xs font-semibold flex items-center gap-2 shadow-brand-sm transition"
            >
              <UserPlus className="w-4 h-4" />
              <span>Walk-In Booking</span>
            </button>
          )}
          <button
            type="button"
            onClick={handlePrintRoster}
            className="min-h-[44px] px-4 py-2 bg-surface hover:bg-surface-muted border border-border text-text rounded-brand-md text-xs font-semibold flex items-center gap-2 shadow-brand-sm transition"
          >
            <Printer className="w-4 h-4 text-muted" />
            <span>Print Roster</span>
          </button>
        </div>
      </div>

      {/* Date Navigation & Controls */}
      <div className="bg-surface p-4 rounded-brand-lg border border-border-subtle shadow-brand-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <CalendarIcon className="w-4 h-4 text-accent" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="min-h-[44px] px-3 py-1.5 border border-border rounded-brand-sm text-sm md:text-xs font-medium text-text bg-surface focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
          <span className="text-xs text-muted">
            {new Date(`${selectedDate}T00:00:00+05:30`).toLocaleDateString("en-IN", {
              weekday: "long",
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search attendee..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="min-h-[44px] w-full pl-9 pr-3 py-1.5 border border-border rounded-brand-sm text-sm md:text-xs text-text bg-surface-muted/40 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>
      </div>

      {loadError && (
        <div className="p-4 rounded-brand-lg bg-error-soft border border-error/30 text-error text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-surface rounded-brand-lg border border-border-subtle p-12 text-center text-xs text-muted">
          Loading class sessions from database...
        </div>
      ) : sessions.length === 0 ? (
        <div className="bg-surface rounded-brand-lg border border-border-subtle p-12 text-center space-y-2">
          <p className="font-heading text-base text-text">
            No class sessions scheduled for {selectedDate}
          </p>
          <p className="text-xs text-muted">
            Choose another date above or schedule sessions in the studio calendar.
          </p>
        </div>
      ) : (
        <>
          {/* Session Tabs */}
          <div className="flex gap-2.5 overflow-x-auto pb-2">
            {sessions.map((sess) => {
              const isSelected = sess.id === activeSession?.id;
              return (
                <button
                  type="button"
                  key={sess.id}
                  onClick={() => setSelectedSessionId(sess.id)}
                  className={`min-h-[44px] px-4 py-3 rounded-brand-lg text-left border transition shrink-0 space-y-1 ${
                    isSelected
                      ? "bg-accent text-primary-foreground border-accent shadow-brand-sm font-semibold"
                      : "bg-surface text-text border-border-subtle hover:border-border hover:bg-surface-muted/40"
                  }`}
                >
                  <div className="text-xs font-heading font-bold">{sess.title}</div>
                  <div
                    className={`text-[10px] font-mono ${
                      isSelected ? "text-primary-foreground/90" : "text-muted"
                    }`}
                  >
                    {new Date(sess.start_time).toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    • {sess.trainer_name}
                  </div>
                  <div className="text-[10px] flex items-center gap-1.5 pt-0.5">
                    <span
                      className={`px-1.5 py-0.5 rounded-brand-xs font-semibold ${
                        isSelected
                          ? "bg-surface-dark text-accent"
                          : "bg-surface-muted text-muted"
                      }`}
                    >
                      {sess.booked_count}/{sess.capacity} Booked
                    </span>
                    <span className="text-[10px] opacity-80">{sess.room}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Attendee Roster */}
          <div className="bg-surface rounded-brand-lg border border-border-subtle shadow-brand-sm overflow-hidden">
            <div className="p-4 border-b border-border-subtle flex items-center justify-between bg-surface-muted/40">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-heading text-sm font-bold text-text">
                  {activeSession?.title}
                </span>
                <span className="text-xs text-muted font-light">
                  — Instructor: {activeSession?.trainer_name}
                </span>
              </div>
              <span className="text-xs text-muted font-mono">
                {filteredAttendees.length} Attendee(s)
              </span>
            </div>

            {filteredAttendees.length === 0 ? (
              <div className="p-10 text-center text-xs text-muted">
                No bookings recorded for this session yet.
              </div>
            ) : (
              <>
                {/* Mobile Card View (< 768px) */}
                <div className="md:hidden divide-y divide-border-subtle">
                  {filteredAttendees.map((a: any) => (
                    <div key={a.booking_id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-text truncate">
                            {a.display_name}
                          </div>
                          {!isTrainerScoped && a.email && (
                            <div className="text-[11px] text-muted truncate">{a.email}</div>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-brand-pill text-[10px] font-semibold uppercase shrink-0 ${
                            a.booking_type === "free_trial"
                              ? "bg-secondary-soft text-secondary"
                              : a.booking_type === "walk_in"
                              ? "bg-accent-soft text-accent"
                              : "bg-success-soft text-success"
                          }`}
                        >
                          {a.booking_type === "free_trial"
                            ? "Free Trial"
                            : a.booking_type === "walk_in"
                            ? "Walk-In"
                            : "Class Pack"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                        <div>
                          <span className="text-[10px] uppercase text-muted block">Status</span>
                          <span className="font-semibold capitalize text-text">
                            {String(a.status || "").replace("_", " ")}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-muted block">Credits</span>
                          <span className="font-mono text-text">{a.credits_used || 0}</span>
                        </div>
                      </div>

                      {(a.practice_notes || a.cancellation_reason) && (
                        <p className="text-xs text-muted bg-surface-muted/50 rounded-brand-sm p-2">
                          {a.cancellation_reason || a.practice_notes}
                        </p>
                      )}

                      <div>
                        {a.status === "confirmed" || a.status === "no_show" ? (
                          <button
                            type="button"
                            disabled={checkingInId === a.booking_id}
                            onClick={() => handleCheckIn(a.booking_id)}
                            className="min-h-[44px] w-full px-4 py-2 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-md text-xs font-semibold transition-colors duration-fast shadow-brand-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <Check className="w-4 h-4" />
                            {checkingInId === a.booking_id ? "Checking in..." : "Check In Attendee"}
                          </button>
                        ) : a.can_override_refund ? (
                          <button
                            type="button"
                            onClick={() => handleOpenOverride(a)}
                            className="min-h-[44px] w-full px-4 py-2 bg-accent-soft hover:bg-accent-soft/80 border border-accent/30 text-accent rounded-brand-md text-xs font-semibold transition-colors duration-fast inline-flex items-center justify-center gap-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-accent" /> Override &amp; Refund
                          </button>
                        ) : (
                          <span className="text-xs text-muted">
                            {a.status === "attended"
                              ? "Checked In"
                              : a.status === "refund_overridden"
                              ? "Credit Restored"
                              : "Cancelled"}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table View (>= 768px) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border-subtle bg-surface-muted/50 text-[10px] font-mono uppercase tracking-wider text-muted">
                        <th className="py-3 px-4">Attendee</th>
                        <th className="py-3 px-4">Pass Type</th>
                        <th className="py-3 px-4">Contact</th>
                        <th className="py-3 px-4">Notes / Reason</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle text-xs">
                      {filteredAttendees.map((a: any) => (
                        <tr key={a.booking_id} className="hover:bg-surface-muted/40 transition">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-text">{a.display_name}</div>
                            <div className="text-[10px] text-muted font-mono">
                              {a.booking_id.slice(0, 8)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-brand-pill text-[10px] font-semibold uppercase ${
                                a.booking_type === "free_trial"
                                  ? "bg-secondary-soft text-secondary"
                                  : a.booking_type === "walk_in"
                                  ? "bg-accent-soft text-accent"
                                  : "bg-success-soft text-success"
                              }`}
                            >
                              {a.booking_type === "free_trial"
                                ? "Free Trial"
                                : a.booking_type === "walk_in"
                                ? "Walk-In"
                                : "Class Pack"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-muted text-[11px]">
                            {isTrainerScoped ? (
                              <span className="italic text-muted">Protected</span>
                            ) : (
                              <>
                                <div className="text-text">{a.email || "—"}</div>
                                {a.phone && (
                                  <div className="text-[10px] text-muted font-mono">
                                    {a.phone}
                                  </div>
                                )}
                              </>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-muted text-[11px] max-w-xs truncate">
                            {a.cancellation_reason || a.practice_notes || "—"}
                          </td>
                          <td className="py-3.5 px-4">
                            {a.status === "attended" ? (
                              <span className="inline-flex items-center gap-1 text-success font-semibold text-[11px]">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Attended
                              </span>
                            ) : a.status === "confirmed" ? (
                              <span className="inline-flex items-center gap-1 text-accent font-semibold text-[11px]">
                                <Clock className="w-3.5 h-3.5" /> Booked
                              </span>
                            ) : a.status === "refund_overridden" ? (
                              <span className="inline-flex items-center gap-1 text-secondary font-semibold text-[11px]">
                                <RotateCcw className="w-3.5 h-3.5" /> Refund Overridden
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-error font-semibold text-[11px]">
                                <AlertCircle className="w-3.5 h-3.5" /> Cancelled
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            {a.status === "confirmed" || a.status === "no_show" ? (
                              <button
                                type="button"
                                disabled={checkingInId === a.booking_id}
                                onClick={() => handleCheckIn(a.booking_id)}
                                className="px-3 py-1.5 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-sm text-xs font-semibold transition shadow-brand-sm inline-flex items-center gap-1.5 disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" /> Check In
                              </button>
                            ) : a.can_override_refund ? (
                              <button
                                type="button"
                                onClick={() => handleOpenOverride(a)}
                                className="px-2.5 py-1 bg-accent-soft hover:bg-accent-soft/80 border border-accent/30 text-accent rounded-brand-sm text-xs font-semibold transition inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3 text-accent" /> Override &amp; Refund
                              </button>
                            ) : (
                              <span className="text-[11px] text-muted">
                                {a.status === "attended"
                                  ? "Checked In"
                                  : a.status === "refund_overridden"
                                  ? "Credit Restored"
                                  : "—"}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Manual Walk-In Booking Modal */}
      {walkInModal.isOpen && activeSession && (
        <div className="fixed inset-0 z-modal bg-surface-dark/50 backdrop-blur-[2px] flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-surface rounded-brand-xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6 shadow-brand-lg border border-border-subtle space-y-4 studio-pop-in">
            <div className="flex items-start justify-between">
              <div>
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-brand-pill text-[10px] font-bold uppercase bg-surface-muted text-text mb-2">
                  Front Desk Walk-In
                </div>
                <h3 className="text-lg font-heading font-bold text-text">
                  Add Walk-In Booking
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  {activeSession.title} ({activeSession.booked_count}/{activeSession.capacity} booked)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWalkInModal((prev) => ({ ...prev, isOpen: false }))}
                className="p-1.5 rounded-brand-sm text-muted hover:text-text hover:bg-surface-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {walkInModal.error && (
              <div className="p-3 rounded-brand-md bg-error-soft border border-error/30 text-error text-xs">
                {walkInModal.error}
              </div>
            )}

            <form onSubmit={handleSubmitWalkIn} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-text">Select Member *</label>
                {walkInModal.loadingMembers ? (
                  <p className="text-muted py-2">Loading members...</p>
                ) : (
                  <select
                    required
                    value={walkInModal.userId}
                    onChange={(e) =>
                      setWalkInModal((prev) => ({ ...prev, userId: e.target.value }))
                    }
                    className="min-h-[44px] w-full p-2.5 border border-border rounded-brand-md bg-surface text-text text-sm md:text-xs"
                  >
                    {walkInModal.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.display_name} ({m.total_credits_remaining ?? 0} credits)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-text">Payment Mode *</label>
                <select
                  value={walkInModal.paymentMode}
                  onChange={(e) =>
                    setWalkInModal((prev) => ({
                      ...prev,
                      paymentMode: e.target.value as any,
                    }))
                  }
                  className="min-h-[44px] w-full p-2.5 border border-border rounded-brand-md bg-surface text-text text-sm md:text-xs"
                >
                  <option value="pack_credit">Deduct 1 Class Pack Credit</option>
                  <option value="cash_drop_in">Cash / Counter Drop-In</option>
                  <option value="complimentary">Complimentary Guest Pass</option>
                </select>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-text">
                <input
                  type="checkbox"
                  checked={walkInModal.autoCheckIn}
                  onChange={(e) =>
                    setWalkInModal((prev) => ({ ...prev, autoCheckIn: e.target.checked }))
                  }
                  className="rounded-brand-xs text-primary focus:ring-primary"
                />
                <span>Check attendee in immediately</span>
              </label>

              <div className="space-y-1">
                <label className="font-semibold text-text">Front Desk Notes (optional)</label>
                <input
                  type="text"
                  placeholder="e.g., Paid ₹700 cash at reception"
                  value={walkInModal.notes}
                  onChange={(e) =>
                    setWalkInModal((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  className="min-h-[44px] w-full px-3 py-2 border border-border rounded-brand-md bg-surface text-text text-sm md:text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setWalkInModal((prev) => ({ ...prev, isOpen: false }))}
                  disabled={walkInModal.submitting}
                  className="min-h-[44px] px-4 py-2 border border-border text-text rounded-brand-md text-xs font-semibold hover:bg-surface-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={walkInModal.submitting || walkInModal.loadingMembers}
                  className="min-h-[44px] px-4 py-2 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-md text-xs font-semibold disabled:opacity-50"
                >
                  {walkInModal.submitting ? "Booking..." : "Confirm Walk-In"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Override Late Cancellation Modal */}
      {overrideModal.isOpen && canManageOverrides && (
        <div className="fixed inset-0 z-modal bg-surface-dark/50 backdrop-blur-[2px] flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-surface rounded-brand-xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6 shadow-brand-lg border border-border-subtle space-y-4 studio-pop-in">
            <div>
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-brand-pill text-[10px] font-bold uppercase bg-accent-soft text-accent mb-2">
                Policy Exception Override
              </div>
              <h3 className="text-lg font-heading font-bold text-text">
                Override Late Cancellation Refund
              </h3>
              <p className="text-xs text-muted mt-1">
                Member: <strong>{overrideModal.booking?.display_name}</strong>
              </p>
            </div>

            <div className="bg-accent-soft border border-accent/30 rounded-brand-md p-3 text-xs text-text space-y-1">
              <p className="font-semibold">12-Hour Cancellation Rule Exception</p>
              <p className="text-[11px] text-muted">
                Restores the forfeited credit to the member&apos;s pack ledger and writes an immutable record in the studio audit log.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-text">
                Mandatory Override Reason *
              </label>
              <textarea
                rows={3}
                placeholder="e.g., Medical certificate submitted; approved by studio manager..."
                value={overrideModal.reason}
                onChange={(e) =>
                  setOverrideModal((prev) => ({ ...prev, reason: e.target.value }))
                }
                className="w-full p-3 border border-border rounded-brand-md bg-surface text-text text-sm md:text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
              />
              {overrideModal.error && (
                <p className="text-[11px] text-error">{overrideModal.error}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  setOverrideModal({
                    isOpen: false,
                    booking: null,
                    reason: "",
                    submitting: false,
                    error: null,
                  })
                }
                disabled={overrideModal.submitting}
                className="min-h-[44px] px-4 py-2 border border-border text-text rounded-brand-md text-xs font-semibold hover:bg-surface-muted transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitOverride}
                disabled={overrideModal.submitting}
                className="min-h-[44px] px-4 py-2 bg-accent hover:bg-accent-hover text-primary-foreground rounded-brand-md text-xs font-semibold transition flex items-center gap-1.5 shadow-brand-sm disabled:opacity-50"
              >
                {overrideModal.submitting ? "Restoring..." : "Confirm & Restore Credit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
