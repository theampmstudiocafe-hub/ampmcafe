import { NextRequest, NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";

export async function GET() {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { supabase } = auth;
    const { data: reports, error } = await supabase
      .from("message_reports")
      .select(`
        id,
        message_id,
        reported_by,
        reason,
        status,
        created_at,
        community_messages (
          id,
          content,
          sender_display_name,
          sender_id,
          created_at,
          is_deleted
        ),
        profiles!message_reports_reported_by_fkey (
          full_name
        )
      `)
      .eq("status", "pending")
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const formatted = (reports || []).map((r: any) => ({
      id: r.id,
      message_id: r.message_id,
      reported_by: r.reported_by,
      reporter_name: r.profiles?.full_name || "Community Member",
      reason: r.reason,
      status: r.status,
      created_at: r.created_at,
      message: r.community_messages,
    }));

    return NextResponse.json(
      { success: true, reports: formatted },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { supabase, user } = auth;
    const body = await req.json();
    const { reportId, action, messageId, targetUserId, muteMinutes } = body;

    if (!reportId || !action) {
      return NextResponse.json(
        { error: "reportId and action are required" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (action === "dismiss") {
      await supabase
        .from("message_reports")
        .update({
          status: "dismissed",
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", reportId);

      return NextResponse.json(
        { success: true, message: "Report dismissed." },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === "delete_and_resolve") {
      if (messageId) {
        await supabase
          .from("community_messages")
          .update({
            is_deleted: true,
            deleted_by: user.id,
            deleted_at: new Date().toISOString(),
          })
          .eq("id", messageId);
      }

      await supabase
        .from("message_reports")
        .update({
          status: "action_taken",
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", reportId);

      return NextResponse.json(
        {
          success: true,
          message: "Message deleted and report marked resolved.",
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === "mute_and_resolve") {
      const minutes = Number(muteMinutes) || 1440;
      const mutedUntil = new Date(Date.now() + minutes * 60000).toISOString();

      if (targetUserId) {
        await supabase
          .from("profiles")
          .update({ muted_until: mutedUntil })
          .eq("id", targetUserId);

        await supabase.from("moderation_actions").insert({
          target_user_id: targetUserId,
          action_by: user.id,
          action_type: "mute",
          reason: "Report resolution mute",
          duration_minutes: minutes,
        });
      }

      if (messageId) {
        await supabase
          .from("community_messages")
          .update({
            is_deleted: true,
            deleted_by: user.id,
            deleted_at: new Date().toISOString(),
          })
          .eq("id", messageId);
      }

      await supabase
        .from("message_reports")
        .update({
          status: "action_taken",
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", reportId);

      return NextResponse.json(
        {
          success: true,
          message: `Member muted for ${minutes} mins and message removed.`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: "Unknown action" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
