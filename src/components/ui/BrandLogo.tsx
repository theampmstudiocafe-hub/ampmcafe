import React from "react";
import Image from "next/image";

interface BrandLogoProps {
  variant?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  className?: string;
  priority?: boolean;
}

export function BrandLogo({
  variant = "light",
  size = "md",
  className = "",
  priority = false,
}: BrandLogoProps) {
  if (variant === "dark") {
    const dimensions =
      size === "sm"
        ? "h-11 w-11"
        : size === "lg"
        ? "h-16 w-16"
        : "h-14 w-14";

    return (
      <span
        className={`relative inline-flex shrink-0 overflow-hidden rounded-brand-md border border-surface/15 bg-surface-dark shadow-brand-xs ${dimensions} ${className}`}
      >
        <Image
          src="/brand/logo-dark.jpg"
          alt="THE AM:PM STUDIO"
          fill
          sizes="64px"
          priority={priority}
          className="object-cover"
        />
      </span>
    );
  }

  const lightDimensions =
    size === "sm"
      ? "h-10 w-[62px]"
      : size === "lg"
      ? "h-14 w-[86px]"
      : "h-12 w-[74px]";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-brand-sm ${lightDimensions} ${className}`}
    >
      <Image
        src="/brand/logo-light.jpg"
        alt="THE AM:PM STUDIO"
        fill
        sizes="88px"
        priority={priority}
        className="object-contain mix-blend-multiply"
      />
    </span>
  );
}
