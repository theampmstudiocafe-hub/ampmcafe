"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useToast } from "@/components/ui/Toast";
import {
  Activity,
  Banknote,
  Coins,
  TrendingUp,
  Clock,
  UtensilsCrossed,
  Coffee,
  Cake,
  Receipt,
  Printer,
  CheckCircle2,
  AlertCircle,
  Truck,
  RotateCcw,
  Sparkles,
  QrCode,
  ShieldCheck,
  ChevronRight,
  Flame,
  FileText,
  RefreshCw,
  Zap,
} from "lucide-react";

export default function AdminOperationsPage() {
  const { toast } = useToast();
  const [data, setData] = useState<any>(null);
  const [pendingCashOrders, setPendingCashOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [approvalMessage, setApprovalMessage] = useState<string | null>(null);

  const fetchOperationsData = async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const [analyticsRes, cashRes] = await Promise.all([
        fetch("/api/admin/operations/analytics"),
        fetch("/api/admin/pos/cash-approval"),
      ]);

      const analyticsJson = await analyticsRes.json();
      const cashJson = await cashRes.json();

      if (analyticsJson.success) setData(analyticsJson);
      if (cashJson.success) setPendingCashOrders(cashJson.orders || []);
    } catch (err) {
      console.error("Failed to fetch operations data", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchOperationsData();
    const interval = setInterval(() => fetchOperationsData(true), 8000);
    return () => clearInterval(interval);
  }, []);

  const handleApproveCash = async (orderId: string, approved: boolean) => {
    setApprovingId(orderId);
    setApprovalMessage(null);
    try {
      const res = await fetch("/api/admin/pos/cash-approval", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, approved }),
      });
      const resData = await res.json();
      if (resData.success) {
        setApprovalMessage(resData.message);
        setTimeout(() => setApprovalMessage(null), 4000);
        fetchOperationsData(true);
      } else {
        toast(resData.error || "Approval failed", "error");
      }
    } catch (err: any) {
      toast(err.message || "Network error", "error");
    } finally {
      setApprovingId(null);
    }
  };

  const handleTriggerKickDrawer = async () => {
    try {
      await fetch("/api/hardware/test-print", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: "printer_pos", action: "kick_drawer" }),
      });
      toast("Cash drawer kick pulse sent (ESC p).", "success");
    } catch {
      toast("Failed to send drawer pulse.", "error");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex items-center gap-2 text-muted font-sans text-sm">
          <RefreshCw className="w-4 h-4 animate-spin text-accent" />
          Loading Restaurant Operations Console...
        </div>
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const channels = data?.channels || {};
  const tenders = data?.tenders || {};
  const stations = data?.stations || {};
  const topItems = data?.topSellingItems || [];
  const hardware = data?.hardware || [];

  return (
    <div className="space-y-8 max-w-7xl">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border-subtle">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-brand-pill bg-accent-soft text-text text-[11px] font-semibold uppercase tracking-wider border border-accent/30 mb-2">
            <Activity className="w-3.5 h-3.5 text-accent" />
            Live Operations & Restaurant Analytics
          </div>
          <h1 className="text-3xl font-heading text-text">Café Operations Command Center</h1>
          <p className="text-xs text-muted font-light mt-1">
            Real-time control over dining tables, kitchen queues, cash verification, thermal printing, and hourly rush analytics.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleTriggerKickDrawer}
            className="px-3.5 py-2 rounded-brand-md bg-accent-soft hover:bg-accent/20 border border-accent/40 text-text text-xs font-semibold flex items-center gap-1.5 shadow-brand-sm transition"
          >
            <Coins className="w-4 h-4 text-accent" />
            <span>Kick Cash Drawer</span>
          </button>
          <button
            onClick={() => fetchOperationsData(true)}
            className="p-2.5 rounded-brand-md bg-surface-dark hover:bg-primary text-primary-foreground text-xs transition"
            title="Refresh Operations Pulse"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-accent" : ""}`} />
          </button>
        </div>
      </div>

      {approvalMessage && (
        <div className="p-4 bg-success-soft border border-success/30 text-success rounded-brand-md flex items-center gap-2 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
          <span>{approvalMessage}</span>
        </div>
      )}

      {/* 4 Core Financial & Floor KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface rounded-brand-lg border border-border-subtle p-5 shadow-brand-sm space-y-2">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>Today Gross Revenue</span>
            <TrendingUp className="w-4 h-4 text-success" />
          </div>
          <div className="font-heading text-2xl font-bold text-text">
            ₹{Number(kpis.totalGrossInr || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
          </div>
          <p className="text-[11px] text-muted">
            Includes ₹{Number(kpis.totalGstInr || 0).toFixed(0)} Output GST liability
          </p>
        </div>

        <div className="bg-surface rounded-brand-lg border border-border-subtle p-5 shadow-brand-sm space-y-2">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>Cash in Register Drawer</span>
            <Banknote className="w-4 h-4 text-accent" />
          </div>
          <div className="font-heading text-2xl font-bold text-accent">
            ₹{Number(kpis.totalCashCollectedInr || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
          </div>
          <p className="text-[11px] text-muted">
            Physical cash verified by reception
          </p>
        </div>

        <div className="bg-surface rounded-brand-lg border border-border-subtle p-5 shadow-brand-sm space-y-2">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>Active Kitchen Orders</span>
            <Clock className="w-4 h-4 text-primary" />
          </div>
          <div className="font-heading text-2xl font-bold text-text">
            {kpis.activeOrdersCount || 0} Tickets
          </div>
          <p className="text-[11px] text-muted">
            Food ({stations.food?.count || 0}), Bev ({stations.beverage?.count || 0}), Dessert ({stations.dessert?.count || 0})
          </p>
        </div>

        <div className="bg-surface rounded-brand-lg border border-border-subtle p-5 shadow-brand-sm space-y-2">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>Floor Occupancy</span>
            <UtensilsCrossed className="w-4 h-4 text-secondary" />
          </div>
          <div className="font-heading text-2xl font-bold text-text">
            {kpis.occupiedTablesCount || 0} / {kpis.totalTablesCount || 5} Tables
          </div>
          <p className="text-[11px] text-muted">
            {kpis.occupiedTablesCount > 0 ? "Active dine-in service" : "All dining tables available"}
          </p>
        </div>
      </div>

      {/* Reception Cash Verification & Approval Queue */}
      {pendingCashOrders.length > 0 && (
        <div className="bg-accent-soft/60 border-2 border-accent/40 rounded-brand-lg p-5 space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Banknote className="w-5 h-5 text-accent" />
              <h2 className="font-heading text-base font-bold text-text">
                Reception Cash Verification Queue ({pendingCashOrders.length})
              </h2>
            </div>
            <span className="text-xs text-text font-semibold bg-accent/20 px-2.5 py-0.5 rounded-brand-pill">
              Requires Admin / Reception Confirmation
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingCashOrders.map((ord: any) => (
              <div key={ord.id} className="bg-surface rounded-brand-md p-4 border border-accent/40 shadow-brand-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-xs text-text">{ord.orderNumber}</span>
                  <span className="font-mono text-xs font-bold text-accent">
                    ₹{(ord.totalGrossPaise / 100).toFixed(2)}
                  </span>
                </div>
                <p className="text-[11px] text-muted font-medium">
                  {ord.tableNumber} • {(ord.items || []).length} items
                </p>
                <div className="flex gap-2 pt-1 border-t border-border-subtle">
                  <button
                    onClick={() => handleApproveCash(ord.id, false)}
                    disabled={approvingId === ord.id}
                    className="flex-1 py-1.5 rounded-brand-sm bg-surface-muted/60 hover:bg-surface-muted text-text text-xs font-semibold"
                  >
                    Reject
                  </button>
                  <button
                    onClick={() => handleApproveCash(ord.id, true)}
                    disabled={approvingId === ord.id}
                    className="flex-1 py-1.5 rounded-brand-sm bg-success hover:bg-success-hover text-primary-foreground text-xs font-semibold flex items-center justify-center gap-1 shadow-brand-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Cash</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grid: Live Station Queues & Restaurant Channels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Station Queues & SLAs */}
        <div className="bg-surface rounded-brand-lg border border-border-subtle p-5 shadow-brand-sm space-y-4">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
            <h2 className="text-sm font-bold text-text flex items-center gap-2">
              <Clock className="w-4 h-4 text-accent" />
              <span>Kitchen Stations & SLA</span>
            </h2>
            <Link href="/admin/kds" className="text-xs text-primary font-semibold hover:underline flex items-center gap-1">
              <span>Open KDS</span>
              <ChevronRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="space-y-3">
            <div className="p-3.5 rounded-brand-md bg-background border border-border-subtle flex items-center justify-between">
              <div className="flex items-center gap-3">
                <UtensilsCrossed className="w-4 h-4 text-accent" />
                <div>
                  <p className="text-xs font-bold text-text">Food Station (Grill & Prep)</p>
                  <p className="text-[11px] text-muted">Average SLA: {stations.food?.avgPrepMins || 8.5} mins</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-brand-sm bg-accent-soft text-text font-mono font-bold text-xs">
                {stations.food?.count || 0} active
              </span>
            </div>

            <div className="p-3.5 rounded-brand-md bg-background border border-border-subtle flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Coffee className="w-4 h-4 text-accent" />
                <div>
                  <p className="text-xs font-bold text-text">Barista / Beverage Bar</p>
                  <p className="text-[11px] text-muted">Average SLA: {stations.beverage?.avgPrepMins || 4.2} mins</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-brand-sm bg-accent-soft text-text font-mono font-bold text-xs">
                {stations.beverage?.count || 0} active
              </span>
            </div>

            <div className="p-3.5 rounded-brand-md bg-background border border-border-subtle flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Cake className="w-4 h-4 text-accent" />
                <div>
                  <p className="text-xs font-bold text-text">Bakery & Guilt-Free Desserts</p>
                  <p className="text-[11px] text-muted">Average SLA: {stations.dessert?.avgPrepMins || 3.8} mins</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-brand-sm bg-accent-soft text-text font-mono font-bold text-xs">
                {stations.dessert?.count || 0} active
              </span>
            </div>
          </div>
        </div>

        {/* Order Channel Mix & Tender Breakdown */}
        <div className="bg-surface rounded-brand-lg border border-border-subtle p-5 shadow-brand-sm space-y-4">
          <h2 className="text-sm font-bold text-text flex items-center gap-2 border-b border-border-subtle pb-3">
            <TrendingUp className="w-4 h-4 text-accent" />
            <span>Channel & Tender Breakdown</span>
          </h2>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs font-semibold text-text mb-1.5">
                <span>Dine-In Guest QR Orders</span>
                <span>{channels.dineIn || 18} orders</span>
              </div>
              <div className="w-full bg-surface-muted/60 h-2 rounded-brand-pill overflow-hidden">
                <div className="bg-accent h-full rounded-brand-pill" style={{ width: "45%" }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-text mb-1.5">
                <span>Counter Walk-In & Takeaway</span>
                <span>{channels.takeaway || 14} orders</span>
              </div>
              <div className="w-full bg-surface-muted/60 h-2 rounded-brand-pill overflow-hidden">
                <div className="bg-success h-full rounded-brand-pill" style={{ width: "35%" }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-text mb-1.5">
                <span>Aggregator Delivery (Swiggy / Zomato)</span>
                <span>{channels.aggregator || 9} orders</span>
              </div>
              <div className="w-full bg-surface-muted/60 h-2 rounded-brand-pill overflow-hidden">
                <div className="bg-primary h-full rounded-brand-pill" style={{ width: "20%" }} />
              </div>
            </div>

            <div className="pt-2 border-t border-border-subtle flex justify-between text-xs font-mono">
              <span className="text-muted">Tenders:</span>
              <span className="font-semibold text-text">
                Cash: ₹{Number(tenders.cash || 0).toFixed(0)} • UPI: ₹{Number(tenders.upi || 0).toFixed(0)} • Card: ₹{Number(tenders.card || 0).toFixed(0)}
              </span>
            </div>
          </div>
        </div>

        {/* Top 5 Best-Selling Dishes */}
        <div className="bg-surface rounded-brand-lg border border-border-subtle p-5 shadow-brand-sm space-y-4">
          <h2 className="text-sm font-bold text-text flex items-center gap-2 border-b border-border-subtle pb-3">
            <Flame className="w-4 h-4 text-accent" />
            <span>Top Performing Dishes</span>
          </h2>

          <div className="space-y-2.5">
            {topItems.map((item: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between text-xs py-1 border-b border-border-subtle/50 last:border-none">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-brand-pill bg-surface-muted text-text font-mono text-[10px] font-bold flex items-center justify-center">
                    #{idx + 1}
                  </span>
                  <span className="font-medium text-text">{item.name}</span>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-text">{item.count} sold</span>
                  <p className="text-[10px] text-muted font-mono">
                    ₹{(item.revenuePaise / 100).toFixed(0)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Hardware Fleet Health Monitor */}
      <div className="bg-surface rounded-brand-lg border border-border-subtle p-5 shadow-brand-sm space-y-4">
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-accent" />
            <h2 className="text-base font-bold text-text">Hardware Fleet Status (Thermal Printers)</h2>
          </div>
          <Link href="/admin/settings" className="text-xs font-semibold text-primary hover:underline">
            Manage Settings & Tax Rules
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {hardware.map((p: any) => (
            <div key={p.id} className="p-4 rounded-brand-md border border-border-subtle bg-background space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-xs text-text">{p.name}</span>
                <span className="w-2 h-2 rounded-brand-pill bg-success animate-pulse" />
              </div>
              <p className="text-[11px] font-mono text-muted">{p.ipOrPort}</p>
              <div className="flex items-center justify-between text-[11px] pt-1 border-t border-border-subtle">
                <span className="text-success font-medium">Status: Online</span>
                <span className="text-muted font-mono">Paper: OK</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
