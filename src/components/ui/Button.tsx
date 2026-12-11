"use client";

import React from "react";
import { Loader2 } from "lucide-react";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "accent" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  fullWidth?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  fullWidth = false,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
    primary:
      "bg-primary hover:bg-primary-hover text-primary-foreground shadow-brand-xs",
    secondary:
      "bg-surface hover:bg-surface-muted text-text border border-border",
    accent:
      "bg-accent hover:bg-accent-hover text-text shadow-brand-xs",
    ghost:
      "bg-transparent hover:bg-surface-muted text-text",
    danger:
      "bg-error hover:bg-error-hover text-primary-foreground shadow-brand-xs",
  };

  const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
    sm: "min-h-[38px] px-3.5 py-1.5 text-xs",
    md: "min-h-[44px] px-5 py-2.5 text-sm",
    lg: "min-h-[48px] px-6 py-3 text-base",
  };

  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`relative inline-flex items-center justify-center rounded-brand-md font-semibold transition-[background-color,transform,box-shadow] duration-fast ease-studio-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-55 disabled:pointer-events-none ${
        variants[variant]
      } ${sizes[size]} ${fullWidth ? "w-full" : ""} ${className}`}
    >
      {/* Keep children in layout flow while invisible so button width/height never jumps */}
      <span
        className={`inline-flex items-center justify-center gap-2 ${
          loading ? "opacity-0" : "opacity-100"
        }`}
      >
        {children}
      </span>
      {loading && (
        <span
          className="absolute inset-0 flex items-center justify-center"
          aria-hidden="true"
        >
          <Loader2 className="w-4 h-4 animate-spin" />
        </span>
      )}
    </button>
  );
}
