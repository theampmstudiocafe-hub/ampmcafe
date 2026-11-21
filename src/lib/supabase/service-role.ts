import "server-only";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * SINGLE SERVER-ONLY SERVICE-ROLE MODULE.
 *
 * Strictly restricted to trusted system-level workflows where no user JWT exists
 * or atomic cross-table payment finalization is required:
 *   1. Razorpay webhooks (signature-verified)
 *   2. Cron reconciliation jobs (CRON_SECRET-verified)
 *   3. Payment finalization & verified-OTP signup profile bootstrap
 *
 * NEVER import this module in regular /api/admin/* or /api/booking/* handlers —
 * use the user-scoped client from `requireRole()` / `@/lib/supabase/server` so
 * Postgres RLS enforces access control.
 */
export function createServiceRoleClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Supabase service-role credentials are missing from environment configuration."
    );
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Creates the initial `profiles` row and strictly `member` role in `user_roles`
 * immediately after Supabase Auth verifies a user's signup email OTP.
 * Never assigns elevated roles.
 */
export async function bootstrapVerifiedMemberProfile(params: {
  userId: string;
  email: string;
  fullName: string;
  phone?: string | null;
  whatsappOptIn?: boolean;
}): Promise<{ displayName: string }> {
  const service = createServiceRoleClient();
  const normalizedEmail = params.email.toLowerCase().trim();
  const firstName = params.fullName.trim().split(/\s+/)[0] || "Member";
  const safeDisplayName = `${firstName}_${params.userId.replace(/-/g, "").slice(0, 6)}`;
  const cleanPhone = params.phone ? params.phone.replace(/\D/g, "") || null : null;

  await service.from("profiles").upsert(
    {
      id: params.userId,
      full_name: params.fullName.trim(),
      display_name: safeDisplayName,
      email: normalizedEmail,
      phone: cleanPhone,
      whatsapp_opt_in: Boolean(params.whatsappOptIn),
    },
    { onConflict: "id", ignoreDuplicates: true }
  );

  // Check if role already exists before inserting default 'member'
  const { data: existingRoles } = await service
    .from("user_roles")
    .select("role")
    .eq("user_id", params.userId);

  if (!existingRoles || existingRoles.length === 0) {
    await service.from("user_roles").insert({
      user_id: params.userId,
      role: "member",
    });
  }

  return { displayName: safeDisplayName };
}
