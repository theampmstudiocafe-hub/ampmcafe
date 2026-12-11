"use client";

import React, { useState, useEffect } from "react";
import {
  Percent,
  Sliders,
  Printer,
  Coins,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Save,
  RefreshCw,
  Zap,
  Terminal,
  UtensilsCrossed,
  Coffee,
  Cake,
  Receipt,
} from "lucide-react";

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [settings, setSettings] = useState({
    foodGstPercent: 5.0,
    serviceChargePercent: 0.0,
    serviceChargeEnabled: false,
  });

  const [testingTarget, setTestingTarget] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ message: string; preview?: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/settings/pricing")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.settings) {
          setSettings(data.settings);
        }
      })
      .catch((err) => console.error("Failed to load pricing settings:", err))
      .finally(() => setLoading(false));
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveSuccess(false);
    setErrorMessage("");

    try {
      const res = await fetch("/api/admin/settings/pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (data.success) {
        setSettings(data.settings);
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      } else {
        setErrorMessage(data.error || "Failed to save settings");
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Network error");
    } finally {
      setSaving(false);
    }
  };

  const runTestPrint = async (target: string, action: string = "test_print") => {
    setTestingTarget(target);
    setTestResult(null);
    try {
      const res = await fetch("/api/hardware/test-print", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, action }),
      });
      const data = await res.json();
      if (data.success) {
        setTestResult({ message: data.message, preview: data.preview });
      } else {
        setTestResult({ message: "Failed: " + (data.error || "Unknown error") });
      }
    } catch (err: any) {
      setTestResult({ message: "Network error: " + err.message });
    } finally {
      setTestingTarget(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex items-center gap-2 text-muted font-sans text-sm">
          <RefreshCw className="w-4 h-4 animate-spin text-accent" />
          Loading Café Settings & Hardware Diagnostics...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-5xl">
      {/* Header */}
      <div className="pb-6 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-brand-pill bg-accent-soft text-text text-[11px] font-semibold uppercase tracking-wider border border-accent/30 mb-2">
            <Sliders className="w-3.5 h-3.5 text-accent" />
            Statutory & Hardware Configuration
          </div>
          <h1 className="text-3xl font-heading text-text">Café Settings & Hardware Controls</h1>
          <p className="text-xs text-muted font-light mt-1">
            Dynamically adjust statutory taxes, toggle optional service charges, and test thermal printers.
          </p>
        </div>
      </div>

      {saveSuccess && (
        <div className="p-4 bg-success-soft border border-success/30 text-success rounded-brand-md flex items-center gap-2 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
          Settings updated successfully. All guest QR orders and POS bills now reflect the new rates.
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-error-soft border border-error/30 text-error rounded-brand-md flex items-center gap-2 text-xs font-medium">
          <AlertCircle className="w-4 h-4 text-error shrink-0" />
          {errorMessage}
        </div>
      )}

      {/* Grid: 2 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left Column: Pricing, Taxes & Service Charge */}
        <div className="bg-surface rounded-brand-lg border border-border-subtle p-6 shadow-brand-sm space-y-6">
          <div className="flex items-center gap-2 border-b border-border-subtle pb-4">
            <Percent className="w-5 h-5 text-accent" />
            <h2 className="text-base font-semibold text-text">Taxes & Service Charge</h2>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-6">
            {/* Food GST */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-text uppercase tracking-wider block">
                Food & Beverage GST Rate (%)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="28"
                  value={settings.foodGstPercent}
                  onChange={(e) =>
                    setSettings({ ...settings, foodGstPercent: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-3.5 py-2.5 rounded-brand-md bg-background border border-border focus:outline-none focus:ring-2 focus:ring-primary text-sm font-mono text-text pr-10"
                />
                <span className="absolute right-3.5 top-2.5 text-sm text-muted font-mono">%</span>
              </div>
              <p className="text-[11px] text-muted">
                Split equally into <strong>CGST ({(settings.foodGstPercent / 2).toFixed(2)}%)</strong> and{" "}
                <strong>SGST ({(settings.foodGstPercent / 2).toFixed(2)}%)</strong>. Standard restaurant rate is 5.0% without ITC.
              </p>
              <div className="p-2.5 bg-accent-soft/80 rounded-brand-sm border border-accent/30 text-[11px] text-text flex items-start gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                <span>Notice: All statutory tax rates and invoices are marked <strong>Pending CA Confirmation</strong>.</span>
              </div>
            </div>

            {/* Service Charge Toggle & Percentage */}
            <div className="pt-4 border-t border-border-subtle space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-text uppercase tracking-wider">
                    Discretionary Service Charge
                  </h3>
                  <p className="text-[11px] text-muted">
                    Optional hospitality charge. Default is OFF per Consumer Protection guidelines.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSettings({
                      ...settings,
                      serviceChargeEnabled: !settings.serviceChargeEnabled,
                    })
                  }
                  className={`w-12 h-6 flex items-center rounded-brand-pill p-1 transition duration-300 ease-in-out cursor-pointer ${
                    settings.serviceChargeEnabled ? "bg-accent justify-end" : "bg-border justify-start"
                  }`}
                >
                  <div className="bg-surface w-4 h-4 rounded-brand-pill shadow-brand-md transform transition" />
                </button>
              </div>

              {settings.serviceChargeEnabled && (
                <div className="space-y-2 pt-2 animate-in fade-in duration-200">
                  <label className="text-xs font-semibold text-text block">
                    Service Charge Percentage (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="20"
                      value={settings.serviceChargePercent}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          serviceChargePercent: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-brand-md bg-background border border-border focus:outline-none focus:ring-2 focus:ring-primary text-sm font-mono text-text pr-10"
                    />
                    <span className="absolute right-3.5 top-2.5 text-sm text-muted font-mono">%</span>
                  </div>
                  <p className="text-[11px] text-muted">
                    When enabled, this charge is computed before GST and clearly itemized on receipts.
                  </p>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-md text-xs font-semibold uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-brand-sm disabled:opacity-50"
            >
              {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Pricing & Tax Rules
            </button>
          </form>
        </div>

        {/* Right Column: Hardware Diagnostics & 1-Click Printer Testing */}
        <div className="bg-surface rounded-brand-lg border border-border-subtle p-6 shadow-brand-sm space-y-6">
          <div className="flex items-center gap-2 border-b border-border-subtle pb-4">
            <Printer className="w-5 h-5 text-accent" />
            <h2 className="text-base font-semibold text-text">Hardware Diagnostics & Testing</h2>
          </div>

          <p className="text-xs text-muted font-light">
            Trigger live test prints to kitchen stations and pulse the counter cash drawer to verify physical connections before café opening.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={testingTarget !== null}
              onClick={() => runTestPrint("printer_food")}
              className="p-3.5 rounded-brand-md border border-border-subtle hover:border-accent bg-background hover:bg-accent-soft/50 transition text-left flex items-start gap-3 disabled:opacity-50"
            >
              <UtensilsCrossed className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-text">Food Station (80mm)</p>
                <p className="text-[11px] text-muted">192.168.1.101:9100</p>
              </div>
            </button>

            <button
              type="button"
              disabled={testingTarget !== null}
              onClick={() => runTestPrint("printer_bev")}
              className="p-3.5 rounded-brand-md border border-border-subtle hover:border-accent bg-background hover:bg-accent-soft/50 transition text-left flex items-start gap-3 disabled:opacity-50"
            >
              <Coffee className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-text">Barista / Bev (80mm)</p>
                <p className="text-[11px] text-muted">192.168.1.102:9100</p>
              </div>
            </button>

            <button
              type="button"
              disabled={testingTarget !== null}
              onClick={() => runTestPrint("printer_dessert")}
              className="p-3.5 rounded-brand-md border border-border-subtle hover:border-accent bg-background hover:bg-accent-soft/50 transition text-left flex items-start gap-3 disabled:opacity-50"
            >
              <Cake className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-text">Bakery Station (80mm)</p>
                <p className="text-[11px] text-muted">192.168.1.103:9100</p>
              </div>
            </button>

            <button
              type="button"
              disabled={testingTarget !== null}
              onClick={() => runTestPrint("printer_pos")}
              className="p-3.5 rounded-brand-md border border-border-subtle hover:border-accent bg-background hover:bg-accent-soft/50 transition text-left flex items-start gap-3 disabled:opacity-50"
            >
              <Receipt className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-text">Counter 2-Inch (58mm)</p>
                <p className="text-[11px] text-muted">USB001 / Bluetooth</p>
              </div>
            </button>
          </div>

          {/* Cash Drawer Kick Button */}
          <div className="pt-2">
            <button
              type="button"
              disabled={testingTarget !== null}
              onClick={() => runTestPrint("printer_pos", "kick_drawer")}
              className="w-full py-2.5 px-4 bg-accent hover:bg-accent-hover text-primary-foreground rounded-brand-md text-xs font-semibold uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-brand-sm disabled:opacity-50"
            >
              <Coins className="w-4 h-4" />
              Test Cash Drawer Kick (Pulse Pin 2)
            </button>
          </div>

          {testResult && (
            <div className="p-3.5 bg-surface-dark text-primary-foreground rounded-brand-md space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between text-accent">
                <span className="font-semibold">{testResult.message}</span>
                <Zap className="w-3.5 h-3.5" />
              </div>
              {testResult.preview && (
                <pre className="text-[10px] leading-tight text-secondary-soft max-h-36 overflow-y-auto bg-surface-dark/80 border border-border/20 p-2 rounded-brand-xs">
                  {testResult.preview}
                </pre>
              )}
            </div>
          )}

          {/* Print Agent Info Box */}
          <div className="p-3.5 rounded-brand-md bg-background border border-border-subtle text-muted space-y-1.5 text-[11px]">
            <p className="font-semibold text-text flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-muted" /> Local Print Agent Daemon
            </p>
            <p>
              Run on front desk POS PC: <code className="bg-surface-muted px-1 py-0.5 rounded-brand-xs text-text">node scripts/print-agent.mjs</code>
            </p>
            <p className="text-muted">
              Scoped Device Token: <code className="bg-surface-muted/60 px-1 rounded-brand-xs text-text">ampm_agent_pos1_pune</code>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
