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
            className={`pointer-events-auto studio-pop-in flex items-start gap-3 px-4 py-3 rounded-brand-md shadow-brand-lg border text-sm ${
              item.variant === "success"
                ? "bg-surface-dark text-surface border-success/50"
                : item.variant === "error"
                ? "bg-error text-primary-foreground border-error-hover"
                : "bg-surface-dark text-surface border-surface/15"
            }`}
          >
            {item.variant === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-success-soft shrink-0 mt-0.5" />
            ) : item.variant === "error" ? (
              <AlertCircle className="w-5 h-5 text-error-soft shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-accent shrink-0 mt-0.5" />
            )}
            <p className="flex-1 leading-snug text-xs sm:text-sm font-medium">{item.message}</p>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="min-w-[36px] min-h-[36px] -mr-2 -my-1.5 flex items-center justify-center rounded-brand-sm text-surface/70 hover:text-surface hover:bg-surface/10 transition-colors duration-fast"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Accessible Confirm Dialog (replaces window.confirm) */}
      {confirmState && (
        <div
          className="fixed inset-0 z-modal flex items-center justify-center p-4 bg-surface-dark/60 backdrop-blur-[2px] studio-fade-in"
          onClick={() => handleConfirmChoice(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="studio-confirm-title"
            aria-describedby="studio-confirm-desc"
            className="studio-pop-in w-full max-w-md bg-surface rounded-brand-xl border border-border-subtle shadow-brand-lg p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="studio-confirm-title" className="font-heading text-xl font-bold text-text">
              {confirmState.options.title}
            </h2>
            <p id="studio-confirm-desc" className="text-sm text-muted leading-relaxed">
              {confirmState.options.message}
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleConfirmChoice(false)}
                className="min-h-[44px] px-4 py-2 rounded-brand-md border border-border text-sm font-semibold text-text hover:bg-background transition-colors duration-fast"
              >
                {confirmState.options.cancelLabel || "Cancel"}
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={() => handleConfirmChoice(true)}
                className={`min-h-[44px] px-5 py-2 rounded-brand-md text-sm font-semibold text-primary-foreground transition-transform duration-fast active:scale-[0.98] ${
                  confirmState.options.destructive
                    ? "bg-error hover:bg-error-hover"
                    : "bg-primary hover:bg-primary-hover"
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
