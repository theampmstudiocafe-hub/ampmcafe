"use client";

import React, { useState, useEffect } from "react";
import {
  offlineSyncManager,
  ConnectionState,
  OfflineMutation,
} from "@/lib/services/offline-sync";
import {
  Wifi,
  WifiOff,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  CheckCircle,
  X,
  Layers,
  ArrowRight,
  Trash2,
} from "lucide-react";

export function OfflineSyncTray() {
  const [connection, setConnection] = useState<ConnectionState>("online");
  const [pendingCount, setPendingCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [mutations, setMutations] = useState<OfflineMutation[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !offlineSyncManager.subscribe) return;

    const unsubscribe = offlineSyncManager.subscribe((state, count) => {
      setConnection(state);
      setPendingCount(count);
    });

    return () => unsubscribe();
  }, []);

  const loadMutations = async () => {
    if (!offlineSyncManager.getAllMutations) return;
    const all = await offlineSyncManager.getAllMutations();
    setMutations(all);
  };

  const handleOpen = () => {
    loadMutations();
    setIsOpen(true);
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    await offlineSyncManager.replayOfflineQueue();
    await loadMutations();
    setIsSyncing(false);
  };

  const handleResolveConflict = async (
    mutationId: string,
    choice: "keep_new" | "keep_existing" | "discard"
  ) => {
    await offlineSyncManager.resolveConflict(mutationId, choice);
    await loadMutations();
  };

  const handleDelete = async (id: string) => {
    await offlineSyncManager.deleteMutation(id);
    await loadMutations();
  };

  const conflictCount = mutations.filter((m) => m.status === "conflict").length;

  return (
    <>
      {/* Floating Status Pill (positioned above mobile bottom tabs) */}
      <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-3 md:bottom-4 md:right-4 z-sticky">
        <button
          type="button"
          onClick={handleOpen}
          aria-label="Open Offline Sync Status"
          className={`min-h-[44px] flex items-center gap-2 px-3.5 py-2 rounded-brand-pill text-xs font-semibold shadow-brand-md border transition-colors duration-fast ${
            connection === "offline"
              ? "bg-error text-primary-foreground border-error-hover hover:bg-error-hover"
              : conflictCount > 0
              ? "bg-accent text-text border-accent-hover hover:bg-accent-hover"
              : pendingCount > 0
              ? "bg-accent-soft text-text border-accent/50 hover:bg-accent-soft/80"
              : "bg-surface-dark text-background border-surface/15 hover:bg-text/90"
          }`}
        >
          {connection === "offline" ? (
            <WifiOff className="w-3.5 h-3.5 text-error-soft animate-pulse" />
          ) : connection === "degraded" ? (
            <Wifi className="w-3.5 h-3.5 text-accent" />
          ) : (
            <Wifi className="w-3.5 h-3.5 text-success-soft" />
          )}

          <span className="capitalize">
            {connection === "offline"
              ? "Offline Mode"
              : connection === "degraded"
              ? "Slow Connection"
              : "Online"}
          </span>

          {pendingCount > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-brand-pill text-[10px] font-bold ${
                conflictCount > 0
                  ? "bg-error text-primary-foreground"
                  : "bg-accent text-text"
              }`}
            >
              {pendingCount}
            </span>
          )}
        </button>
      </div>

      {/* Sync Tray Drawer Modal */}
      {isOpen && (
        <div
          className="fixed inset-0 z-drawer bg-surface-dark/50 backdrop-blur-[2px] flex justify-end studio-fade-in"
          onClick={() => setIsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Offline Sync and Conflicts"
            onClick={(e) => e.stopPropagation()}
            className="w-[min(92vw,420px)] max-w-md bg-surface h-dvh pb-safe shadow-brand-lg flex flex-col justify-between border-l border-border-subtle studio-slide-right"
          >
            {/* Header */}
            <div className="p-5 border-b border-border-subtle flex items-center justify-between">
              <div>
                <h3 className="font-heading text-lg font-bold text-text">
                  Offline Sync &amp; Conflicts
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  Pure IndexedDB Queue • Health-Checked
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Offline Sync Tray"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-brand-md text-muted hover:text-text hover:bg-background transition-colors duration-fast"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* List of mutations */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {mutations.length === 0 ? (
                <div className="text-center py-12 text-muted space-y-2">
                  <CheckCircle className="w-8 h-8 mx-auto text-success" />
                  <p className="text-xs font-medium text-text">All local actions synced</p>
                  <p className="text-[11px] text-muted">
                    No pending mutations in IndexedDB.
                  </p>
                </div>
              ) : (
                mutations.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-brand-lg border text-xs space-y-2 ${
                      m.status === "conflict"
                        ? "bg-accent-soft/80 border-accent/50 text-text"
                        : m.status === "failed"
                        ? "bg-error-soft/80 border-error/40 text-text"
                        : m.status === "synced"
                        ? "bg-background border-border-subtle opacity-60 text-muted"
                        : "bg-surface border-border-subtle text-text"
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="font-semibold uppercase tracking-wider text-primary">
                        {m.action_type.replace(/_/g, " ")}
                      </span>
                      <span className="text-muted">
                        {new Date(m.client_timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </span>
                    </div>

                    <div className="text-[11px] space-y-0.5 font-sans">
                      {m.storage_area && (
                        <p>
                          <strong className="text-muted">Storage Area:</strong>{" "}
                          {m.storage_area}
                        </p>
                      )}
                      <p className="truncate">
                        <strong className="text-muted">Payload:</strong>{" "}
                        {JSON.stringify(m.payload)}
                      </p>
                    </div>

                    {/* Conflict Resolution UI */}
                    {m.status === "conflict" && (
                      <div className="mt-2 pt-2 border-t border-accent/30 space-y-2">
                        <div className="flex items-center gap-1.5 text-primary font-semibold text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Same Storage Area Count Conflict</span>
                        </div>
                        <p className="text-[10px] text-muted leading-relaxed">
                          A previous count for <strong className="text-text">{m.storage_area}</strong>{" "}
                          was already recorded. Choose which count to preserve:
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleResolveConflict(m.id, "keep_new")}
                            className="px-2.5 py-1 bg-primary text-primary-foreground rounded-brand-sm text-[10px] font-semibold hover:bg-primary-hover transition-colors"
                          >
                            Overwrite with this
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleResolveConflict(m.id, "keep_existing")
                            }
                            className="px-2.5 py-1 bg-surface-muted text-text rounded-brand-sm text-[10px] font-semibold hover:bg-border transition-colors"
                          >
                            Keep Existing
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Error / Exception message */}
                    {m.status === "failed" && (
                      <div className="pt-2 border-t border-error/20 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-error font-semibold flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 text-error shrink-0" />
                            {m.error_message?.includes("SESSION_CANCELLED")
                              ? "Session Cancelled on Server While Offline"
                              : `${m.error_message || "Sync Failed"} (Retry #${m.retry_count})`}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDelete(m.id)}
                            className="text-muted hover:text-error"
                            title="Dismiss sync exception"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        {m.error_message?.includes("SESSION_CANCELLED") && (
                          <div className="p-2 bg-accent-soft border border-accent/40 rounded-brand-xs text-[10px] text-text space-y-1">
                            <p>Member pack credits were preserved (0 deducted). Front Desk options:</p>
                            <div className="flex gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => handleDelete(m.id)}
                                className="px-2 py-0.5 bg-surface-dark text-surface rounded-brand-xs text-[9px] font-medium hover:bg-text/90"
                              >
                                Acknowledge &amp; Notify
                              </button>
                              <a
                                href="/admin/bookings"
                                className="px-2 py-0.5 bg-primary text-primary-foreground rounded-brand-xs text-[9px] font-medium hover:bg-primary-hover inline-block"
                              >
                                Reassign Walk-in
                              </a>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Footer with Sync Now */}
            <div className="p-4 border-t border-border-subtle bg-background flex items-center justify-between">
              <span className="text-[11px] text-muted">
                {pendingCount} item(s) pending
              </span>
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing || connection === "offline"}
                className="min-h-[40px] px-4 py-2 bg-primary hover:bg-primary-hover disabled:opacity-50 text-primary-foreground rounded-brand-md text-xs font-semibold flex items-center gap-2 transition-colors shadow-brand-xs"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`}
                />
                <span>{isSyncing ? "Syncing..." : "Sync Now"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
