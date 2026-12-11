import { NextResponse } from 'next/server';
import { requireRole, NO_STORE_HEADERS } from '@/lib/auth/session';
import { STAFF_ROLES } from '@/lib/auth/roles';
import { createServiceRoleClient } from '@/lib/supabase/service-role';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireRole(['owner', 'kitchen_staff', 'cafe_front_desk']);
  if (!auth.ok) return auth.response;

  const { data: rows, error } = await auth.supabase
    .from('menu_items')
    .select('id, name, description, price_inr, is_available, display_order, menu_categories(name, kitchen_station)')
    .order('display_order', { ascending: true });

  if (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const items = (rows || []).map((r: any) => {
    const cat = Array.isArray(r.menu_categories) ? r.menu_categories[0] : r.menu_categories;
    return {
      id: r.id,
      name: r.name,
      description: r.description || '',
      pricePaise: Math.round(Number(r.price_inr) * 100),
      station: cat?.kitchen_station || 'food',
      category: cat?.name || 'Café',
      isAvailable: Boolean(r.is_available),
      modifiers: [],
    };
  });

  return NextResponse.json(
    {
      success: true,
      items,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const auth = await requireRole(['owner', 'kitchen_staff']);
  if (!auth.ok) return auth.response;

  try {
    const callerRole = auth.user.role;
    const body = await request.json();
    const { itemId, isAvailable } = body;

    if (!itemId) {
      return NextResponse.json(
        { success: false, error: 'itemId is required' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const db = createServiceRoleClient();
    const { data: existing } = await db
      .from('menu_items')
      .select('id, is_available')
      .eq('id', itemId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { success: false, error: `Menu item not found: ${itemId}` },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const nextAvailable =
      typeof isAvailable === 'boolean' ? isAvailable : !existing.is_available;

    const { error: updErr } = await db
      .from('menu_items')
      .update({ is_available: nextAvailable })
      .eq('id', itemId);

    if (updErr) {
      return NextResponse.json(
        { success: false, error: updErr.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        itemId,
        isAvailable: nextAvailable,
        updatedByRole: callerRole,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to toggle availability' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
