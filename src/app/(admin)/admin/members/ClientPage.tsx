"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Users,
  Search,
  Filter,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Layers,
  Calendar,
  IndianRupee,
  Phone,
  Mail,
  ChevronRight,
  X,
  PlusCircle,
  MinusCircle,
  Eye,
  CheckCircle2,
  Clock,
} from "lucide-react";

export default function AdminMembersPage() {
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedMember, setSelectedMember] = useState<any | null>(null);
  const [isTrainerMode, setIsTrainerMode] = useState(false);

  const fetchMembers = () => {
    setLoading(true);
    fetch(`/api/admin/members?search=${encodeURIComponent(search)}&filter=${filter}`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setMembers(res.members);
          setIsTrainerMode(Boolean(res.trainer_privacy_applied));
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchMembers();
  }, [search, filter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border-subtle">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-brand-pill bg-accent-soft text-accent text-[11px] font-semibold uppercase tracking-wider border border-accent/30 mb-2">
            <Users className="w-3.5 h-3.5 text-accent" />
            Members &amp; Studio Community
          </div>
          <h1 className="text-3xl font-heading text-text">
            Members Directory
          </h1>
          <p className="text-xs text-muted font-light mt-1">
            Live member records, pack credit balances, attendance history, trial integrity, and lifetime spend.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-brand-md bg-surface-muted border border-border-subtle text-xs text-text self-start sm:self-auto">
          <ShieldCheck className="w-3.5 h-3.5 text-success" />
          <span className="font-medium">
            {isTrainerMode ? "Trainer Privacy Enforced" : "Verified Staff Access"}
          </span>
        </div>
      </div>

      {isTrainerMode && (
        <div className="p-3.5 bg-accent-soft border border-accent/30 rounded-brand-lg flex items-center gap-3 text-xs text-text">
          <ShieldAlert className="w-4 h-4 text-accent shrink-0" />
          <span>
            <strong>Trainer Privacy Active:</strong> Member personal emails, phone numbers, and financial spend are strictly stripped. Instructors have access to emergency contacts for active classes only.
          </span>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-surface p-4 rounded-brand-lg border border-border-subtle shadow-brand-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-border rounded-brand-md text-xs text-text bg-surface-muted/40 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 overflow-x-auto">
          {[
            { id: "all", label: "All Members" },
            { id: "active_pack", label: "Active Packs" },
            { id: "trial", label: "Free Trial" },
            { id: "flagged", label: "Duplicate Flags" },
            { id: "moderated", label: "Muted / Banned" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-brand-md text-xs font-semibold shrink-0 transition ${
                filter === tab.id
                  ? "bg-primary text-primary-foreground"
                  : "bg-surface-muted text-muted hover:bg-surface-muted/80 hover:text-text"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Members List */}
      <div className="bg-surface rounded-brand-lg border border-border-subtle shadow-brand-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-muted">
            Loading members from database...
          </div>
        ) : members.length === 0 ? (
          <div className="p-10 text-center text-xs text-muted">
            No members match the current search or filter.
          </div>
        ) : (
          <>
            {/* Mobile Card View (< 768px) */}
            <div className="md:hidden divide-y divide-border-subtle">
              {members.map((m) => {
                const primaryPack = m.active_packs?.[0];
                const totalBookings = m.attendance?.total_booked || 0;
                const attended = m.attendance?.attended || 0;
                const attendanceRate =
                  totalBookings > 0 ? Math.round((attended / totalBookings) * 100) : 0;

                return (
                  <div key={m.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-text truncate">
                          {m.display_name}
                        </div>
                        {!isTrainerMode && m.email && (
                          <div className="text-[11px] text-muted truncate">{m.email}</div>
                        )}
                      </div>
                      {primaryPack ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-brand-pill text-[10px] font-bold bg-accent-soft text-accent shrink-0">
                          <Layers className="w-3 h-3" />
                          {primaryPack.credits_remaining} cr
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted shrink-0">No pack</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted">
                      <span>Attendance: {attendanceRate}% ({attended}/{totalBookings})</span>
                      {!isTrainerMode && (
                        <span className="font-mono font-semibold text-text">
                          ₹{(m.lifetime_spend_inr || 0).toLocaleString()}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedMember(m)}
                      className="min-h-[44px] w-full px-3 py-2 bg-surface-muted hover:bg-surface-muted/80 text-text rounded-brand-md text-xs font-semibold transition inline-flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" /> View Member Dossier
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-muted/50 text-[10px] font-mono uppercase tracking-wider text-muted">
                    <th className="py-3 px-4">Member</th>
                    <th className="py-3 px-4">Contact Info</th>
                    <th className="py-3 px-4">Active Pack Credits</th>
                    <th className="py-3 px-4">Attendance Rate</th>
                    <th className="py-3 px-4">Trial Status</th>
                    <th className="py-3 px-4">Lifetime Spend</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {members.map((m) => {
                    const totalBookings = m.attendance?.total_booked || 0;
                    const attended = m.attendance?.attended || 0;
                    const attendanceRate =
                      totalBookings > 0
                        ? Math.round((attended / totalBookings) * 100)
                        : 0;

                    const primaryPack = m.active_packs?.[0];

                    return (
                      <tr key={m.id} className="hover:bg-surface-muted/40 transition">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-text">
                            {m.display_name}
                          </div>
                          <div className="text-[10px] text-muted font-mono">
                            ID: {String(m.id).slice(0, 8)} • Joined {m.date_joined || "—"}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          {isTrainerMode ? (
                            <span className="text-[11px] text-muted italic">
                              Protected (Trainer RLS)
                            </span>
                          ) : (
                            <div className="space-y-0.5 text-[11px]">
                              <div className="text-text font-mono">{m.email || "—"}</div>
                              <div className="text-muted font-mono">{m.phone || "—"}</div>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          {primaryPack ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-brand-pill text-[10px] font-bold bg-accent-soft text-accent">
                                <Layers className="w-3 h-3" />
                                {primaryPack.credits_remaining} Credits Left
                              </span>
                              <div className="text-[10px] text-muted truncate max-w-xs">
                                {primaryPack.name}
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted text-[11px]">No active pack</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-text">
                            {attendanceRate}%
                          </div>
                          <div className="text-[10px] text-muted">
                            {attended}/{totalBookings} attended
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          {m.trial_status === "eligible" ? (
                            <span className="px-2 py-0.5 rounded-brand-pill text-[10px] font-bold bg-secondary-soft text-secondary">
                              Trial Eligible
                            </span>
                          ) : m.trial_status === "flagged_duplicate" ? (
                            <span className="px-2 py-0.5 rounded-brand-pill text-[10px] font-bold bg-error-soft text-error flex items-center gap-1 w-max">
                              <AlertTriangle className="w-3 h-3" /> Flagged Duplicate
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted">Trial Used</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 font-mono font-semibold text-text">
                          {isTrainerMode ? (
                            <span className="text-muted italic font-sans font-normal text-[11px]">
                              —
                            </span>
                          ) : (
                            `₹${(m.lifetime_spend_inr || 0).toLocaleString()}`
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => setSelectedMember(m)}
                            className="px-3 py-1.5 bg-surface-muted hover:bg-surface-muted/80 text-text rounded-brand-sm text-xs font-semibold transition inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" /> Dossier
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Member Dossier Drawer Modal */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 bg-surface-dark/50 backdrop-blur-sm flex justify-end animate-fade-in">
          <div className="w-full max-w-lg bg-surface h-full shadow-brand-lg flex flex-col justify-between border-l border-border-subtle overflow-y-auto">
            <div className="p-6 space-y-6">
              {/* Header */}
              <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-primary font-bold">
                    Member Dossier
                  </span>
                  <h2 className="text-xl font-heading font-bold text-text mt-0.5">
                    {selectedMember.display_name}
                  </h2>
                </div>
                <button
                  onClick={() => setSelectedMember(null)}
                  className="p-1.5 rounded-brand-sm text-muted hover:text-text hover:bg-surface-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Contact Card (Role Guarded) */}
              <div className="bg-surface-muted/50 p-4 rounded-brand-lg border border-border-subtle space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
                  Contact Information
                </span>
                {isTrainerMode ? (
                  <p className="text-xs text-muted italic">
                    Contact details protected under Trainer privacy policy.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-xs text-text">
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-muted" />
                      <span>{selectedMember.email}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-muted" />
                      <span>{selectedMember.phone}</span>
                    </div>
                  </div>
                )}

                {/* Emergency Contact (Always available for instructors / duty of care) */}
                <div className="pt-2 border-t border-border-subtle mt-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-error block">
                    Emergency Contact (Medical / Instructor Duty of Care)
                  </span>
                  <p className="text-xs font-semibold text-text mt-0.5">
                    {selectedMember.emergency_contact?.name || "None on file"}
                  </p>
                  {selectedMember.emergency_contact?.phone && (
                    <p className="text-xs text-muted font-mono">
                      {selectedMember.emergency_contact.phone}
                    </p>
                  )}
                </div>
              </div>

              {/* Active Packs & Credits */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    Class Packs & Ledgers
                  </h3>
                  <Link
                    href="/admin/packs"
                    className="text-xs text-primary font-semibold hover:underline"
                  >
                    Adjust Credits →
                  </Link>
                </div>

                {selectedMember.active_packs?.length > 0 ? (
                  selectedMember.active_packs.map((p: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-4 rounded-brand-md border border-accent/30 bg-accent-soft/60 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-xs text-text">
                          {p.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-brand-pill text-xs font-bold bg-accent-soft text-accent border border-accent/30 font-mono">
                          {p.credits_remaining} Credits
                        </span>
                      </div>
                      {p.expires_at && (
                        <p className="text-[11px] text-muted flex items-center gap-1">
                          <Clock className="w-3 h-3 text-muted" /> Expires on{" "}
                          {new Date(p.expires_at).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-muted italic p-4 bg-surface-muted/50 rounded-brand-md">
                    No active credit packs.
                  </p>
                )}
              </div>

              {/* Attendance Breakdown */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                  Attendance Record
                </h3>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-3 bg-surface-muted/50 rounded-brand-md border border-border-subtle">
                    <div className="text-lg font-bold text-success">
                      {selectedMember.attendance?.attended || 0}
                    </div>
                    <div className="text-[10px] text-muted">Attended</div>
                  </div>
                  <div className="p-3 bg-surface-muted/50 rounded-brand-md border border-border-subtle">
                    <div className="text-lg font-bold text-text">
                      {selectedMember.attendance?.cancelled_in_window || 0}
                    </div>
                    <div className="text-[10px] text-muted">12h Refunded</div>
                  </div>
                  <div className="p-3 bg-surface-muted/50 rounded-brand-md border border-border-subtle">
                    <div className="text-lg font-bold text-error">
                      {selectedMember.attendance?.late_cancelled_no_show || 0}
                    </div>
                    <div className="text-[10px] text-muted">No Show / Late</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-border-subtle bg-surface-muted/50 flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-text">
                {!isTrainerMode && `Lifetime Spend: ₹${(selectedMember.lifetime_spend_inr || 0).toLocaleString()}`}
              </span>
              <button
                onClick={() => setSelectedMember(null)}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-brand-md text-xs font-semibold hover:bg-primary-hover transition"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
