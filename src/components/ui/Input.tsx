"use client";

import React from "react";

interface BaseFieldProps {
  label?: string;
  helperText?: string;
  error?: string;
  containerClassName?: string;
}

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement>,
    BaseFieldProps {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input(
    {
      label,
      helperText,
      error,
      id,
      className = "",
      containerClassName = "",
      ...props
    },
    ref
  ) {
    const generatedId = React.useId();
    const fieldId = id ?? generatedId;

    return (
      <div className={`space-y-1.5 ${containerClassName}`}>
        {label && (
          <label
            htmlFor={fieldId}
            className="block text-xs font-semibold uppercase tracking-wider text-muted"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={fieldId}
          aria-invalid={error ? "true" : undefined}
          className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-brand-md bg-surface text-text placeholder:text-muted/70 border text-body-sm transition-[border-color,box-shadow] duration-fast focus:outline-none disabled:opacity-55 disabled:bg-surface-muted ${
            error
              ? "border-error focus:border-error focus:ring-2 focus:ring-error/15"
              : "border-border focus:border-primary focus:ring-2 focus:ring-primary/15"
          } ${className}`}
          {...props}
        />
        {error ? (
          <p className="text-caption font-medium text-error">{error}</p>
        ) : helperText ? (
          <p className="text-caption text-muted">{helperText}</p>
        ) : null}
      </div>
    );
  }
);

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    BaseFieldProps {}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    {
      label,
      helperText,
      error,
      id,
      className = "",
      containerClassName = "",
      ...props
    },
    ref
  ) {
    const generatedId = React.useId();
    const fieldId = id ?? generatedId;

    return (
      <div className={`space-y-1.5 ${containerClassName}`}>
        {label && (
          <label
            htmlFor={fieldId}
            className="block text-xs font-semibold uppercase tracking-wider text-muted"
          >
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={fieldId}
          aria-invalid={error ? "true" : undefined}
          className={`w-full min-h-[96px] px-3.5 py-2.5 rounded-brand-md bg-surface text-text placeholder:text-muted/70 border text-body-sm transition-[border-color,box-shadow] duration-fast focus:outline-none disabled:opacity-55 disabled:bg-surface-muted ${
            error
              ? "border-error focus:border-error focus:ring-2 focus:ring-error/15"
              : "border-border focus:border-primary focus:ring-2 focus:ring-primary/15"
          } ${className}`}
          {...props}
        />
        {error ? (
          <p className="text-caption font-medium text-error">{error}</p>
        ) : helperText ? (
          <p className="text-caption text-muted">{helperText}</p>
        ) : null}
      </div>
    );
  }
);

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement>,
    BaseFieldProps {}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    {
      label,
      helperText,
      error,
      id,
      className = "",
      containerClassName = "",
      children,
      ...props
    },
    ref
  ) {
    const generatedId = React.useId();
    const fieldId = id ?? generatedId;

    return (
      <div className={`space-y-1.5 ${containerClassName}`}>
        {label && (
          <label
            htmlFor={fieldId}
            className="block text-xs font-semibold uppercase tracking-wider text-muted"
          >
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={fieldId}
          aria-invalid={error ? "true" : undefined}
          className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-brand-md bg-surface text-text border text-body-sm transition-[border-color,box-shadow] duration-fast focus:outline-none disabled:opacity-55 disabled:bg-surface-muted ${
            error
              ? "border-error focus:border-error focus:ring-2 focus:ring-error/15"
              : "border-border focus:border-primary focus:ring-2 focus:ring-primary/15"
          } ${className}`}
          {...props}
        >
          {children}
        </select>
        {error ? (
          <p className="text-caption font-medium text-error">{error}</p>
        ) : helperText ? (
          <p className="text-caption text-muted">{helperText}</p>
        ) : null}
      </div>
    );
  }
);
