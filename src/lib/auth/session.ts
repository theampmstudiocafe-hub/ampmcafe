import "server-only";
import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/lib/supabase/server";
import {
  type AppRole,
  getStaffLandingPath,
  hasAnyRole,
  isStaffRole,
  normalizeRoles,
  resolvePrimaryRole,
} from "@/lib/auth/roles";

export interface AppUserSession {
  id: string;
  email: string;
  fullName: string;
  displayName: string;
  role: AppRole;
  roles: AppRole[];
  isBanned?: boolean;
}

export const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  Vary: "Cookie",
};

export interface VerifiedSessionContext {
  user: AppUserSession;
  supabase: SupabaseClient;
}

/**
 * Verifies the caller's Supabase Auth JWT via `@supabase/ssr` (`getUser()`)
 * and loads authoritative roles from Postgres `user_roles` using the
 * user-scoped client (RLS enforced).
 *
 * Returns null if unauthenticated, invalid/expired JWT, or suspended account.
 */
export async function getVerifiedSession(): Promise<VerifiedSessionContext | null> {
  try {
    const supabase = await createServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data?.user) {
      return null;
    }

    const authUser = data.user;

    const [{ data: profile }, { data: roleRows }] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, display_name, is_banned")
        .eq("id", authUser.id)
        .maybeSingle(),
      supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", authUser.id),
    ]);

    if (profile?.is_banned) {
      return null;
    }

    const roles = normalizeRoles(roleRows?.map((r) => r.role));
    const primaryRole = resolvePrimaryRole(roles);

    const user: AppUserSession = {
      id: authUser.id,
      email: authUser.email || "",
      fullName: profile?.full_name || authUser.user_metadata?.full_name || "Member",
      displayName: profile?.display_name || profile?.full_name?.split(/\s+/)[0] || "Member",
      role: primaryRole,
      roles,
      isBanned: false,
    };

    return { user, supabase };
  } catch {
    return null;
  }
}

/**
 * Convenience wrapper returning only the verified `AppUserSession` or `null`.
 */
export async function getSessionUser(): Promise<AppUserSession | null> {
  const ctx = await getVerifiedSession();
  return ctx?.user ?? null;
}

export type RequireRoleResult =
  | { ok: true; user: AppUserSession; supabase: SupabaseClient }
  | { ok: false; response: NextResponse };

/**
 * Server-side RBAC guard for API Route Handlers.
 * - Unauthenticated / invalid JWT -> 401 Unauthorized
 * - Authenticated without an allowed role -> 403 Forbidden
 * - Authorized -> returns `{ ok: true, user, supabase }` with the user-scoped RLS client.
 */
export async function requireRole(
  allowedRoles: readonly AppRole[]
): Promise<RequireRoleResult> {
  const ctx = await getVerifiedSession();

  if (!ctx) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized: valid authenticated session required." },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }

  if (!hasAnyRole(ctx.user.roles, allowedRoles)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden: insufficient role privileges for this resource." },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return { ok: true, user: ctx.user, supabase: ctx.supabase };
}

/**
 * Server-side RBAC guard for Next.js Server Components (pages & layouts).
 * - Unauthenticated -> redirects to `/login` (preserving safe redirect target)
 * - Authenticated without an allowed role -> redirects non-staff to `/dashboard`,
 *   or staff lacking privileges for a restricted admin module to their own landing page.
 */
export async function requirePageRole(
  allowedRoles: readonly AppRole[],
  currentPath?: string
): Promise<VerifiedSessionContext> {
  const ctx = await getVerifiedSession();

  if (!ctx) {
    const loginTarget = currentPath
      ? `/login?redirect=${encodeURIComponent(currentPath)}`
      : "/login";
    redirect(loginTarget);
  }

  if (!hasAnyRole(ctx.user.roles, allowedRoles)) {
    if (isStaffRole(ctx.user.roles)) {
      const fallback = getStaffLandingPath(ctx.user.role);
      // Avoid redirect loop if fallback is already currentPath
      if (fallback !== currentPath) {
        redirect(fallback);
      }
      redirect("/admin");
    }
    redirect("/dashboard");
  }

  return ctx;
}
