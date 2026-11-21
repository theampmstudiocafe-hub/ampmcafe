import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { hasAnyRole } from "@/lib/auth/roles";
import { fetchTrainerScopedMembers } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireRole(["owner", "admin", "manager", "front_desk", "trainer"]);
  if (!auth.ok) return auth.response;

  try {
    const { supabase, user } = auth;
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const filter = searchParams.get("filter") || "all";

    const isTrainer = !hasAnyRole(user.roles, ["owner", "admin", "manager", "front_desk"]);

    let membersList: any[] = [];

    if (isTrainer) {
      // Strictly scoped to members attending this trainer's classes with PII stripped
      membersList = await fetchTrainerScopedMembers(user.id);
    } else {
      // Owner, Admin, Manager, Front Desk -> user-scoped RLS client
      const [
        { data: profiles, error: profErr },
        { data: packs, error: packErr },
        { data: bookings, error: bookErr },
        { data: trials, error: trialErr },
        { data: payments },
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, display_name, email, phone, is_banned, muted_until, created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("user_packs")
          .select("id, user_id, initial_credits, remaining_credits, expires_at, status, pack_types(name)")
          .order("expires_at", { ascending: false }),
        supabase
          .from("bookings")
          .select("id, user_id, status, cancellation_reason, created_at, class_sessions(start_time, class_types(name))")
          .order("created_at", { ascending: false }),
        supabase
          .from("trial_usage")
          .select("user_id, is_flagged_duplicate, is_revoked"),
        // Payments RLS permits owner/admin; returns empty cleanly for manager/front_desk
        supabase
          .from("payments")
          .select("user_id, amount_inr, status")
          .eq("status", "captured"),
      ]);

      if (profErr) {
        return NextResponse.json(
          { success: false, error: profErr.message },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
      if (packErr) {
        return NextResponse.json(
          { success: false, error: packErr.message },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
      if (bookErr) {
        return NextResponse.json(
          { success: false, error: bookErr.message },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
      if (trialErr) {
        return NextResponse.json(
          { success: false, error: trialErr.message },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      const packsByUser = new Map<string, any[]>();
      for (const pk of packs || []) {
        const arr = packsByUser.get(pk.user_id) || [];
        arr.push(pk);
        packsByUser.set(pk.user_id, arr);
      }

      const bookingsByUser = new Map<string, any[]>();
      for (const b of bookings || []) {
        const arr = bookingsByUser.get(b.user_id) || [];
        arr.push(b);
        bookingsByUser.set(b.user_id, arr);
      }

      const trialByUser = new Map<string, any>();
      for (const t of trials || []) {
        trialByUser.set(t.user_id, t);
      }

      const spendByUser = new Map<string, number>();
      for (const pay of payments || []) {
        if (!pay.user_id) continue;
        spendByUser.set(
          pay.user_id,
          (spendByUser.get(pay.user_id) || 0) + Number(pay.amount_inr || 0)
        );
      }

      membersList = (profiles || []).map((p: any) => {
        const userPacks = packsByUser.get(p.id) || [];
        const activePacks = userPacks
          .filter((pk) => pk.status === "active" && Number(pk.remaining_credits || 0) > 0)
          .map((pk: any) => ({
            pack_id: pk.id,
            name: pk.pack_types?.name || "Class Pack",
            credits_remaining: Number(pk.remaining_credits || 0),
            total_credits: Number(pk.initial_credits || 0),
            expires_at: pk.expires_at,
          }));

        const totalActiveCredits = activePacks.reduce(
          (sum: number, pk: any) => sum + pk.credits_remaining,
          0
        );

        const userBookings = bookingsByUser.get(p.id) || [];
        const attended = userBookings.filter((b) => b.status === "attended").length;
        const lateOrNoShow = userBookings.filter(
          (b) =>
            b.status === "no_show" ||
            (b.status === "cancelled" &&
              String(b.cancellation_reason || "").toLowerCase().includes("late"))
        ).length;
        const cancelledInWindow = userBookings.filter(
          (b) =>
            b.status === "cancelled" &&
            !String(b.cancellation_reason || "").toLowerCase().includes("late")
        ).length;

        const trial = trialByUser.get(p.id);
        const trialStatus = !trial
          ? "eligible"
          : trial.is_flagged_duplicate
          ? "flagged_duplicate"
          : "used";

        const isMuted = Boolean(
          p.muted_until && new Date(p.muted_until).getTime() > Date.now()
        );
        const moderationStatus = p.is_banned ? "banned" : isMuted ? "muted" : "active";

        return {
          id: p.id,
          full_name: p.full_name,
          display_name: p.full_name || p.display_name,
          handle: p.display_name,
          email: p.email,
          phone: p.phone || null,
          date_joined: p.created_at ? String(p.created_at).slice(0, 10) : null,
          lifetime_spend_inr: spendByUser.get(p.id) || 0,
          trial_status: trialStatus,
          moderation_status: moderationStatus,
          muted_until: p.muted_until || null,
          total_credits_remaining: totalActiveCredits,
          attendance: {
            total_booked: userBookings.length,
            attended,
            cancelled_in_window: cancelledInWindow,
            late_cancelled_no_show: lateOrNoShow,
          },
          emergency_contact: null,
          active_packs: activePacks,
          recent_bookings: userBookings.slice(0, 5).map((b: any) => ({
            booking_id: b.id,
            session_title: b.class_sessions?.class_types?.name || "Yoga Session",
            date: b.class_sessions?.start_time
              ? String(b.class_sessions.start_time).slice(0, 10)
              : String(b.created_at).slice(0, 10),
            status: b.status,
          })),
        };
      });
    }

    const filtered = membersList.filter((m) => {
      if (search) {
        const haystacks = [
          String(m.display_name || "").toLowerCase(),
          String(m.full_name || "").toLowerCase(),
          !isTrainer ? String(m.email || "").toLowerCase() : "",
          !isTrainer ? String(m.phone || "").toLowerCase() : "",
        ];
        if (!haystacks.some((h) => h.includes(search))) return false;
      }

      if (filter === "active_pack") return (m.active_packs || []).length > 0;
      if (filter === "trial") return m.trial_status !== "used";
      if (filter === "flagged") return m.trial_status === "flagged_duplicate";
      if (filter === "moderated") return m.moderation_status !== "active";
      return true;
    });

    return NextResponse.json(
      {
        success: true,
        members: filtered,
        caller_role: user.role,
        trainer_privacy_applied: isTrainer,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch members directory" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
