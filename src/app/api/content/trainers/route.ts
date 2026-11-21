import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  try {
    const admin = await createClient();
    const slug = req.nextUrl.searchParams.get("slug");

    if (slug) {
      const { data: trainer, error } = await admin
        .from("trainers")
        .select("*")
        .eq("slug", slug)
        .eq("is_active", true)
        .maybeSingle();

      if (error || !trainer) {
        return NextResponse.json({ error: "Trainer not found" }, { status: 404 });
      }

      // Fetch upcoming sessions taught by this trainer
      const { data: upcomingSessions } = await admin
        .from("class_sessions")
        .select(`
          id,
          room,
          start_time,
          end_time,
          capacity,
          class_types (name, duration_minutes, color_hex)
        `)
        .eq("trainer_id", trainer.id)
        .gte("start_time", new Date().toISOString())
        .neq("status", "cancelled")
        .order("start_time", { ascending: true })
        .limit(6);

      return NextResponse.json({
        success: true,
        trainer: {
          ...trainer,
          upcomingSessions: upcomingSessions || [],
        },
      });
    }

    const { data: trainers, error } = await admin
      .from("trainers")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, trainers: trainers || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
