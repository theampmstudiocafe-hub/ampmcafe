import { NextResponse } from 'next/server';
import { requireRole, NO_STORE_HEADERS } from '@/lib/auth/session';
import { STAFF_ROLES } from '@/lib/auth/roles';
import { toggleItemAvailability, getAllMenuItems } from '@/lib/cafe/menu-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireRole(STAFF_ROLES);
  if (!auth.ok) return auth.response;

  return NextResponse.json(
    {
      success: true,
      items: getAllMenuItems(),
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const auth = await requireRole(['owner', 'admin', 'manager', 'kitchen_staff']);
  if (!auth.ok) return auth.response;

  try {
    const callerRole = auth.user.role;
    const body = await request.json();
    const { itemId, modifierId } = body;

    if (!itemId) {
      return NextResponse.json(
        { success: false, error: 'itemId is required' },
        { status: 400 }
      );
    }

    const result = toggleItemAvailability(itemId, modifierId);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: `Item or modifier not found: ${itemId}` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      itemId,
      modifierId: modifierId || null,
      isAvailable: result.isAvailable,
      updatedByRole: callerRole,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to toggle availability' },
      { status: 500 }
    );
  }
}
