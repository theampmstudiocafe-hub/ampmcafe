import { NextResponse } from 'next/server';
import { requireRole, NO_STORE_HEADERS } from '@/lib/auth/session';
import { MANAGEMENT_ROLES } from '@/lib/auth/roles';
import { getAllTables, createOrUpdateTable } from '@/lib/cafe/table-service';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireRole(['owner', 'admin', 'manager', 'front_desk', 'kitchen_staff']);
  if (!auth.ok) return auth.response;

  try {
    const tables = await getAllTables();
    return NextResponse.json(
      {
        success: true,
        tables,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to list tables' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireRole(MANAGEMENT_ROLES);
  if (!auth.ok) return auth.response;

  try {

    const body = await request.json();
    const { tableNumber, capacity, qrCodeToken } = body;

    if (!tableNumber || !capacity) {
      return NextResponse.json(
        { success: false, error: 'tableNumber and capacity are required' },
        { status: 400 }
      );
    }

    const table = await createOrUpdateTable({
      tableNumber,
      capacity: Number(capacity),
      qrCodeToken,
    });

    return NextResponse.json({
      success: true,
      table,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to create table' },
      { status: 500 }
    );
  }
}
