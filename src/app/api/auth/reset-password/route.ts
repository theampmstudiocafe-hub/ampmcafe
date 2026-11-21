import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/services/rate-limiter";
import { NO_STORE_HEADERS } from "@/lib/auth/session";

const ResetPasswordSchema = z.object({
  email: z.string().email(),
  otp: z.string().length(6, "Code must be 6 digits"),
  newPassword: z.string().min(8, "Password must be at least 8 characters"),
});

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    const ipLimit = checkRateLimit({
      key: `reset_pw_ip_${ip}`,
      limit: 10,
      windowSeconds: 900,
    });

    if (!ipLimit.success) {
      return NextResponse.json(
        { error: "Too many password reset attempts. Please try again later." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const body = await req.json();
    const parsed = ResetPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid payload" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { email, otp, newPassword } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();

    const emailLimit = checkRateLimit({
      key: `reset_pw_email_${normalizedEmail}`,
      limit: 5,
      windowSeconds: 900,
    });

    if (!emailLimit.success) {
      return NextResponse.json(
        { error: "Too many password reset attempts for this email. Please wait 15 minutes." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    // 1. Verify single-use Supabase Auth recovery OTP (establishes verified recovery session)
    const supabase = await createServerClient();
    const { data, error: verifyError } = await supabase.auth.verifyOtp({
      email: normalizedEmail,
      token: otp.trim(),
      type: "recovery",
    });

    if (verifyError || !data?.user) {
      return NextResponse.json(
        { error: verifyError?.message || "Invalid or expired recovery code." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // 2. Update password using the user-scoped verified recovery session
    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message || "Failed to update password." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    // 3. Sign out recovery session so user signs in cleanly with their new password
    await supabase.auth.signOut();

    return NextResponse.json(
      {
        success: true,
        message: "Your password has been reset successfully. Please log in with your new credentials.",
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "An unexpected error occurred during password reset" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
