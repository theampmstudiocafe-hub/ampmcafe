"use client";

import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

type ToastVariant = "success" | "error" | "info";

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface ToastContextValue {
  toast: (message: string, variant?: ToastVariant) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
  confirm: async () => false,
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (v: boolean) => void;
  } | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, variant: ToastVariant = "info") => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
      setTimeout(() => dismiss(id), 4200);
    },
    [dismiss]
  );

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const handleConfirmChoice = (accepted: boolean) => {
    if (confirmState) {
      confirmState.resolve(accepted);
      setConfirmState(null);
    }
  };

  useEffect(() => {
    if (!confirmState) return;
    confirmBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleConfirmChoice(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmState]);

  return (
    <ToastContext.Provider value={{ toast, confirm }}>
      {children}

      {/* Accessible Toast Region */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 md:left-auto md:right-5 md:translate-x-0 z-toast flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none pb-safe"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto studio-pop-in flex items-start gap-3 px-4 py-3 rounded-studio-md shadow-studio-lg border text-sm ${
              item.variant === "success"
                ? "bg-studio-slate-dark text-white border-emerald-500/40"
                : item.variant === "error"
                ? "bg-rose-950 text-rose-50 border-rose-500/40"
                : "bg-studio-slate-dark text-white border-white/15"
            }`}
          >
            {item.variant === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            ) : item.variant === "error" ? (
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            )}
            <p className="flex-1 leading-snug text-xs sm:text-sm font-medium">{item.message}</p>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="min-w-[36px] min-h-[36px] -mr-2 -my-1.5 flex items-center justify-center rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors duration-fast"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Accessible Confirm Dialog (replaces window.confirm) */}
      {confirmState && (
        <div
          className="fixed inset-0 z-modal flex items-center justify-center p-4 bg-studio-slate-dark/60 backdrop-blur-[2px] studio-fade-in"
          onClick={() => handleConfirmChoice(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="studio-confirm-title"
            aria-describedby="studio-confirm-desc"
            className="studio-pop-in w-full max-w-md bg-white rounded-studio-xl border border-studio-linen-border shadow-studio-lg p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="studio-confirm-title" className="font-serif text-xl font-bold text-studio-slate">
              {confirmState.options.title}
            </h2>
            <p id="studio-confirm-desc" className="text-sm text-studio-slate-light leading-relaxed">
              {confirmState.options.message}
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleConfirmChoice(false)}
                className="min-h-[44px] px-4 py-2 rounded-studio-md border border-studio-linen-border text-sm font-semibold text-studio-slate hover:bg-studio-linen transition-colors duration-fast"
              >
                {confirmState.options.cancelLabel || "Cancel"}
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={() => handleConfirmChoice(true)}
                className={`min-h-[44px] px-5 py-2 rounded-studio-md text-sm font-semibold text-white transition-transform duration-fast active:scale-[0.98] ${
                  confirmState.options.destructive
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-studio-terracotta hover:bg-studio-terracotta-hover"
                }`}
              >
                {confirmState.options.confirmLabel || "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}
