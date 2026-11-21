import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { STAFF_ROLES } from "@/lib/auth/roles";

const VIEW_MODE_COOKIE = "ampm_view_mode";

const ViewModeSchema = z.object({
  mode: z.enum(["customer", "pms"]),
});

/**
 * Allows authenticated staff to toggle between the PMS dashboard and the
 * public customer view at "/" without changing permissions or logging out.
 * Login always clears this cookie so staff default back to the PMS dashboard.
 */
export async function POST(req: NextRequest) {
  const auth = await requireRole(STAFF_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = ViewModeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid view mode. Expected 'customer' or 'pms'." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { mode } = parsed.data;
    const response = NextResponse.json(
      { success: true, mode, role: auth.user.role },
      { headers: NO_STORE_HEADERS }
    );

    if (mode === "customer") {
      response.cookies.set(VIEW_MODE_COOKIE, "customer", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 12, // 12 hours max before reverting to PMS
      });
    } else {
      response.cookies.delete(VIEW_MODE_COOKIE);
    }

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update view mode" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
