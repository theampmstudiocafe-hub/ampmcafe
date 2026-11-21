import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  try {
    const admin = await createClient();
    const searchParams = req.nextUrl.searchParams;
    const trainerSlug = searchParams.get("trainer");
    const classSlug = searchParams.get("class");

    // Fetch scheduled upcoming sessions
    const { data: sessions, error } = await admin
      .from("class_sessions")
      .select(`
        id,
        room,
        start_time,
        end_time,
        capacity,
        status,
        notes,
        class_types!inner (
          id,
          name,
          slug,
          description,
          duration_minutes,
          color_hex,
          image_url
        ),
        trainers!inner (
          id,
          name,
          slug,
          specialties,
          media_urls
        )
      `)
      .gte("start_time", new Date().toISOString())
      .neq("status", "cancelled")
      .order("start_time", { ascending: true });

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    if (!sessions || sessions.length === 0) {
      return NextResponse.json({
        success: true,
        sessions: [],
      });
    }

    // Get booking counts for each session to compute remaining spots
    const sessionIds = sessions.map((s) => s.id);
    const { data: bookingCounts } = await admin
      .from("bookings")
      .select("session_id")
      .in("session_id", sessionIds)
      .eq("status", "confirmed");

    const countsMap = new Map<string, number>();
    bookingCounts?.forEach((b) => {
      if (b.session_id) {
        countsMap.set(b.session_id, (countsMap.get(b.session_id) || 0) + 1);
      }
    });

    const enrichedSessions = sessions.map((s) => {
      const bookedCount = countsMap.get(s.id) || 0;
      const spotsRemaining = Math.max(0, s.capacity - bookedCount);
      const isFull = spotsRemaining === 0;

      return {
        ...s,
        bookedCount,
        spotsRemaining,
        isFull,
      };
    });

    return NextResponse.json({
      success: true,
      sessions: enrichedSessions,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
