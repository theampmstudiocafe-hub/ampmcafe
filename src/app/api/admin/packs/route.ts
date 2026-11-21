import { NextRequest, NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { ADMIN_ONLY_ROLES } from "@/lib/auth/roles";

const PACK_READ_ROLES = ["owner", "admin", "manager", "front_desk"] as const;

export async function GET() {
  const auth = await requireRole(PACK_READ_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { supabase } = auth;
    const { data: packs, error } = await supabase
      .from("pack_types")
      .select("*")
      .order("display_order", { ascending: true });

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, packs: packs || [] },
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
  const auth = await requireRole(ADMIN_ONLY_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { supabase } = auth;
    const body = await req.json();

    const {
      name,
      description,
      price_inr,
      credits,
      validity_days,
      active = true,
      display_order = 1,
    } = body;

    if (!name || !price_inr || !credits || !validity_days) {
      return NextResponse.json(
        { error: "Name, price, credits, and validity days are required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const newPackData = {
      name: String(name).trim(),
      description: description ? String(description).trim() : null,
      price_inr: Number(price_inr),
      credits: Number(credits),
      validity_days: Number(validity_days),
      active: Boolean(active),
      display_order: Number(display_order) || 1,
    };

    const { data: createdPack, error: insertErr } = await supabase
      .from("pack_types")
      .insert(newPackData)
      .select()
      .single();

    if (insertErr) {
      return NextResponse.json(
        { error: insertErr.message },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, pack: createdPack },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(ADMIN_ONLY_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { supabase } = auth;
    const body = await req.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json(
        { error: "Pack ID is required" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { data: updatedPack, error: updateErr } = await supabase
      .from("pack_types")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (updateErr) {
      return NextResponse.json(
        { error: updateErr.message },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, pack: updatedPack },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
