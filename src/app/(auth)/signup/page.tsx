"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Mail,
  User,
  Lock,
  Phone,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  RotateCcw,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Button } from "@/components/ui/Button";

export default function SignupPage() {
  const router = useRouter();

  // Step 1: Info entry, Step 2: 6-digit OTP entry
  const [step, setStep] = useState<1 | 2>(1);

  // Form fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [otp, setOtp] = useState("");

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Step 1: Request OTP
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          purpose: "signup",
          fullName,
          password,
          phone: phone || undefined,
          whatsappOptIn,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send verification code");
      }

      setStep(2);
      setCooldown(data.cooldownSeconds || 60);
      setSuccessMsg(`We sent a 6-digit code to ${email}`);
    } catch (err: any) {
      setError(err?.message || "Failed to send verification code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify OTP and create profile
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          otp,
          purpose: "signup",
          fullName,
          password,
          phone: phone || undefined,
          whatsappOptIn,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Verification failed");
      }

      // Redirect to member dashboard
      router.push("/dashboard");
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Invalid or expired code.");
    } finally {
      setLoading(false);
    }
  };

  // Resend OTP
  const handleResend = async () => {
    if (cooldown > 0) return;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          purpose: "signup",
          resend: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to resend code");
      }

      setCooldown(data.cooldownSeconds || 60);
      setSuccessMsg(`A new code was dispatched to ${email}`);
    } catch (err: any) {
      setError(err?.message || "Failed to resend code.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md bg-surface rounded-brand-xl shadow-brand-sm border border-border-subtle p-6 sm:p-8">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex flex-col items-center gap-2">
            <BrandLogo variant="light" size="md" priority />
            <span className="text-xs uppercase tracking-widest font-semibold text-primary bg-primary-soft px-3 py-1 rounded-brand-pill">
              Join THE AM:PM STUDIO
            </span>
            <h1 className="text-2xl font-heading font-bold text-text mt-1">
              Create Member Account
            </h1>
          </Link>
          <p className="text-sm text-muted mt-1">
            {step === 1
              ? "Every new member receives one free trial class."
              : `Enter the code sent to ${email}`}
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3 bg-error-soft border border-error/30 rounded-brand-md flex items-center gap-2 text-sm text-error">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && !error && (
          <div className="mb-6 p-3 bg-success-soft border border-success/30 rounded-brand-md flex items-center gap-2 text-sm text-success">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
                Full Name <span className="text-error">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Priya Sharma"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-background border border-border rounded-brand-md text-sm text-text placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-surface transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
                Email Address <span className="text-error">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="priya@domain.com"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-background border border-border rounded-brand-md text-sm text-text placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-surface transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
                Password <span className="text-error">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-background border border-border rounded-brand-md text-sm text-text placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-surface transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
                Phone Number <span className="text-muted/70 font-normal lowercase">(optional)</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-background border border-border rounded-brand-md text-sm text-text placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-surface transition-colors"
                />
              </div>
            </div>

            <div className="pt-2">
              <label className="flex items-start gap-2.5 text-xs text-muted cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={whatsappOptIn}
                  onChange={(e) => setWhatsappOptIn(e.target.checked)}
                  className="mt-0.5 rounded-brand-xs border-border text-primary focus:ring-primary"
                />
                <span>
                  Opt in to receive booking confirmations and class reminder alerts on WhatsApp.
                </span>
              </label>
            </div>

            <Button
              type="submit"
              variant="primary"
              fullWidth
              loading={loading}
              className="mt-4"
            >
              <span>Send Verification Code</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5 text-center">
                6-Digit Security Code
              </label>
              <div className="relative max-w-[240px] mx-auto">
                <KeyRound className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="w-full pl-10 pr-4 py-3 text-center tracking-[0.3em] font-mono text-xl font-bold bg-background border-2 border-primary rounded-brand-md text-text focus:outline-none focus:bg-surface transition-colors"
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              fullWidth
              loading={loading}
              disabled={otp.length !== 6}
            >
              <span>Verify Code &amp; Complete Signup</span>
              <CheckCircle2 className="w-4 h-4" />
            </Button>

            <div className="flex items-center justify-between pt-3 text-xs text-muted">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-primary hover:underline font-medium"
              >
                ← Edit Information
              </button>

              <button
                type="button"
                onClick={handleResend}
                disabled={cooldown > 0 || loading}
                className="flex items-center gap-1 font-medium text-text hover:text-primary disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Code"}</span>
              </button>
            </div>
          </form>
        )}

        <div className="mt-8 pt-6 border-t border-border-subtle text-center text-sm text-muted">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
