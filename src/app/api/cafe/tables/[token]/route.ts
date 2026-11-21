import { NextResponse } from 'next/server';
import { getTableByToken } from '@/lib/cafe/table-service';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

// Rate limit map: key = `${ip}-${token}` -> timestamps array
const rateLimitMap: Map<string, number[]> = new Map();

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const ip = request.headers.get('x-forwarded-for') || '127.0.0.1';
    const rateLimitKey = `${ip}-${token}`;

    // Sliding window rate limiting: max 30 requests/minute per device/token
    const now = Date.now();
    const windowStart = now - 60000;
    const history = (rateLimitMap.get(rateLimitKey) || []).filter((t) => t > windowStart);
    if (history.length >= 30) {
      return NextResponse.json(
        { success: false, error: 'Rate limit exceeded for this table session. Please wait.' },
        { status: 429 }
      );
    }
    history.push(now);
    rateLimitMap.set(rateLimitKey, history);

    const table = await getTableByToken(token);
    if (!table) {
      return NextResponse.json(
        { success: false, error: 'Invalid or inactive table QR code.' },
        { status: 404 }
      );
    }

    const supabase = await createClient();
    const { data: dbItems } = await supabase
      .from('menu_items')
      .select('id, name, description, price_inr, dietary_tags, image_url, is_available, display_order, menu_categories(name, slug, kitchen_station)')
      .order('display_order', { ascending: true });

    const menuItems = (dbItems || []).map((it: any) => {
      const cat = Array.isArray(it.menu_categories) ? it.menu_categories[0] : it.menu_categories;
      return {
        id: it.id,
        name: it.name,
        description: it.description || '',
        pricePaise: Math.round(Number(it.price_inr) * 100),
        priceInr: Number(it.price_inr),
        station: (cat?.kitchen_station || 'food') as 'food' | 'beverage' | 'dessert',
        category: cat?.name || 'Café',
        dietaryTags: it.dietary_tags || [],
        imageUrl: it.image_url || 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?q=80&w=800&auto=format&fit=crop',
        isAvailable: Boolean(it.is_available),
        modifiers: [],
      };
    });
    const featuredItem = menuItems.find((m) => m.isAvailable) || menuItems[0] || null;

    return NextResponse.json({
      success: true,
      table: {
        id: table.id,
        tableNumber: table.table_number,
        token: table.qr_code_token,
        capacity: table.capacity,
        status: table.status,
        activeOrderId: table.active_order_id,
      },
      featuredItem,
      menuItems,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Server error' },
      { status: 500 }
    );
  }
}
