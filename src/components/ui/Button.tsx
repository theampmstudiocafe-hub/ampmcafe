"use client";

import React from "react";
import { Loader2 } from "lucide-react";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  fullWidth?: boolean;
}

export function Button({
  variant = "primary",
  loading = false,
  fullWidth = false,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  const variants: Record<string, string> = {
    primary:
      "bg-studio-terracotta hover:bg-studio-terracotta-hover text-white shadow-studio-xs",
    secondary:
      "bg-white hover:bg-studio-linen text-studio-slate border border-studio-linen-border",
    ghost: "bg-transparent hover:bg-studio-linen text-studio-slate",
    danger: "bg-rose-600 hover:bg-rose-700 text-white shadow-studio-xs",
  };

  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`relative inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-studio-md text-sm font-semibold transition-transform duration-fast ease-studio-out active:scale-[0.98] disabled:opacity-55 disabled:pointer-events-none ${
        variants[variant]
      } ${fullWidth ? "w-full" : ""} ${className}`}
    >
      {/* Keep children in layout flow while invisible so button width/height never jumps */}
      <span className={`inline-flex items-center justify-center gap-2 ${loading ? "opacity-0" : "opacity-100"}`}>
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <Loader2 className="w-4 h-4 animate-spin" />
        </span>
      )}
    </button>
  );
}
