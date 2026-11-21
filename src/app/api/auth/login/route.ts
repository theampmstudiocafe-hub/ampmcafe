import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/services/rate-limiter";
import { NO_STORE_HEADERS } from "@/lib/auth/session";
import { normalizeRoles, resolvePrimaryRole } from "@/lib/auth/roles";

const LoginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    const ipLimit = checkRateLimit({
      key: `login_ip_${ip}`,
      limit: 20,
      windowSeconds: 600,
    });

    if (!ipLimit.success) {
      return NextResponse.json(
        { error: "Too many login attempts from this network. Please wait 10 minutes." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid credentials" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();

    // Rate limiting: 10 attempts per 10 minutes per email
    const loginLimit = checkRateLimit({
      key: `login_attempt_${normalizedEmail}`,
      limit: 10,
      windowSeconds: 600,
    });

    if (!loginLimit.success) {
      return NextResponse.json(
        { error: "Too many failed login attempts. Please wait 10 minutes before retrying." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const supabase = await createServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (error || !data.user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    // Fetch user profile and roles using the user-scoped client (RLS enforced)
    const [{ data: profile }, { data: roleRows }] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, display_name, is_banned")
        .eq("id", data.user.id)
        .maybeSingle(),
      supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", data.user.id),
    ]);

    if (profile?.is_banned) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: "This account has been suspended. Please contact studio administration." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const userRoles = normalizeRoles(roleRows?.map((r) => r.role));
    const primaryRole = resolvePrimaryRole(userRoles);

    const authenticatedUser = {
      id: data.user.id,
      email: data.user.email || normalizedEmail,
      fullName: profile?.full_name || data.user.user_metadata?.full_name || "Member",
      displayName: profile?.display_name || "Member",
      role: primaryRole,
      roles: userRoles,
    };

    const response = NextResponse.json(
      {
        success: true,
        user: authenticatedUser,
      },
      { headers: NO_STORE_HEADERS }
    );

    // Clear any legacy unsigned demo cookie and reset view mode so login lands on dashboard
    response.cookies.delete("ampm_session_user");
    response.cookies.delete("ampm_view_mode");

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "An unexpected error occurred during login" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
