"use client";

import React, { useState, useEffect } from "react";
import { useToast } from "@/components/ui/Toast";
import Link from "next/link";
import {
  Utensils,
  Plus,
  RefreshCw,
  Clock,
  QrCode,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Users,
  Timer,
  XCircle,
  RotateCcw,
} from "lucide-react";

export default function DiningTablesPage() {
  const { toast, confirm: confirmDialog } = useToast();
  const [tables, setTables] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [isClearing, setIsClearing] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [newTableNumber, setNewTableNumber] = useState("");
  const [newCapacity, setNewCapacity] = useState("2");
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  async function fetchTables() {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/tables");
      const data = await res.json();
      if (data.success) {
        setTables(data.tables || []);
      }
    } catch (e) {
      console.warn("Failed to load tables", e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchTables();
    const interval = setInterval(fetchTables, 5000); // Poll every 5s
    return () => clearInterval(interval);
  }, []);

  async function handleClearTable(tableIdOrToken: string, tableNumber: string) {
    const ok = await confirmDialog({
      title: `Clear ${tableNumber}?`,
      message: `Are you sure you want to clear and reopen ${tableNumber} for new guests?`,
      confirmLabel: "Clear & Reopen",
      destructive: true,
    });
    if (!ok) return;
    setIsClearing(tableIdOrToken);
    try {
      const res = await fetch(`/api/admin/tables/${encodeURIComponent(tableIdOrToken)}/clear`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        setActionMessage(`✓ ${tableNumber} successfully cleared and reopened.`);
        setTimeout(() => setActionMessage(null), 3000);
        await fetchTables();
        toast(`${tableNumber} cleared and reopened.`, "success");
      } else {
        toast(data.error || "Failed to clear table", "error");
      }
    } catch (e: any) {
      toast(e.message || "Network error", "error");
    } finally {
      setIsClearing(null);
    }
  }

  async function handleCreateTable(e: React.FormEvent) {
    e.preventDefault();
    if (!newTableNumber) return;

    try {
      const res = await fetch("/api/admin/tables", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tableNumber: newTableNumber,
          capacity: Number(newCapacity) || 2,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setIsAdding(false);
        setNewTableNumber("");
        setNewCapacity("2");
        await fetchTables();
        toast("Table created.", "success");
      } else {
        toast(data.error || "Failed to create table", "error");
      }
    } catch (e: any) {
      toast(e.message || "Network error", "error");
    }
  }

  const filteredTables = tables.filter((t) => {
    if (filter === "available") return t.status === "available";
    if (filter === "occupied") return t.status === "order_in_progress";
    if (filter === "pending") return t.status === "pending_payment";
    return true;
  });

  const totalCount = tables.length;
  const availableCount = tables.filter((t) => t.status === "available").length;
  const occupiedCount = tables.filter((t) => t.status === "order_in_progress").length;
  const pendingCount = tables.filter((t) => t.status === "pending_payment").length;

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-text">
            Dining Tables & Floor Plan
          </h1>
          <p className="text-sm text-muted font-light mt-0.5">
            Minimal Single-Order Table State & Real-Time QR Session Management
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => fetchTables()}
            className="p-2.5 rounded-brand-md border border-border bg-surface hover:bg-background text-muted transition shadow-brand-xs"
            title="Refresh Table States"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-primary" : ""}`} />
          </button>
          <button
            onClick={() => setIsAdding(true)}
            className="px-4 py-2.5 rounded-brand-md bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold flex items-center gap-2 transition shadow-brand-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add Table</span>
          </button>
        </div>
      </div>

      {actionMessage && (
        <div className="px-4 py-3 rounded-brand-md bg-success-soft border border-success/30 text-success text-xs font-medium">
          {actionMessage}
        </div>
      )}

      {/* KPI Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-surface border border-border rounded-brand-lg p-4 shadow-brand-xs">
          <p className="text-[10px] uppercase font-bold tracking-wider text-muted">Total Tables</p>
          <p className="font-mono text-2xl font-bold text-text mt-1">{totalCount}</p>
        </div>
        <div className="bg-surface border border-border rounded-brand-lg p-4 shadow-brand-xs">
          <p className="text-[10px] uppercase font-bold tracking-wider text-success">Available</p>
          <p className="font-mono text-2xl font-bold text-success mt-1">{availableCount}</p>
        </div>
        <div className="bg-surface border border-border rounded-brand-lg p-4 shadow-brand-xs">
          <p className="text-[10px] uppercase font-bold tracking-wider text-secondary">Occupied (Dining)</p>
          <p className="font-mono text-2xl font-bold text-secondary mt-1">{occupiedCount}</p>
        </div>
        <div className="bg-surface border border-border rounded-brand-lg p-4 shadow-brand-xs">
          <p className="text-[10px] uppercase font-bold tracking-wider text-accent">Checkout Hold</p>
          <p className="font-mono text-2xl font-bold text-accent mt-1">{pendingCount}</p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex border-b border-border gap-2 pb-1">
        {[
          { key: "all", label: `All (${totalCount})` },
          { key: "available", label: `Available (${availableCount})` },
          { key: "occupied", label: `Occupied (${occupiedCount})` },
          { key: "pending", label: `Checkout Hold (${pendingCount})` },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`px-3 py-1.5 rounded-brand-sm text-xs font-semibold transition ${
              filter === tab.key
                ? "bg-surface-dark text-primary-foreground"
                : "text-muted hover:text-text hover:bg-background"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredTables.map((table) => {
          const isAvailable = table.status === "available";
          const isPending = table.status === "pending_payment";
          const isOccupied = table.status === "order_in_progress";

          const cardBorder = isAvailable
            ? "border-success/40 bg-surface"
            : isPending
            ? "border-accent/50 bg-accent-soft/30"
            : "border-secondary/50 bg-secondary-soft/30";

          return (
            <div
              key={table.id || table.qr_code_token}
              className={`rounded-brand-lg border ${cardBorder} p-5 flex flex-col justify-between shadow-brand-xs transition hover:shadow-brand-md`}
            >
              <div className="space-y-4">
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-brand-md bg-background flex items-center justify-center text-text">
                      <Utensils className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-heading text-base font-bold text-text">
                        {table.table_number}
                      </h2>
                      <p className="text-xs text-muted flex items-center gap-1">
                        <Users className="w-3 h-3 text-muted" />
                        <span>Seats {table.capacity} guests</span>
                      </p>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-brand-pill text-[10px] font-bold uppercase tracking-wider ${
                      isAvailable
                        ? "bg-success-soft text-success"
                        : isPending
                        ? "bg-accent-soft text-accent"
                        : "bg-secondary-soft text-secondary"
                    }`}
                  >
                    {isAvailable ? "Available" : isPending ? "Holding" : "Occupied"}
                  </span>
                </div>

                {/* Status Specific Details */}
                {isAvailable && (
                  <div className="p-3 rounded-brand-md bg-background border border-border-subtle text-xs text-muted flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                    <span>Ready for guests to scan table QR and order.</span>
                  </div>
                )}

                {isPending && (
                  <div className="p-3 rounded-brand-md bg-accent-soft border border-accent/30 text-xs space-y-1.5">
                    <div className="flex items-center justify-between text-text font-semibold">
                      <span className="flex items-center gap-1.5">
                        <Timer className="w-3.5 h-3.5 text-accent" />
                        <span>Checkout in Progress</span>
                      </span>
                      <span className="font-mono text-xs">
                        {table.remainingHoldSeconds > 0 ? `${table.remainingHoldSeconds}s left` : "Expired"}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted">
                      Guest is currently in payment checkout. Table will auto-release if unpaid.
                    </p>
                  </div>
                )}

                {isOccupied && table.activeOrder && (
                  <div className="p-3.5 rounded-brand-md bg-secondary-soft border border-secondary/30 text-xs space-y-2">
                    <div className="flex items-center justify-between font-mono text-text font-bold">
                      <span>{table.activeOrder.orderNumber}</span>
                      <span>₹{(table.activeOrder.totalGrossPaise / 100).toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between text-muted text-[11px]">
                      <span>{table.activeOrder.itemCount} items ordered</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{table.activeOrder.elapsedMinutes}m active</span>
                      </span>
                    </div>
                  </div>
                )}

                {/* QR Code link */}
                <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-xs text-muted">
                  <span className="font-mono text-[11px] truncate max-w-[180px]">
                    {table.qr_code_token}
                  </span>
                  <Link
                    href={`/order/${table.qr_code_token}`}
                    target="_blank"
                    className="flex items-center gap-1 text-primary hover:text-primary-hover font-medium text-xs"
                  >
                    <span>Test QR</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>

              {/* Action Button */}
              <div className="pt-4 mt-2">
                {!isAvailable && (
                  <button
                    onClick={() => handleClearTable(table.id || table.qr_code_token, table.table_number)}
                    disabled={isClearing === (table.id || table.qr_code_token)}
                    className="w-full py-2 rounded-brand-md bg-background hover:bg-surface-muted text-text text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Clear & Reopen Table</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Table Modal */}
      {isAdding && (
        <div className="fixed inset-0 z-modal bg-surface-dark/60 flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-surface rounded-brand-xl max-w-sm w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4 shadow-brand-lg studio-pop-in">
            <h2 className="font-heading text-lg font-bold text-text">Add Dining Table</h2>
            <form onSubmit={handleCreateTable} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-text">Table Name / Number</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Table 4 or Terrace 1"
                  value={newTableNumber}
                  onChange={(e) => setNewTableNumber(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-brand-md border border-border bg-surface text-sm focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-text">Seating Capacity</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  required
                  value={newCapacity}
                  onChange={(e) => setNewCapacity(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-brand-md border border-border bg-surface text-sm focus:outline-none focus:border-primary"
                />
              </div>
              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="px-4 py-2 rounded-brand-md bg-background hover:bg-surface-muted text-text text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-brand-md bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold"
                >
                  Create Table
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
