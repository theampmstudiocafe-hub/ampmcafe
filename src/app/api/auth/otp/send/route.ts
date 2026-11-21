import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/services/rate-limiter";
import { NO_STORE_HEADERS } from "@/lib/auth/session";

const SendOtpSchema = z.object({
  email: z.string().email("Invalid email address"),
  purpose: z.enum(["signup", "recovery"]).default("signup"),
  fullName: z.string().min(2).optional(),
  password: z.string().min(8).optional(),
  phone: z.string().optional(),
  whatsappOptIn: z.boolean().optional(),
  resend: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    // Rate limiting: max 5 OTP requests per IP per 15 minutes
    const ipLimit = checkRateLimit({
      key: `otp_send_ip_${ip}`,
      limit: 5,
      windowSeconds: 900,
    });

    if (!ipLimit.success) {
      return NextResponse.json(
        { error: "Too many requests from this network. Please try again later." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const body = await req.json();
    const parsed = SendOtpSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid payload" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { email, purpose, fullName, password, phone, whatsappOptIn, resend } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();

    // Per-email 60-second cooldown
    const emailLimit = checkRateLimit({
      key: `otp_send_email_${purpose}_${normalizedEmail}`,
      limit: 1,
      windowSeconds: 60,
    });

    if (!emailLimit.success) {
      const waitSeconds = Math.max(1, Math.ceil((emailLimit.resetAt - Date.now()) / 1000));
      return NextResponse.json(
        { error: `Please wait ${waitSeconds} seconds before requesting a new code.` },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const supabase = await createServerClient();

    if (purpose === "signup") {
      if (resend) {
        const { error } = await supabase.auth.resend({
          type: "signup",
          email: normalizedEmail,
        });
        if (error) {
          return NextResponse.json(
            { error: error.message || "Failed to resend verification code." },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
      } else {
        if (!fullName || !password) {
          return NextResponse.json(
            { error: "Full name and password (min 8 characters) are required." },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }

        const { error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              phone: phone ? phone.replace(/\D/g, "") : null,
              whatsapp_opt_in: Boolean(whatsappOptIn),
            },
          },
        });

        if (error) {
          return NextResponse.json(
            { error: error.message || "Failed to initiate signup verification." },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
      }

      return NextResponse.json(
        {
          success: true,
          message: `A 6-digit verification code has been sent to ${normalizedEmail}`,
          cooldownSeconds: 60,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Recovery OTP via Supabase Auth
    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail);
    if (error) {
      return NextResponse.json(
        { error: error.message || "Failed to send recovery code." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: `If an account exists for ${normalizedEmail}, a 6-digit recovery code has been sent.`,
        cooldownSeconds: 60,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "An unexpected error occurred" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
