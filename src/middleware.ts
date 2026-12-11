import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  getStaffLandingPath,
  isAdminRouteAllowedForRole,
  isStaffRole,
  normalizeRoles,
  resolvePrimaryRole,
} from "@/lib/auth/roles";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  Vary: "Cookie",
};

function applyNoStoreHeaders(res: NextResponse): NextResponse {
  for (const [k, v] of Object.entries(NO_STORE_HEADERS)) {
    res.headers.set(k, v);
  }
  return res;
}

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;

  const isAdminPage = path === "/admin" || path.startsWith("/admin/");
  const isAdminApi = path === "/api/admin" || path.startsWith("/api/admin/");
  const isMemberArea =
    path === "/dashboard" ||
    path.startsWith("/dashboard/") ||
    path === "/community" ||
    path.startsWith("/community/");

  // Optional emergency lockdown kill-switch via ADMIN_LOCKDOWN=true
  const isProdLockdown = process.env.ADMIN_LOCKDOWN === "true";

  if (isProdLockdown) {
    if (isAdminApi) {
      return NextResponse.json(
        {
          error:
            "Forbidden: Admin APIs are disabled in production pending authentication upgrade.",
        },
        {
          status: 403,
          headers: NO_STORE_HEADERS,
        }
      );
    }

    if (isAdminPage) {
      return new NextResponse(
        "403 Forbidden — Admin portal is temporarily disabled in production pending authentication upgrade.",
        {
          status: 403,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            ...NO_STORE_HEADERS,
          },
        }
      );
    }
  }

  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-"));

  // Fast path: anonymous requests to public routes skip Supabase network round-trip
  // so public pages remain fast and edge-cacheable.
  if (!isAdminPage && !isAdminApi && !isMemberArea && !hasSupabaseCookie) {
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (isAdminApi) {
      return NextResponse.json(
        { error: "Authentication service unavailable." },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }
    if (isAdminPage || isMemberArea) {
      const redirectUrl = new URL("/login", request.url);
      redirectUrl.searchParams.set("redirect", path);
      return applyNoStoreHeaders(NextResponse.redirect(redirectUrl));
    }
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
          })
        );
      },
    },
  });

  let authUser: { id: string; email?: string } | null = null;
  if (hasSupabaseCookie) {
    try {
      const { data, error } = await supabase.auth.getUser();
      if (!error && data?.user) {
        authUser = data.user;
      }
    } catch {
      authUser = null;
    }
  }

  // Protected Admin APIs: 401 if unauthenticated, 403 if non-staff or banned
  if (isAdminApi) {
    if (!authUser) {
      return NextResponse.json(
        { error: "Unauthorized: valid authenticated session required." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const [{ data: profile }, { data: roleRows }] = await Promise.all([
      supabase
        .from("profiles")
        .select("is_banned")
        .eq("id", authUser.id)
        .maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", authUser.id),
    ]);

    const roles = normalizeRoles(roleRows?.map((r) => r.role));
    if (profile?.is_banned || !isStaffRole(roles)) {
      return NextResponse.json(
        { error: "Forbidden: staff role required." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    return applyNoStoreHeaders(response);
  }

  // Protected Admin Pages: redirect unauthenticated to /login, non-staff to /dashboard
  if (isAdminPage) {
    if (!authUser) {
      const redirectUrl = new URL("/login", request.url);
      redirectUrl.searchParams.set("redirect", path);
      return applyNoStoreHeaders(NextResponse.redirect(redirectUrl));
    }

    const [{ data: profile }, { data: roleRows }] = await Promise.all([
      supabase
        .from("profiles")
        .select("is_banned")
        .eq("id", authUser.id)
        .maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", authUser.id),
    ]);

    const roles = normalizeRoles(roleRows?.map((r) => r.role));
    if (profile?.is_banned || !isStaffRole(roles)) {
      return applyNoStoreHeaders(
        NextResponse.redirect(new URL("/dashboard", request.url))
      );
    }

    const primaryRole = resolvePrimaryRole(roles);
    if (!isAdminRouteAllowedForRole(primaryRole, path)) {
      return applyNoStoreHeaders(
        NextResponse.redirect(new URL(getStaffLandingPath(primaryRole), request.url))
      );
    }

    return applyNoStoreHeaders(response);
  }

  // Protected Member Area: requires verified Supabase session
  if (isMemberArea) {
    if (!authUser) {
      const redirectUrl = new URL("/login", request.url);
      redirectUrl.searchParams.set("redirect", path);
      return applyNoStoreHeaders(NextResponse.redirect(redirectUrl));
    }
    return applyNoStoreHeaders(response);
  }

  // Single Main URL ("/"): Role-aware rewrite for authenticated staff.
  // Anonymous visitors & members hit the fast path above or receive the untouched public "/".
  if (path === "/" && authUser && !isProdLockdown) {
    const viewMode = request.cookies.get("ampm_view_mode")?.value;
    const [{ data: profile }, { data: roleRows }] = await Promise.all([
      supabase
        .from("profiles")
        .select("is_banned")
        .eq("id", authUser.id)
        .maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", authUser.id),
    ]);

    const roles = normalizeRoles(roleRows?.map((r) => r.role));
    if (!profile?.is_banned && isStaffRole(roles)) {
      if (viewMode === "customer") {
        // Staff explicitly viewing customer site: keep response uncacheable per user cookie
        return applyNoStoreHeaders(response);
      }

      const primaryRole = resolvePrimaryRole(roles);
      const landingPath = getStaffLandingPath(primaryRole);
      const rewriteUrl = new URL(landingPath, request.url);
      const rewriteRes = NextResponse.rewrite(rewriteUrl);

      // Copy any refreshed Supabase auth cookies onto the rewritten response
      for (const cookie of response.cookies.getAll()) {
        rewriteRes.cookies.set(cookie);
      }

      return applyNoStoreHeaders(rewriteRes);
    }
  }

  return response;
}

export const runtime = 'nodejs';

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public assets (.svg, .png, .jpg, etc.)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
