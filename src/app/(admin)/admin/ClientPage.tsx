"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Layers,
  ShieldAlert,
  UserCheck,
  Calendar,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  IndianRupee,
  Boxes,
  AlertTriangle,
  Truck,
  Users,
  Receipt,
} from "lucide-react";

export default function AdminDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/dashboard")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setData(res);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const stats = data?.stats || {
    todayBookings: { total: 0, attended: 0, confirmed: 0, cancelled: 0, capacityPercent: 0 },
    todayRevenue: { taxableNetInr: 0, outputGstInr: 0, grossCashInr: 0, activePacksSoldToday: 0 },
    members: { total: 0, activePackHolders: 0, packRetentionPercent: 0 },
    lowStockIngredientsCount: 0,
  };

  const alerts = data?.alerts || {
    trialDuplicates: [],
    lowStock: [],
    communityReports: [],
  };

  const recentAudit: any[] = data?.recentAudit || [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border-subtle">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-brand-pill bg-accent-soft text-text text-[11px] font-semibold uppercase tracking-wider border border-accent/30 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-accent" />
            Pune Studio & Café PMS
          </div>
          <h1 className="text-3xl font-heading text-text">
            Property Management Overview
          </h1>
          <p className="text-xs text-muted font-light mt-1">
            Core management portal for class packs, community moderation, and trial
            integrity.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/packs"
            className="px-4 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-md text-xs font-semibold uppercase tracking-wider transition flex items-center gap-1.5 shadow-brand-sm"
          >
            <Plus className="w-4 h-4" /> Create Pack
          </Link>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Link
          href="/admin/bookings"
          className="bg-surface p-6 rounded-brand-lg border border-border-subtle shadow-brand-sm hover:shadow-brand-md transition space-y-2 group"
        >
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Today's Sessions Roster</span>
            <Calendar className="w-4 h-4 text-success group-hover:scale-110 transition-transform" />
          </div>
          <div className="text-3xl font-heading font-bold text-text">
            {stats.todayBookings.total} <span className="text-sm font-sans font-normal text-muted">bookings</span>
          </div>
          <p className="text-[11px] text-muted font-medium">
            {stats.todayBookings.attended} attended • {stats.todayBookings.confirmed} upcoming ({stats.todayBookings.capacityPercent}% capacity)
          </p>
        </Link>

        <Link
          href="/admin/financials"
          className="bg-surface p-6 rounded-brand-lg border border-border-subtle shadow-brand-sm hover:shadow-brand-md transition space-y-2 group"
        >
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Today's Net Revenue</span>
            <IndianRupee className="w-4 h-4 text-accent group-hover:scale-110 transition-transform" />
          </div>
          <div className="text-3xl font-heading font-bold text-text">
            ₹{(stats.todayRevenue?.taxableNetInr ?? 0).toLocaleString("en-IN")}
          </div>
          <p className="text-[11px] text-accent font-medium flex items-center justify-between">
            <span>Taxable (excl. GST)</span>
            <span className="text-muted text-[10px]">
              +₹{(stats.todayRevenue?.outputGstInr ?? 0).toLocaleString("en-IN")} GST Liab.
            </span>
          </p>
        </Link>

        <Link
          href="/admin/inventory"
          className="bg-surface p-6 rounded-brand-lg border border-border-subtle shadow-brand-sm hover:shadow-brand-md transition space-y-2 group"
        >
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Low-Stock Alerts</span>
            <Boxes className="w-4 h-4 text-error group-hover:scale-110 transition-transform" />
          </div>
          <div className="text-3xl font-heading font-bold text-error">
            {stats.lowStockIngredientsCount ?? 0}{" "}
            <span className="text-sm font-sans font-normal text-muted">items</span>
          </div>
          <p className="text-[11px] text-error font-medium flex items-center gap-1">
            <AlertCircle className="w-3 h-3" /> Stock ≤ Minimum threshold
          </p>
        </Link>

        <Link
          href="/admin/members"
          className="bg-surface p-6 rounded-brand-lg border border-border-subtle shadow-brand-sm hover:shadow-brand-md transition space-y-2 group"
        >
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Members Hub</span>
            <Users className="w-4 h-4 text-text group-hover:scale-110 transition-transform" />
          </div>
          <div className="text-3xl font-heading font-bold text-text">
            {stats.members?.total ?? 0}{" "}
            <span className="text-sm font-sans font-normal text-muted">members</span>
          </div>
          <p className="text-[11px] text-success font-medium flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> {stats.members?.activePackHolders ?? 0} active pack holder(s) ({stats.members?.packRetentionPercent ?? 0}%)
          </p>
        </Link>
      </div>

      {/* Action Center: High-Priority Operational Alerts */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-accent" />
            <h2 className="text-lg font-heading text-text">
              Operational Action Center
            </h2>
          </div>
          <span className="text-xs text-muted">Items requiring immediate staff decision</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Trial Duplicate Flag Card */}
          <div className="bg-accent-soft/70 border border-accent/30 rounded-brand-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-brand-pill text-[10px] font-bold uppercase tracking-wider bg-accent-soft text-text border border-accent/30">
                Trial Duplicate ({alerts.trialDuplicates.length})
              </span>
              <UserCheck className="w-4 h-4 text-accent" />
            </div>
            {alerts.trialDuplicates.length > 0 ? (
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-text">
                  {alerts.trialDuplicates[0].user_name}
                </div>
                <p className="text-[11px] text-muted font-mono">
                  Matched: {alerts.trialDuplicates[0].matched_existing_user}
                </p>
                <div className="flex items-center gap-2 pt-2">
                  <Link
                    href="/admin/trials"
                    className="px-3 py-1 bg-accent text-primary-foreground rounded-brand-sm text-xs font-semibold hover:bg-accent-hover transition"
                  >
                    Review & Decide
                  </Link>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted">No duplicate trial flags pending.</p>
            )}
          </div>

          {/* Low Stock Alert Card */}
          <div className="bg-error-soft/70 border border-error/30 rounded-brand-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-brand-pill text-[10px] font-bold uppercase tracking-wider bg-error-soft text-error border border-error/30">
                Min Stock Breach ({alerts.lowStock.length})
              </span>
              <Boxes className="w-4 h-4 text-error" />
            </div>
            {alerts.lowStock.length > 0 ? (
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-text">
                  {alerts.lowStock[0].name}
                </div>
                <p className="text-[11px] text-error">
                  Current: {alerts.lowStock[0].current_stock} {alerts.lowStock[0].unit} (Min: {alerts.lowStock[0].minimum_stock_level} {alerts.lowStock[0].unit})
                </p>
                <div className="flex items-center gap-2 pt-2">
                  <Link
                    href="/admin/suppliers"
                    className="px-3 py-1 bg-error text-primary-foreground rounded-brand-sm text-xs font-semibold hover:bg-error-hover transition flex items-center gap-1"
                  >
                    <Truck className="w-3 h-3" /> Create PO
                  </Link>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted">All ingredient levels above minimum.</p>
            )}
          </div>

          {/* Community Flag Card */}
          <div className="bg-surface-muted/40 border border-border-subtle rounded-brand-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-brand-pill text-[10px] font-bold uppercase tracking-wider bg-surface-muted text-text">
                Community Reports ({alerts.communityReports.length})
              </span>
              <ShieldAlert className="w-4 h-4 text-text" />
            </div>
            {alerts.communityReports.length > 0 ? (
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-text">
                  Reported by {alerts.communityReports[0].reporter_display_name}
                </div>
                <p className="text-[11px] text-muted italic truncate">
                  "{alerts.communityReports[0].message_excerpt}"
                </p>
                <div className="flex items-center gap-2 pt-2">
                  <Link
                    href="/admin/moderation"
                    className="px-3 py-1 bg-surface-dark text-primary-foreground rounded-brand-sm text-xs font-semibold hover:bg-primary transition"
                  >
                    1-Click Moderate
                  </Link>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted">Zero flagged messages.</p>
            )}
          </div>
        </div>
      </div>

      {/* Main Section: Quick Actions & Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Quick Actions Column */}
        <div className="lg:col-span-5 space-y-4">
          <h2 className="text-lg font-heading text-text">Quick Administrative Actions</h2>

          <div className="space-y-3">
            <Link
              href="/admin/packs"
              className="p-5 bg-surface rounded-brand-lg border border-border-subtle shadow-brand-sm hover:border-primary transition flex items-center justify-between group"
            >
              <div>
                <h3 className="text-sm font-medium text-text group-hover:text-primary transition">
                  Manage Class Packs & Credits
                </h3>
                <p className="text-xs text-muted font-light mt-0.5">
                  Adjust pricing, credits, or add promotional summer packs
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted group-hover:text-text group-hover:translate-x-1 transition-all" />
            </Link>

            <Link
              href="/admin/moderation"
              className="p-5 bg-surface rounded-brand-lg border border-border-subtle shadow-brand-sm hover:border-primary transition flex items-center justify-between group"
            >
              <div>
                <h3 className="text-sm font-medium text-text group-hover:text-primary transition">
                  Review Chat Moderation Queue
                </h3>
                <p className="text-xs text-muted font-light mt-0.5">
                  1-Click delete offending messages or mute abusive accounts
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted group-hover:text-text group-hover:translate-x-1 transition-all" />
            </Link>

            <Link
              href="/admin/trials"
              className="p-5 bg-surface rounded-brand-lg border border-border-subtle shadow-brand-sm hover:border-primary transition flex items-center justify-between group"
            >
              <div>
                <h3 className="text-sm font-medium text-text group-hover:text-primary transition">
                  Audit Free Trial Duplicates
                </h3>
                <p className="text-xs text-muted font-light mt-0.5">
                  Inspect phone hash collisions and override or revoke bookings
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted group-hover:text-text group-hover:translate-x-1 transition-all" />
            </Link>
          </div>
        </div>

        {/* Audit Log Activity Column */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-heading text-text">
              Live Immutable Audit Log
            </h2>
            <span className="text-[11px] text-muted flex items-center gap-1 font-light">
              <Clock className="w-3.5 h-3.5" /> Append-only database ledger
            </span>
          </div>

          <div className="bg-surface rounded-brand-lg border border-border-subtle shadow-brand-sm divide-y divide-border-subtle overflow-hidden">
            {recentAudit.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted">
                No audit events recorded yet. Staff actions will appear here in real time.
              </div>
            ) : (
              recentAudit.map((log, idx) => (
                <div key={log.id || idx} className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-text uppercase">
                        {log.action}
                      </span>
                      <span className="text-[11px] text-muted">•</span>
                      <span className="text-xs text-muted">{log.actor}</span>
                    </div>
                    <p className="text-xs text-muted font-light">{log.details}</p>
                  </div>
                  <span className="text-[11px] text-muted font-light whitespace-nowrap">
                    {log.created_at
                      ? new Date(log.created_at).toLocaleString("en-IN", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : ""}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
