"use client";

import React, { useState, useEffect } from "react";
import { useToast } from "@/components/ui/Toast";
import {
  ChefHat,
  Clock,
  Printer,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Play,
  CheckCheck,
  RotateCcw,
  Truck,
  FileText,
} from "lucide-react";

export default function KitchenDisplaySystemPage() {
  const { toast } = useToast();
  const [station, setStation] = useState<string>("all");
  const [kots, setKots] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [rejectingKotId, setRejectingKotId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [printStatus, setPrintStatus] = useState<string | null>(null);
  const [show86Modal, setShow86Modal] = useState(false);
  const [menuItemsList, setMenuItemsList] = useState<any[]>([]);

  async function loadMenuItemsFor86() {
    try {
      const res = await fetch("/api/admin/menu/toggle-availability");
      const data = await res.json();
      if (data.success) {
        setMenuItemsList(data.items || []);
      }
    } catch (e) {
      console.warn("Failed to load menu for 86", e);
    }
  }

  async function handleToggle86(itemId: string) {
    try {
      const res = await fetch("/api/admin/menu/toggle-availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId }),
      });
      const data = await res.json();
      if (data.success) {
        setMenuItemsList((prev) =>
          prev.map((it) => (it.id === itemId ? { ...it, isAvailable: data.isAvailable } : it))
        );
      }
    } catch (e) {
      toast("Failed to toggle 86 status", "error");
    }
  }

  // 1. Fetch active KOTs from KDS API
  async function fetchKots() {
    try {
      const res = await fetch(`/api/admin/kds?station=${station}`);
      const data = await res.json();
      if (data.success) {
        setKots(data.kots || []);
      }
    } catch (e) {
      console.warn("KDS poll error", e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchKots();
    const interval = setInterval(fetchKots, 3000); // 3s live polling
    return () => clearInterval(interval);
  }, [station]);

  // 2. Play subtle chime on new order
  function playAlertChime() {
    if (!soundEnabled || typeof window === "undefined") return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.15); // A5
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.35);
    } catch (e) {
      // Audio autoplay may be muted by browser
    }
  }

  // 3. Status Transition Handler
  async function handleTransition(kotId: string, action: string, reason?: string) {
    setActionInProgress(kotId);
    try {
      const res = await fetch("/api/admin/kds/transition", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kotId,
          action,
          rejectionReason: reason,
        }),
      });
      const data = await res.json();
      if (data.success) {
        if (action === "reject" && data.refundDetails) {
          toast(
            `Order rejected. Pro-rata refund of Rs. ${(data.refundDetails.refundGrossPaise / 100).toFixed(2)} processed. Credit Note ${data.refundDetails.creditNoteNumber} generated.`,
            "info"
          );
        }
        if (data.tableReopened) {
          toast("All items delivered! Table has been automatically reopened for new guests.", "success");
        }
        await fetchKots();
      } else {
        toast(data.error || "Action failed", "error");
      }
    } catch (e: any) {
      toast(e.message || "Network error", "error");
    } finally {
      setActionInProgress(null);
      setRejectingKotId(null);
      setRejectReason("");
    }
  }

  // 4. Test Manual Print Slip Trigger
  async function handlePrintTicket(kot: any) {
    setPrintStatus(`Printing ${kot.kotNumber}...`);
    try {
      const res = await fetch("/api/admin/kds/print?target=all");
      const data = await res.json();
      if (data.success && data.jobs && data.jobs.length > 0) {
        const job = data.jobs.find((j: any) => j.kot_id === kot.id) || data.jobs[0];
        // Open printable window for 58mm browser spooler fallback
        const printWindow = window.open("", "_blank", "width=320,height=600");
        if (printWindow) {
          printWindow.document.write(`
            <html>
              <head>
                <title>KOT Print</title>
                <style>
                  @page { size: 58mm auto; margin: 0; }
                  body { font-family: monospace; font-size: 11px; margin: 5px; white-space: pre-wrap; }
                </style>
              </head>
              <body>
                ${job.escposAscii || "KOT PRINT TICKET"}
              </body>
            </html>
          `);
          printWindow.document.close();
          printWindow.focus();
          printWindow.print();
        }
      }
    } catch (e) {
      console.warn("Print error", e);
    } finally {
      setTimeout(() => setPrintStatus(null), 2000);
    }
  }

  return (
    <div className="min-h-screen bg-surface-dark text-primary-foreground p-6 space-y-6">
      {/* Top KDS Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-border/20">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-brand-md bg-accent/20 border border-accent/30 flex items-center justify-center text-accent">
            <ChefHat className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold text-primary-foreground tracking-wide">
              Kitchen Display System (KDS)
            </h1>
            <p className="text-xs text-primary-foreground/60">Real-Time Station Ticket Routing & Fulfillment</p>
          </div>
        </div>

        {/* Station Tabs & Controls */}
        <div className="flex items-center gap-3">
          <div className="flex rounded-brand-md bg-surface-dark border border-border/20 p-1">
            {["all", "food", "beverage", "dessert"].map((tab) => (
              <button
                key={tab}
                onClick={() => setStation(tab)}
                className={`px-3 py-1.5 rounded-brand-sm text-xs font-semibold capitalize transition ${
                  station === tab
                    ? "bg-accent text-surface-dark shadow-brand-xs"
                    : "text-primary-foreground/60 hover:text-primary-foreground"
                }`}
              >
                {tab === "all" ? "All Stations" : tab}
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              loadMenuItemsFor86();
              setShow86Modal(true);
            }}
            className="px-3 py-1.5 rounded-brand-md bg-error/20 hover:bg-error/30 border border-error/40 text-error text-xs font-bold transition flex items-center gap-1.5 shadow-brand-xs"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-error" />
            <span>86 Controls</span>
          </button>

          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-2.5 rounded-brand-md border transition ${
              soundEnabled
                ? "bg-surface-dark border-accent/40 text-accent"
                : "bg-surface-dark border-border/20 text-primary-foreground/40"
            }`}
            title={soundEnabled ? "Mute audio chimes" : "Enable audio chimes"}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            onClick={() => fetchKots()}
            className="p-2.5 rounded-brand-md bg-surface-dark border border-border/20 text-primary-foreground/60 hover:text-primary-foreground"
            title="Refresh Tickets"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {printStatus && (
        <div className="px-4 py-2 rounded-brand-md bg-success/10 border border-success/30 text-success font-mono text-xs flex items-center gap-2">
          <Printer className="w-4 h-4 animate-pulse" />
          <span>{printStatus}</span>
        </div>
      )}

      {/* Ticket Grid */}
      {loading ? (
        <div className="flex items-center justify-center p-20">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        </div>
      ) : kots.length === 0 ? (
        <div className="rounded-brand-lg bg-surface-dark/60 border border-border/20 p-16 text-center space-y-3">
          <UtensilsCrossed className="w-10 h-10 text-primary-foreground/40 mx-auto" />
          <h2 className="font-heading text-lg font-semibold text-primary-foreground/80">All Stations Clear</h2>
          <p className="text-xs text-primary-foreground/50">No pending orders in the kitchen queue.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {kots.map((kot) => {
            const isPending = kot.status === "pending";
            const isAccepted = kot.status === "accepted";
            const isPreparing = kot.status === "preparing";
            const isReady = kot.status === "ready";

            const slaBorder =
              kot.slaTier === "green"
                ? "border-success/50"
                : kot.slaTier === "yellow"
                ? "border-accent/50"
                : "border-error/70";

            return (
              <div
                key={kot.id}
                className={`rounded-brand-lg bg-surface-dark border ${slaBorder} flex flex-col justify-between overflow-hidden shadow-brand-lg`}
              >
                {/* Ticket Top Header */}
                <div className="p-4 border-b border-border/20 bg-surface-dark/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-brand-sm bg-accent text-surface-dark font-mono font-bold text-xs">
                      {kot.tableNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded-brand-xs bg-primary-foreground/10 text-[10px] font-mono uppercase text-primary-foreground/80">
                      {kot.station}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs font-mono text-primary-foreground/60">
                    <span>{kot.kotNumber}</span>
                    <div className="flex items-center gap-1 font-semibold text-primary-foreground">
                      <Clock className="w-3.5 h-3.5 text-accent" />
                      <span>{kot.elapsedMinutes}m ago</span>
                    </div>
                  </div>
                </div>

                {/* Items List */}
                <div className="p-4 flex-1 space-y-3">
                  {kot.reprintCount && kot.reprintCount > 0 && (
                    <div className="p-1.5 rounded-brand-sm bg-accent/20 border border-accent/40 text-[10px] text-accent font-mono text-center">
                      *** REPRINT #{kot.reprintCount} (DUPLICATE) ***
                    </div>
                  )}

                  {(kot.items || []).map((item: any, idx: number) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex items-start justify-between text-sm font-medium text-primary-foreground">
                        <span>
                          <strong className="text-accent font-bold">{item.quantity}x</strong> {item.name}
                        </span>
                      </div>
                      {item.specialInstructions && (
                        <div className="p-2 rounded-brand-sm bg-accent text-surface-dark font-mono text-[11px] font-bold border border-accent/80 shadow-brand-xs flex items-start gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 text-surface-dark shrink-0 mt-0.5" />
                          <span>NOTE: {item.specialInstructions.toUpperCase()}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Action Footer */}
                <div className="p-3 border-t border-border/20 bg-surface-dark/60 space-y-2">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <button
                      onClick={() => handleTransition(kot.id, "reprint_kot")}
                      className="px-2 py-1.5 rounded-brand-sm bg-primary-foreground/10 hover:bg-primary-foreground/20 text-accent text-xs flex items-center gap-1 transition"
                      title="Reprint KOT with timing stamp"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{kot.reprintCount ? `Reprint (${kot.reprintCount})` : "Reprint"}</span>
                    </button>

                    {(isPreparing || isReady) && (
                      <button
                        onClick={() => handleTransition(kot.id, "undo")}
                        disabled={actionInProgress === kot.id}
                        className="px-2 py-1.5 rounded-brand-sm bg-primary-foreground/10 hover:bg-primary-foreground/20 text-primary-foreground/80 text-xs flex items-center gap-1 transition"
                        title="Recall / Undo state"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-primary-foreground/60" />
                        <span>Undo</span>
                      </button>
                    )}

                    {isPending && (
                      <div className="flex gap-1.5 flex-1 justify-end">
                        <button
                          onClick={() => setRejectingKotId(kot.id)}
                          className="px-2.5 py-1.5 rounded-brand-sm bg-error/20 hover:bg-error/30 text-error text-xs font-semibold transition"
                        >
                          Reject
                        </button>
                        <button
                          onClick={() => handleTransition(kot.id, "accept")}
                          disabled={actionInProgress === kot.id}
                          className="px-3.5 py-1.5 rounded-brand-sm bg-success hover:bg-success-hover text-primary-foreground text-xs font-semibold transition flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Accept</span>
                        </button>
                      </div>
                    )}

                    {isAccepted && (
                      <button
                        onClick={() => handleTransition(kot.id, "start_prep")}
                        disabled={actionInProgress === kot.id}
                        className="flex-1 py-2 rounded-brand-sm bg-accent hover:bg-accent-hover text-surface-dark text-xs font-bold transition flex items-center justify-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Start Prep (Deplete)</span>
                      </button>
                    )}

                    {isPreparing && (
                      <button
                        onClick={() => handleTransition(kot.id, "ready")}
                        disabled={actionInProgress === kot.id}
                        className="flex-1 py-2 rounded-brand-sm bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-bold transition flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Ready</span>
                      </button>
                    )}

                    {isReady && (
                      <div className="flex gap-1.5 flex-1">
                        <button
                          onClick={() => handleTransition(kot.id, "handed_over_to_rider")}
                          disabled={actionInProgress === kot.id}
                          className="py-2 px-2.5 rounded-brand-sm bg-secondary hover:bg-secondary-hover text-secondary-foreground text-xs font-bold transition flex items-center justify-center gap-1"
                          title="Mark handed over to delivery rider"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>Rider Pickup</span>
                        </button>
                        <button
                          onClick={() => handleTransition(kot.id, "serve")}
                          disabled={actionInProgress === kot.id}
                          className="flex-1 py-2 rounded-brand-sm bg-success hover:bg-success-hover text-primary-foreground text-xs font-bold transition flex items-center justify-center gap-1.5"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          <span>Mark Served</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reject Modal */}
      {rejectingKotId && (
        <div className="fixed inset-0 z-modal bg-surface-dark/80 flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-surface-dark border border-border/30 rounded-brand-xl max-w-sm w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4 studio-pop-in shadow-brand-lg">
            <h3 className="font-heading text-base font-semibold text-primary-foreground">
              Reject Station Ticket
            </h3>
            <p className="text-xs text-primary-foreground/60">
              Rejecting this station ticket will automatically refund the guest pro-rata via Razorpay and generate a statutory Credit Note.
            </p>
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Out of ingredients, station offline"
              className="w-full px-3 py-2 rounded-brand-md bg-surface-dark border border-border/30 text-xs text-primary-foreground placeholder-primary-foreground/40 focus:outline-none"
            />
            <div className="flex gap-2 justify-end pt-2">
              <button
                onClick={() => setRejectingKotId(null)}
                className="px-3 py-1.5 rounded-brand-sm bg-primary-foreground/10 text-primary-foreground/80 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                onClick={() => handleTransition(rejectingKotId, "reject", rejectReason)}
                className="px-3.5 py-1.5 rounded-brand-sm bg-error hover:bg-error-hover text-primary-foreground text-xs font-semibold"
              >
                Confirm Rejection & Refund
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 86 Items / Out of Stock Modal */}
      {show86Modal && (
        <div className="fixed inset-0 z-modal bg-surface-dark/80 flex items-center justify-center p-4">
          <div className="bg-surface-dark border border-border/30 rounded-brand-xl max-w-md w-full p-6 space-y-4 max-h-[85vh] flex flex-col shadow-brand-lg">
            <div className="flex items-center justify-between pb-2 border-b border-border/20">
              <div>
                <h3 className="font-heading text-base font-bold text-primary-foreground flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-error" />
                  <span>86 / Kitchen Availability</span>
                </h3>
                <p className="text-[11px] text-primary-foreground/60">
                  Toggle items or ingredients unavailable to immediately disable them on guest QR & POS.
                </p>
              </div>
              <button
                onClick={() => setShow86Modal(false)}
                className="text-primary-foreground/60 hover:text-primary-foreground text-xs font-semibold"
              >
                Done
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {menuItemsList.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-brand-md bg-primary-foreground/5 border border-border/20 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-heading text-xs font-bold text-primary-foreground">{item.name}</p>
                    <p className="font-mono text-[10px] text-primary-foreground/50 uppercase">{item.station} station</p>
                  </div>

                  <button
                    onClick={() => handleToggle86(item.id)}
                    className={`px-3 py-1.5 rounded-brand-sm text-xs font-bold transition ${
                      item.isAvailable
                        ? "bg-success/20 text-success border border-success/40"
                        : "bg-error/20 text-error border border-error/50"
                    }`}
                  >
                    {item.isAvailable ? "Available" : "86 / Out"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
