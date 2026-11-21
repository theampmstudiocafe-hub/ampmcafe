"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail, ArrowRight, Loader2, AlertCircle } from "lucide-react";
import {
  type AppRole,
  isSafeRedirectPath,
  isStaffRole,
} from "@/lib/auth/roles";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get("redirect");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to log in");
      }

      const role = (data.user?.role || "member") as AppRole;
      // Staff land on single main URL "/" (which middleware rewrites to their role's PMS landing)
      const defaultDest = isStaffRole(role) ? "/" : "/dashboard";

      let destination = defaultDest;
      if (isSafeRedirectPath(redirectParam)) {
        // Never redirect non-staff into /admin
        if (redirectParam.startsWith("/admin") && !isStaffRole(role)) {
          destination = "/dashboard";
        } else {
          destination = redirectParam;
        }
      }

      if (destination === "/" && isStaffRole(role)) {
        window.location.assign("/");
        return;
      }

      router.push(destination);
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Invalid credentials. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 bg-[#F9F6F0]">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-[#EAE3D6] p-8">
        <div className="text-center mb-8">
          <Link href="/" className="inline-block">
            <span className="text-xs uppercase tracking-widest font-semibold text-[#657E6B] bg-[#EFF4F0] px-3 py-1 rounded-full">
              Koregaon Park • Pune
            </span>
            <h1 className="text-2xl font-serif font-bold text-[#1E2421] mt-3">
              THE AM:PM STUDIO
            </h1>
          </Link>
          <p className="text-sm text-stone-600 mt-1">
            Sign in to book classes, view credits, or access studio operations.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-700 mb-1.5"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full pl-10 pr-4 py-2.5 bg-[#FAF7F2] border border-[#E2D9CC] rounded-lg text-base sm:text-sm text-[#1E2421] placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-[#C86D51] focus:bg-white transition"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="login-password"
                className="text-xs font-semibold uppercase tracking-wider text-stone-700"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs text-[#C86D51] hover:underline py-1"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 bg-[#FAF7F2] border border-[#E2D9CC] rounded-lg text-base sm:text-sm text-[#1E2421] placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-[#C86D51] focus:bg-white transition"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] mt-2 py-3 bg-[#C86D51] hover:bg-[#B65A3E] text-white font-medium rounded-lg text-sm flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#EAE3D6] text-center text-xs text-stone-600">
          New to our shala?{" "}
          <Link
            href="/signup"
            className="font-semibold text-[#C86D51] hover:underline"
          >
            Create account with Email OTP
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center p-4 bg-[#F9F6F0]">
          <Loader2 className="w-6 h-6 animate-spin text-[#C86D51]" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
