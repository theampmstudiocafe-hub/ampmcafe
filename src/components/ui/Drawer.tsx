"use client";

import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  side?: "right" | "left" | "bottom";
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  dark?: boolean;
}

export function Drawer({
  open,
  onClose,
  side = "right",
  title,
  subtitle,
  children,
  footer,
  dark = false,
}: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const [dragOffset, setDragOffset] = useState(0);

  // Scroll lock + Escape + focus management
  useEffect(() => {
    if (!open) return;
    triggerRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = setTimeout(() => {
      const focusable = panelRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      focusable?.focus();
    }, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      triggerRef.current?.focus();
      setDragOffset(0);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStart.current) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStart.current.x;
    const dy = t.clientY - touchStart.current.y;

    if (side === "right" && dx > 0 && Math.abs(dx) > Math.abs(dy)) {
      setDragOffset(dx);
    } else if (side === "left" && dx < 0 && Math.abs(dx) > Math.abs(dy)) {
      setDragOffset(dx);
    } else if (side === "bottom" && dy > 0 && Math.abs(dy) > Math.abs(dx)) {
      setDragOffset(dy);
    }
  };

  const handleTouchEnd = () => {
    if (Math.abs(dragOffset) > 72) {
      onClose();
    }
    setDragOffset(0);
    touchStart.current = null;
  };

  const dragStyle: React.CSSProperties =
    dragOffset !== 0
      ? {
          transform:
            side === "bottom"
              ? `translate3d(0, ${dragOffset}px, 0)`
              : `translate3d(${dragOffset}px, 0, 0)`,
          transition: "none",
        }
      : {};

  const containerAlign =
    side === "bottom"
      ? "items-end justify-center"
      : side === "left"
      ? "items-stretch justify-start"
      : "items-stretch justify-end";

  const panelClasses =
    side === "bottom"
      ? "w-full max-w-lg max-h-[85dvh] rounded-t-studio-xl studio-slide-up pb-safe"
      : side === "left"
      ? "w-[min(86vw,340px)] max-w-sm h-dvh rounded-r-studio-xl pb-safe"
      : "w-[min(86vw,340px)] max-w-sm h-dvh rounded-l-studio-xl studio-slide-right pb-safe";

  return (
    <div
      className={`fixed inset-0 z-drawer flex ${containerAlign} bg-studio-slate-dark/50 backdrop-blur-[2px] studio-fade-in`}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={dragStyle}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`${panelClasses} flex flex-col shadow-studio-lg overflow-hidden ${
          dark
            ? "bg-studio-slate-dark text-stone-100 border border-white/10"
            : "bg-white text-studio-slate border border-studio-linen-border"
        }`}
      >
        {side === "bottom" && (
          <div className="flex justify-center pt-2.5 pb-1 shrink-0">
            <span
              className={`w-10 h-1 rounded-full ${
                dark ? "bg-stone-700" : "bg-stone-300"
              }`}
            />
          </div>
        )}

        <div
          className={`px-5 py-4 flex items-center justify-between gap-3 border-b shrink-0 ${
            dark ? "border-white/10" : "border-studio-linen-border"
          }`}
        >
          <div className="min-w-0">
            <h2 className="font-serif text-xl font-bold truncate">{title}</h2>
            {subtitle && (
              <p
                className={`text-xs truncate mt-0.5 ${
                  dark ? "text-stone-400" : "text-studio-slate-light"
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-studio-md transition-colors duration-fast shrink-0 ${
              dark
                ? "text-stone-300 hover:text-white hover:bg-white/10"
                : "text-studio-slate-light hover:text-studio-slate hover:bg-studio-linen"
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {children}
        </div>

        {footer && (
          <div
            className={`px-5 py-4 border-t shrink-0 ${
              dark
                ? "border-white/10 bg-black/20"
                : "border-studio-linen-border bg-studio-linen/70"
            }`}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
