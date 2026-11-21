import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { bootstrapVerifiedMemberProfile } from "@/lib/supabase/service-role";
import { checkRateLimit } from "@/lib/services/rate-limiter";
import { NO_STORE_HEADERS } from "@/lib/auth/session";

const VerifyOtpSchema = z.object({
  email: z.string().email(),
  otp: z.string().length(6, "Code must be 6 digits"),
  purpose: z.enum(["signup", "recovery"]).default("signup"),
  fullName: z.string().min(2, "Name must be at least 2 characters").optional(),
  phone: z.string().optional(),
  whatsappOptIn: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    const ipLimit = checkRateLimit({
      key: `otp_verify_ip_${ip}`,
      limit: 10,
      windowSeconds: 900,
    });

    if (!ipLimit.success) {
      return NextResponse.json(
        { error: "Too many verification attempts. Please wait 15 minutes." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const body = await req.json();
    const parsed = VerifyOtpSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid input" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { email, otp, purpose, fullName, phone, whatsappOptIn } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();

    const emailLimit = checkRateLimit({
      key: `otp_verify_email_${normalizedEmail}`,
      limit: 5,
      windowSeconds: 900,
    });

    if (!emailLimit.success) {
      return NextResponse.json(
        { error: "Too many verification attempts for this email. Please request a new code." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const supabase = await createServerClient();
    const { data, error } = await supabase.auth.verifyOtp({
      email: normalizedEmail,
      token: otp.trim(),
      type: purpose === "recovery" ? "recovery" : "signup",
    });

    if (error || !data?.user) {
      return NextResponse.json(
        { error: error?.message || "Invalid or expired verification code." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (purpose === "signup") {
      const resolvedName =
        fullName || (data.user.user_metadata?.full_name as string | undefined) || "Member";
      const { displayName } = await bootstrapVerifiedMemberProfile({
        userId: data.user.id,
        email: normalizedEmail,
        fullName: resolvedName,
        phone: phone ?? (data.user.user_metadata?.phone as string | null | undefined),
        whatsappOptIn: whatsappOptIn ?? Boolean(data.user.user_metadata?.whatsapp_opt_in),
      });

      return NextResponse.json(
        {
          success: true,
          message: "Account verified and created successfully",
          user: {
            id: data.user.id,
            email: normalizedEmail,
            fullName: resolvedName,
            displayName,
            role: "member",
            roles: ["member"],
          },
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Code verified. You may now set a new password.",
        email: normalizedEmail,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "An error occurred during verification" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
