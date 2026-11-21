import { NextResponse } from 'next/server';
import { requireRole, NO_STORE_HEADERS } from '@/lib/auth/session';
import { manualClearTable } from '@/lib/cafe/table-service';

export const dynamic = 'force-dynamic';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['owner', 'admin', 'manager', 'front_desk']);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const callerRole = auth.user.role;
    const staffName = auth.user.fullName;

    const result = await manualClearTable(id, `${staffName} (${callerRole})`);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.message },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: result.message,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to clear table' },
      { status: 500 }
    );
  }
}
