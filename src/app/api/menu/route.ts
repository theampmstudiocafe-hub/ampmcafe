import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const admin = await createClient();

    // 1. Fetch active categories
    const { data: categories, error: catError } = await admin
      .from("menu_categories")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (catError) {
      return NextResponse.json(
        { success: false, error: catError.message },
        { status: 500 }
      );
    }

    if (!categories || categories.length === 0) {
      return NextResponse.json({
        success: true,
        categories: [],
      });
    }

    // 2. Fetch available menu items
    const { data: items, error: itemError } = await admin
      .from("menu_items")
      .select("*")
      .eq("is_available", true)
      .order("display_order", { ascending: true });

    // Group items by category
    const categorized = categories.map((cat) => ({
      ...cat,
      items: (items || []).filter((item) => item.category_id === cat.id),
    }));

    return NextResponse.json({
      success: true,
      categories: categorized,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
