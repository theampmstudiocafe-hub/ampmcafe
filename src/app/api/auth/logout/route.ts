import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { NO_STORE_HEADERS } from "@/lib/auth/session";

export async function POST() {
  try {
    try {
      const supabase = await createServerClient();
      await supabase.auth.signOut();
    } catch {
      // Proceed to clear cookies even if upstream signOut fails
    }

    const response = NextResponse.json(
      { success: true, message: "Logged out successfully" },
      {
        headers: {
          ...NO_STORE_HEADERS,
          "Clear-Site-Data": '"cache"',
        },
      }
    );
    response.cookies.delete("ampm_session_user");
    response.cookies.delete("ampm_view_mode");
    return response;
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to log out" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
