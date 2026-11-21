import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedSession, NO_STORE_HEADERS } from "@/lib/auth/session";
import { hasAnyRole } from "@/lib/auth/roles";
import { checkRateLimit } from "@/lib/services/rate-limiter";

const FALLBACK_MESSAGES = [
  {
    id: "msg-welcome-pinned",
    sender_display_name: "Ananya Kulkarni (Studio Guide)",
    content: "🙏 Namaste and welcome to our Koregaon Park Shala Satsang! We share daily class updates, café specials, and mindful wellness insights here. Please maintain sacred, respectful communication.",
    is_announcement: true,
    is_pinned: true,
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    isOwn: false,
  },
  {
    id: "msg-1",
    sender_display_name: "Rohan Deshmukh (Ashtanga Guide)",
    content: "Gentle reminder for tomorrow's 7:00 AM Mysore Practice: please arrive 10 minutes prior to set up your mat and begin ujjayi breathing.",
    is_announcement: true,
    is_pinned: false,
    created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
    isOwn: false,
  },
  {
    id: "msg-2",
    sender_display_name: "Priya S.",
    content: "The Yin Yoga & Sound Bath last night was sublime. My nervous system feels completely reset after a long week!",
    is_announcement: false,
    is_pinned: false,
    created_at: new Date(Date.now() - 3600000 * 3).toISOString(),
    isOwn: false,
  },
  {
    id: "msg-3",
    sender_display_name: "Karan M.",
    content: "Has anyone tried the new AM:PM Earth Bowl at Nourish Café? The turmeric tahini dressing is incredible 🥗",
    is_announcement: false,
    is_pinned: false,
    created_at: new Date(Date.now() - 3600000).toISOString(),
    isOwn: false,
  },
];

export async function GET(req: NextRequest) {
  try {
    const session = await getVerifiedSession();
    const supabase = session?.supabase || (await createClient());
    const user = session?.user || null;

    let isMuted = false;
    let mutedUntil: string | null = null;
    let canModerate = false;
    let canAnnounce = false;

    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("id, full_name, is_banned, muted_until")
        .eq("id", user.id)
        .maybeSingle();

      if (profile?.muted_until && new Date(profile.muted_until) > new Date()) {
        isMuted = true;
        mutedUntil = profile.muted_until;
      }
      canModerate = hasAnyRole(user.roles, ["trainer", "manager", "admin", "owner", "front_desk"]);
      canAnnounce = hasAnyRole(user.roles, ["trainer", "manager", "admin", "owner"]);
    }

    // 2. Fetch active messages from database (RLS enforced)
    const { data: dbMessages, error } = await supabase
      .from("community_messages")
      .select("id, sender_id, sender_display_name, content, is_announcement, is_pinned, created_at, is_deleted")
      .eq("is_deleted", false)
      .order("created_at", { ascending: true })
      .limit(100);

    let messages = FALLBACK_MESSAGES;

    if (!error && dbMessages && dbMessages.length > 0) {
      messages = dbMessages.map((msg) => ({
        id: msg.id,
        sender_display_name: msg.sender_display_name,
        content: msg.content,
        is_announcement: msg.is_announcement,
        is_pinned: msg.is_pinned,
        created_at: msg.created_at,
        isOwn: user ? user.id === msg.sender_id : false,
      }));
    }

    const pinnedAnnouncements = messages.filter((m) => m.is_pinned);

    return NextResponse.json(
      {
        success: true,
        messages,
        pinnedAnnouncements,
        currentUser: user
          ? {
              id: user.id,
              displayName: user.fullName || "Member",
              role: user.role,
              isMuted,
              mutedUntil,
              canModerate,
              canAnnounce,
            }
          : null,
      },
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
  try {
    const session = await getVerifiedSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required to participate in community chat" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const { supabase, user } = session;

    // 2. Check profile & ban/mute standing
    const { data: profile, error: profileErr } = await supabase
      .from("profiles")
      .select("id, full_name, is_banned, muted_until")
      .eq("id", user.id)
      .maybeSingle();

    if (profileErr || !profile) {
      return NextResponse.json({ error: "Member profile not found" }, { status: 404, headers: NO_STORE_HEADERS });
    }

    if (profile.is_banned) {
      return NextResponse.json(
        { error: "Your account is banned from posting in community chat." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (profile.muted_until && new Date(profile.muted_until) > new Date()) {
      return NextResponse.json(
        {
          error: `Your messaging privileges are paused until ${new Date(
            profile.muted_until
          ).toLocaleTimeString()}.`,
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    // 3. Rate limit: max 5 messages per 30 seconds
    const rateLimit = checkRateLimit({
      key: `community_chat:${user.id}`,
      limit: 5,
      windowSeconds: 30,
    });

    if (!rateLimit.success) {
      return NextResponse.json(
        {
          error: "You are posting too quickly. Please pause a moment before sending.",
          resetAt: rateLimit.resetAt,
        },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    // 4. Validate body
    const body = await req.json();
    const rawContent = (body.content || "").trim();

    if (!rawContent || rawContent.length === 0) {
      return NextResponse.json(
        { error: "Message content cannot be empty." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (rawContent.length > 1000) {
      return NextResponse.json(
        { error: "Message exceeds 1000 character limit." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const sanitizedContent = rawContent.replace(/<[^>]*>?/gm, "");

    // 5. Check announcement permissions from verified user_roles
    const canAnnounce = hasAnyRole(user.roles, ["trainer", "manager", "admin", "owner"]);
    const isAnnouncement = canAnnounce && Boolean(body.is_announcement);
    const isPinned = canAnnounce && Boolean(body.is_pinned);

    let displayName = profile.full_name || "Community Member";
    if (user.role === "trainer") {
      displayName += " (Studio Guide)";
    } else if (user.role === "admin" || user.role === "owner") {
      displayName += " (Shala Admin)";
    }

    // 6. Insert message via user-scoped RLS client
    const { data: inserted, error: insertErr } = await supabase
      .from("community_messages")
      .insert({
        sender_id: user.id,
        sender_display_name: displayName,
        content: sanitizedContent,
        is_announcement: isAnnouncement,
        is_pinned: isPinned,
        is_deleted: false,
      })
      .select()
      .single();

    if (insertErr) {
      return NextResponse.json(
        { error: insertErr.message },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: {
          id: inserted.id,
          sender_display_name: inserted.sender_display_name,
          content: inserted.content,
          is_announcement: inserted.is_announcement,
          is_pinned: inserted.is_pinned,
          created_at: inserted.created_at,
          isOwn: true,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
