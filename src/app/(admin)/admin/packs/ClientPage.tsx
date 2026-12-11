"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Layers,
  Plus,
  Edit2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  AlertTriangle,
  X,
  ArrowLeft,
  Sparkles,
  IndianRupee,
  Clock,
  Calendar,
} from "lucide-react";

interface PackType {
  id: string;
  name: string;
  description: string | null;
  price_inr: number;
  credits: number;
  validity_days: number;
  active: boolean;
  display_order: number;
}

interface AdminPacksPageProps {
  callerRole?: string;
  callerRoles?: string[];
}

export default function AdminPacksPage({
  callerRole = "front_desk",
  callerRoles = [],
}: AdminPacksPageProps) {
  const effectiveRoles = callerRoles.length > 0 ? callerRoles : [callerRole];
  const isManagement = effectiveRoles.some((r) =>
    ["owner", "admin", "manager"].includes(r)
  );
  const canEditPackTiers = effectiveRoles.some((r) =>
    ["owner", "admin"].includes(r)
  );

  const [packs, setPacks] = useState<PackType[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editingPack, setEditingPack] = useState<PackType | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const [activeTab, setActiveTab] = useState<"tiers" | "adjust" | "audit">("tiers");
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Manual Credit Adjustment state (real member UUIDs from Postgres)
  const [adjustmentForm, setAdjustmentForm] = useState({
    member_id: "",
    credit_delta: 1,
    reason: "",
    submitting: false,
    message: null as string | null,
    error: null as string | null,
  });

  // Form fields
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    price_inr: 5000,
    credits: 10,
    validity_days: 60,
    active: true,
    display_order: 1,
  });

  const loadPacks = async () => {
    try {
      const res = await fetch("/api/admin/packs");
      const data = await res.json();
      if (data.packs) {
        setPacks(data.packs);
      }
    } catch (err) {
      console.error("Failed to load packs", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPacks();
  }, []);

  const openCreateModal = () => {
    setFormData({
      name: "",
      description: "",
      price_inr: 3000,
      credits: 5,
      validity_days: 45,
      active: true,
      display_order: packs.length + 1,
    });
    setIsCreating(true);
    setEditingPack(null);
  };

  const openEditModal = (pack: PackType) => {
    setFormData({
      name: pack.name,
      description: pack.description || "",
      price_inr: pack.price_inr,
      credits: pack.credits,
      validity_days: pack.validity_days,
      active: pack.active,
      display_order: pack.display_order,
    });
    setEditingPack(pack);
    setIsCreating(false);
  };

  const handleSavePack = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      if (isCreating) {
        const res = await fetch("/api/admin/packs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formData),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to create pack");
        setFeedback({ text: "Pack tier created successfully!", isError: false });
      } else if (editingPack) {
        const res = await fetch("/api/admin/packs", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editingPack.id, ...formData }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to update pack");
        setFeedback({ text: "Pack updated successfully!", isError: false });
      }

      setIsCreating(false);
      setEditingPack(null);
      loadPacks();
    } catch (err: any) {
      setFeedback({ text: err.message || "Operation failed", isError: true });
    } finally {
      setSaving(false);
    }
  };

  const togglePackStatus = async (pack: PackType) => {
    try {
      const newActive = !pack.active;
      setPacks((prev) =>
        prev.map((p) => (p.id === pack.id ? { ...p, active: newActive } : p))
      );

      await fetch("/api/admin/packs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pack.id, active: newActive }),
      });
    } catch (err) {
      console.error("Failed to toggle pack status", err);
      loadPacks();
    }
  };

  const loadMembers = async () => {
    setLoadingMembers(true);
    try {
      const res = await fetch("/api/admin/members");
      const data = await res.json();
      if (data.success && Array.isArray(data.members)) {
        setMembers(data.members);
        setAdjustmentForm((prev) => ({
          ...prev,
          member_id:
            prev.member_id && data.members.some((m: any) => m.id === prev.member_id)
              ? prev.member_id
              : data.members[0]?.id || "",
        }));
      }
    } catch (err) {
      console.error("Failed to load members", err);
    } finally {
      setLoadingMembers(false);
    }
  };

  const loadAuditReport = async () => {
    if (!isManagement) return;
    setLoadingAudit(true);
    try {
      const res = await fetch("/api/admin/packs/audit-report");
      const data = await res.json();
      if (data.audit_records) {
        setAuditLogs(data.audit_records);
      }
    } catch (err) {
      console.error("Failed to load audit report", err);
    } finally {
      setLoadingAudit(false);
    }
  };

  useEffect(() => {
    if (activeTab === "adjust") {
      loadMembers();
    } else if (activeTab === "audit" && isManagement) {
      loadAuditReport();
    }
  }, [activeTab, isManagement]);

  const handleCreditAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjustmentForm((prev) => ({ ...prev, submitting: true, error: null, message: null }));

    try {
      const res = await fetch("/api/admin/packs/adjust-credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          member_id: adjustmentForm.member_id,
          credit_delta: adjustmentForm.credit_delta,
          reason: adjustmentForm.reason,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to adjust credits");
      }

      setAdjustmentForm((prev) => ({
        ...prev,
        submitting: false,
        reason: "",
        message: data.message,
      }));
      loadMembers();
    } catch (err: any) {
      setAdjustmentForm((prev) => ({
        ...prev,
        submitting: false,
        error: err.message || "Failed to adjust credits",
      }));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border-subtle">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted mb-1">
            <Link href="/admin" className="hover:text-text transition">
              PMS Overview
            </Link>
            <span>/</span>
            <span className="text-text font-medium">Class Packs</span>
          </div>
          <h1 className="text-3xl font-heading text-text">
            Class Packs &amp; Credits Pricing
          </h1>
          <p className="text-xs text-muted font-light mt-1">
            Packs create immutable credit ledgers upon purchase. Pricing tiers and member credits sync directly with Postgres.
          </p>
        </div>

        {activeTab === "tiers" && canEditPackTiers && (
          <button
            onClick={openCreateModal}
            className="min-h-[44px] px-5 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-md text-xs font-semibold uppercase tracking-wider transition flex items-center gap-2 shadow-brand-sm"
          >
            <Plus className="w-4 h-4" /> Create New Pack
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border-subtle pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab("tiers")}
          className={`min-h-[44px] px-4 py-2 rounded-brand-md text-xs font-semibold transition shrink-0 ${
            activeTab === "tiers"
              ? "bg-primary text-primary-foreground shadow-brand-sm"
              : "text-muted hover:bg-surface-muted hover:text-text"
          }`}
        >
          Class Pack Pricing Tiers
        </button>
        <button
          onClick={() => setActiveTab("adjust")}
          className={`min-h-[44px] px-4 py-2 rounded-brand-md text-xs font-semibold transition shrink-0 ${
            activeTab === "adjust"
              ? "bg-accent text-primary-foreground shadow-brand-sm font-bold"
              : "text-muted hover:bg-surface-muted hover:text-text"
          }`}
        >
          Manual Credit Adjustment Tool
        </button>
        {isManagement && (
          <button
            onClick={() => setActiveTab("audit")}
            className={`min-h-[44px] px-4 py-2 rounded-brand-md text-xs font-semibold transition shrink-0 ${
              activeTab === "audit"
                ? "bg-primary text-primary-foreground shadow-brand-sm"
                : "text-muted hover:bg-surface-muted hover:text-text"
            }`}
          >
            Owner Overrides &amp; Adjustments Audit
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-brand-md text-xs flex items-center gap-2 border ${
            feedback.isError
              ? "bg-error-soft text-error border-error/30"
              : "bg-success-soft text-success border-success/30"
          }`}
        >
          {feedback.isError ? (
            <AlertCircle className="w-4 h-4 text-error shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: Packs Table / List */}
      {activeTab === "tiers" && (
        <div className="bg-surface rounded-brand-lg border border-border-subtle shadow-brand-sm overflow-hidden">
          {loading ? (
            <div className="p-12 text-center">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              <p className="mt-2 text-xs text-muted font-light">Loading class packs...</p>
            </div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {packs.map((pack) => (
                <div
                  key={pack.id}
                  className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-surface-muted/40 transition"
                >
                  <div className="space-y-1 max-w-lg">
                    <div className="flex items-center gap-3">
                      <h3 className="text-base font-heading font-medium text-text">
                        {pack.name}
                      </h3>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-brand-pill font-semibold uppercase tracking-wider ${
                          pack.active
                            ? "bg-success-soft text-success border border-success/30"
                            : "bg-surface-muted text-muted border border-border-subtle"
                        }`}
                      >
                        {pack.active ? "Active on Website" : "Inactive / Hidden"}
                      </span>
                    </div>
                    <p className="text-xs text-muted font-light leading-relaxed">
                      {pack.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted pt-2">
                      <span className="flex items-center gap-1 font-semibold text-text">
                        ₹{pack.price_inr}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1 text-accent">
                        <Layers className="w-3.5 h-3.5" /> {pack.credits} Credits
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1 text-muted">
                        <Clock className="w-3.5 h-3.5" /> {pack.validity_days} Days Validity
                      </span>
                    </div>
                  </div>

                  {canEditPackTiers && (
                    <div className="flex items-center gap-3 self-end sm:self-center">
                      <button
                        onClick={() => togglePackStatus(pack)}
                        className={`min-h-[44px] px-3 py-1.5 rounded-brand-sm text-xs font-medium border transition ${
                          pack.active
                            ? "bg-surface border-border-subtle text-text hover:bg-surface-muted"
                            : "bg-success-soft border-success/30 text-success hover:bg-success-soft/80"
                        }`}
                      >
                        {pack.active ? "Deactivate" : "Activate"}
                      </button>

                      <button
                        onClick={() => openEditModal(pack)}
                        className="min-h-[44px] min-w-[44px] p-2 border border-border-subtle hover:border-primary rounded-brand-sm text-muted hover:text-text transition inline-flex items-center justify-center"
                        title="Edit Pack Tier"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Manual Credit Adjustment Tool (Online-Only, Server-Enforced Role Cap) */}
      {activeTab === "adjust" && (
        <div className="bg-surface rounded-brand-lg border border-border-subtle shadow-brand-sm p-6 max-w-2xl mx-auto space-y-6">
          <div>
            <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-brand-pill text-[10px] font-bold uppercase bg-accent-soft text-accent mb-2">
              Staff Credit Adjustment • Verified Role: {callerRole.replace("_", " ")}
            </div>
            <h2 className="text-xl font-heading font-bold text-text">
              Manual Member Credit Ledger Adjustment
            </h2>
            <p className="text-xs text-muted mt-1">
              Directly adjust a member&apos;s Postgres pack credits. Front desk adjustments are server-enforced at ±2 cumulative credits per member per IST calendar day; Managers and Owners are uncapped. Every adjustment writes to the immutable credit ledger and audit log.
            </p>
          </div>

          {!isManagement && (
            <div className="p-3 bg-accent-soft border border-accent/30 text-text text-xs rounded-brand-md">
              Front desk cap active: cumulative adjustments exceeding ±2 credits per member today require Manager or Owner authorization.
            </div>
          )}

          {adjustmentForm.message && (
            <div className="p-3 bg-success-soft border border-success/30 text-success text-xs rounded-brand-md flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
              <span>{adjustmentForm.message}</span>
            </div>
          )}

          {adjustmentForm.error && (
            <div className="p-3 bg-error-soft border border-error/30 text-error text-xs rounded-brand-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-error shrink-0" />
              <span>{adjustmentForm.error}</span>
            </div>
          )}

          <form onSubmit={handleCreditAdjustment} className="space-y-4 text-xs">
            {/* Member Selection (Real Postgres Members) */}
            <div className="space-y-1">
              <label className="font-semibold text-text">Select Member *</label>
              {loadingMembers ? (
                <p className="text-muted py-2">Loading members from database...</p>
              ) : (
                <select
                  required
                  value={adjustmentForm.member_id}
                  onChange={(e) =>
                    setAdjustmentForm((prev) => ({
                      ...prev,
                      member_id: e.target.value,
                    }))
                  }
                  className="min-h-[44px] w-full p-2.5 border border-border rounded-brand-md bg-surface text-text text-sm md:text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.display_name} ({m.total_credits_remaining ?? 0} credits remaining)
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Credit Delta */}
            <div className="space-y-1">
              <label className="font-semibold text-text">Credit Delta (Amount to Add/Deduct) *</label>
              <input
                type="number"
                required
                value={adjustmentForm.credit_delta}
                onChange={(e) =>
                  setAdjustmentForm((prev) => ({
                    ...prev,
                    credit_delta: parseInt(e.target.value, 10) || 0,
                  }))
                }
                className="min-h-[44px] w-full p-2.5 border border-border rounded-brand-md bg-surface text-text font-mono text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
              <span className="text-[11px] text-muted">
                Use positive numbers to add credits (+1, +2), or negative to deduct (-1, -2).
              </span>
            </div>

            {/* Mandatory Reason */}
            <div className="space-y-1">
              <label className="font-semibold text-text">
                Mandatory Adjustment Reason * (Min 5 chars)
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                placeholder="e.g., Extended validity due to doctor's note; goodwill compensation..."
                value={adjustmentForm.reason}
                onChange={(e) =>
                  setAdjustmentForm((prev) => ({ ...prev, reason: e.target.value }))
                }
                className="w-full p-2.5 border border-border rounded-brand-md bg-surface text-text text-sm md:text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>

            <button
              type="submit"
              disabled={adjustmentForm.submitting || loadingMembers || !adjustmentForm.member_id}
              className="min-h-[44px] w-full py-2.5 bg-accent hover:bg-accent-hover font-bold text-primary-foreground rounded-brand-md transition shadow-brand-sm disabled:opacity-50"
            >
              {adjustmentForm.submitting ? "Committing Ledger Entry..." : "Submit Credit Adjustment"}
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: Owner Overrides & Adjustments Audit Report */}
      {activeTab === "audit" && isManagement && (
        <div className="bg-surface rounded-brand-lg border border-border-subtle shadow-brand-sm overflow-hidden space-y-4">
          <div className="p-5 border-b border-border-subtle flex items-center justify-between bg-surface-muted/40">
            <div>
              <h2 className="font-heading text-base font-bold text-text">
                Owner Audit: Staff Overrides &amp; Credit Adjustments
              </h2>
              <p className="text-xs text-muted">
                Live Postgres history of manual credit ledger adjustments and late cancellation overrides.
              </p>
            </div>
            <button
              onClick={loadAuditReport}
              className="min-h-[44px] px-3 py-1.5 border border-border rounded-brand-sm text-xs font-semibold text-text hover:bg-surface-muted"
            >
              Refresh Audit
            </button>
          </div>

          {loadingAudit ? (
            <div className="p-10 text-center text-xs text-muted">
              Loading audit records...
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="p-10 text-center text-xs text-muted">
              No manual credit adjustments or late-cancel overrides recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-muted/50 text-[10px] font-mono uppercase tracking-wider text-muted">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Staff Actor &amp; Role</th>
                    <th className="py-3 px-4">Member</th>
                    <th className="py-3 px-4">Adjustment Delta</th>
                    <th className="py-3 px-4">Balance After</th>
                    <th className="py-3 px-4">Mandatory Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {auditLogs.map((log: any) => (
                    <tr key={log.id} className="hover:bg-surface-muted/40 transition">
                      <td className="py-3.5 px-4 font-mono text-[11px] text-muted">
                        {new Date(log.timestamp).toLocaleString("en-IN", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-text">{log.staff_actor}</div>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded-brand-xs bg-surface-muted text-muted">
                          {log.staff_role}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-text">
                        <div className="flex items-center gap-1.5">
                          <span>{log.member_name}</span>
                          {log.is_repeat && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-brand-xs text-[10px] font-bold uppercase bg-accent-soft text-accent border border-accent/30"
                              title={log.repeat_warning}
                            >
                              <AlertTriangle className="w-3 h-3 text-accent" />
                              Repeat ({log.repeat_count}x)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`font-mono font-bold text-xs ${
                            String(log.delta).startsWith("+") ? "text-success" : "text-error"
                          }`}
                        >
                          {log.delta} credits
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-text font-semibold">
                        {log.balance_after}
                      </td>
                      <td className="py-3.5 px-4 text-muted italic text-[11px] max-w-sm">
                        &ldquo;{log.reason}&rdquo;
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {(isCreating || editingPack) && (
        <div className="fixed inset-0 z-modal bg-surface-dark/65 backdrop-blur-[2px] flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-surface rounded-brand-xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-6 md:p-8 relative shadow-brand-lg border border-border-subtle studio-pop-in">
            <button
              onClick={() => {
                setIsCreating(false);
                setEditingPack(null);
              }}
              className="absolute top-5 right-5 text-muted hover:text-text p-1"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1 mb-6">
              <span className="text-[10px] uppercase font-semibold tracking-wider text-primary">
                Pack Configuration
              </span>
              <h2 className="text-2xl font-heading text-text">
                {isCreating ? "Create Class Pack Tier" : "Edit Pack Tier"}
              </h2>
            </div>

            <form onSubmit={handleSavePack} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-text mb-1">
                  Pack Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 10-Class Practice Pack"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-xs bg-surface-muted/40 border border-border rounded-brand-md text-text focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-text mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  placeholder="Explains who this pack is for..."
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  className="w-full px-3.5 py-2 text-xs bg-surface-muted/40 border border-border rounded-brand-md text-text focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-text mb-1">
                    Price (₹ INR) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={formData.price_inr}
                    onChange={(e) =>
                      setFormData({ ...formData, price_inr: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2.5 text-xs bg-surface-muted/40 border border-border rounded-brand-md text-text focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-text mb-1">
                    Class Credits *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={formData.credits}
                    onChange={(e) =>
                      setFormData({ ...formData, credits: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2.5 text-xs bg-surface-muted/40 border border-border rounded-brand-md text-text focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-text mb-1">
                    Validity (Days) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={formData.validity_days}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        validity_days: Number(e.target.value),
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-xs bg-surface-muted/40 border border-border rounded-brand-md text-text focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-text mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    value={formData.display_order}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        display_order: Number(e.target.value),
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-xs bg-surface-muted/40 border border-border rounded-brand-md text-text focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-text">
                  <input
                    type="checkbox"
                    checked={formData.active}
                    onChange={(e) =>
                      setFormData({ ...formData, active: e.target.checked })
                    }
                    className="rounded-brand-xs text-primary focus:ring-primary"
                  />
                  <span>Active & Sellable on Website</span>
                </label>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreating(false);
                    setEditingPack(null);
                  }}
                  className="px-4 py-2 text-xs text-muted hover:text-text transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-pill text-xs font-semibold uppercase tracking-wider transition shadow-brand-sm"
                >
                  {saving ? "Saving..." : isCreating ? "Create Pack" : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
