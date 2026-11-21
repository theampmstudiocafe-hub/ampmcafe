import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import {
  createFeedbackInDb,
  fetchStudioAuditLogs,
  updateFeedbackStatusInDb,
} from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

const ALLOWED_TARGET_TYPES = ["booking", "cafe_order", "trainer", "overall"] as const;
const ALLOWED_STATUSES = ["pending", "reviewed", "resolved"] as const;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TARGET_LABELS: Record<string, string> = {
  booking: "Yoga Class Session",
  trainer: "Studio Instructor",
  cafe_order: "Nourish Café Order",
  overall: "Studio Experience",
};

export async function GET(request: Request) {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { supabase } = auth;
    const { searchParams } = new URL(request.url);
    const targetType = searchParams.get("target_type");
    const status = searchParams.get("status");
    const sentiment = searchParams.get("sentiment");

    // Read all real feedback rows via user-scoped RLS client (is_management policy)
    const { data: rows, error } = await supabase
      .from("feedback")
      .select(`
        id,
        user_id,
        target_type,
        target_id,
        rating,
        tags,
        comments,
        source,
        sentiment,
        status,
        created_at,
        profiles (
          full_name,
          display_name,
          email
        )
      `)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const allRows = rows || [];
    const feedbackIds = allRows.map((r: any) => r.id);

    // Hydrate persisted resolution notes & actor from audit_logs
    const resolutionMap = new Map<
      string,
      { resolution_notes?: string; resolved_by?: string; resolved_at?: string }
    >();
    if (feedbackIds.length > 0) {
      const audits = await fetchStudioAuditLogs({
        resourceTable: "feedback",
        resourceIds: feedbackIds,
        actions: ["feedback_status_updated"],
        limit: 500,
      });

      for (const a of audits) {
        if (!a.resource_id || resolutionMap.has(a.resource_id)) continue;
        const nd = (a.new_data || {}) as Record<string, any>;
        resolutionMap.set(a.resource_id, {
          resolution_notes: nd.resolution_notes || undefined,
          resolved_by: nd.resolved_by || undefined,
          resolved_at: nd.resolved_at || a.created_at,
        });
      }
    }

    const mapped = allRows.map((r: any) => {
      const derivedSentiment =
        r.sentiment || (r.rating >= 4 ? "positive" : r.rating <= 2 ? "negative" : "neutral");
      const auditMeta = resolutionMap.get(r.id);

      return {
        id: r.id,
        user_id: r.user_id,
        user_name: r.profiles?.full_name || r.profiles?.display_name || "Anonymous Member",
        user_email: r.profiles?.email || "",
        target_type: r.target_type,
        target_id: r.target_id,
        target_title: TARGET_LABELS[r.target_type] || "Studio Feedback",
        rating: Number(r.rating),
        sentiment: derivedSentiment,
        tags: Array.isArray(r.tags) ? r.tags : [],
        comments: r.comments || "",
        source: r.source || "web",
        status: r.status || "pending",
        created_at: r.created_at,
        resolution_notes: r.resolution_notes ?? auditMeta?.resolution_notes,
        resolved_by: auditMeta?.resolved_by,
        resolved_at: r.resolved_at ?? auditMeta?.resolved_at,
      };
    });

    let filtered = mapped;
    if (targetType && targetType !== "all") {
      filtered = filtered.filter((f) => f.target_type === targetType);
    }
    if (status && status !== "all") {
      filtered = filtered.filter((f) => f.status === status);
    }
    if (sentiment && sentiment !== "all") {
      filtered = filtered.filter((f) => f.sentiment === sentiment);
    }

    const totalCount = mapped.length;
    const totalRatings = mapped.reduce((acc, f) => acc + f.rating, 0);
    const avgRating = totalCount > 0 ? Number((totalRatings / totalCount).toFixed(2)) : 0;
    const positiveCount = mapped.filter((f) => f.rating >= 4).length;
    const csatPct = totalCount > 0 ? Number(((positiveCount / totalCount) * 100).toFixed(1)) : 0;
    const pendingCount = mapped.filter((f) => f.status === "pending").length;
    const resolvedCount = mapped.filter((f) => f.status === "resolved").length;

    return NextResponse.json(
      {
        success: true,
        feedback: filtered,
        metrics: {
          average_rating: avgRating,
          total_feedback_count: totalCount,
          csat_score_pct: csatPct,
          pending_review_count: pendingCount,
          resolved_count: resolvedCount,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch customer feedback" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const {
      user_id,
      target_type = "overall",
      target_id,
      rating,
      comments,
      tags = [],
      source = "web",
    } = body || {};

    if (!ALLOWED_TARGET_TYPES.includes(target_type)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid target_type. Allowed: ${ALLOWED_TARGET_TYPES.join(", ")}`,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const numRating = Number(rating);
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return NextResponse.json(
        { success: false, error: "Rating must be an integer between 1 and 5." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!comments || typeof comments !== "string" || comments.trim().length < 3) {
      return NextResponse.json(
        { success: false, error: "Feedback comments (minimum 3 characters) are required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (user_id && !UUID_REGEX.test(String(user_id))) {
      return NextResponse.json(
        { success: false, error: "Invalid user_id (UUID expected)." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (target_id && !UUID_REGEX.test(String(target_id))) {
      return NextResponse.json(
        { success: false, error: "Invalid target_id (UUID expected)." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = await createFeedbackInDb({
      userId: user_id || null,
      targetType: target_type,
      targetId: target_id || null,
      rating: numRating,
      comments,
      tags: Array.isArray(tags) ? tags.map(String) : [],
      source: typeof source === "string" ? source : "web",
      actorId: auth.user.id,
      actorRole: auth.user.role,
    });

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        feedback: result.feedback,
        message: "Feedback saved to database.",
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to save feedback" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { id, status, resolution_notes } = body || {};

    if (!id || !UUID_REGEX.test(String(id))) {
      return NextResponse.json(
        { success: false, error: "Valid feedback id (UUID) is required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!status || !ALLOWED_STATUSES.includes(status)) {
      return NextResponse.json(
        {
          success: false,
          error: `Valid status is required (${ALLOWED_STATUSES.join(" | ")}).`,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (
      status === "resolved" &&
      resolution_notes !== undefined &&
      typeof resolution_notes === "string" &&
      resolution_notes.trim().length > 0 &&
      resolution_notes.trim().length < 3
    ) {
      return NextResponse.json(
        { success: false, error: "Resolution notes must be at least 3 characters if provided." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = await updateFeedbackStatusInDb({
      feedbackId: String(id),
      status,
      resolutionNotes: typeof resolution_notes === "string" ? resolution_notes : null,
      actorId: auth.user.id,
      actorRole: auth.user.role,
      actorName: auth.user.fullName,
    });

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        feedback: result.feedback,
        message: `Feedback status updated to '${status}'.`,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to update feedback" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
