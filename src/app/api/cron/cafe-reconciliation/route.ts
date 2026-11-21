import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { reconcileCafeTables } from '@/lib/cafe/table-service';
import { requireRole, NO_STORE_HEADERS } from '@/lib/auth/session';
import { MANAGEMENT_ROLES } from '@/lib/auth/roles';

export const dynamic = 'force-dynamic';

function hasValidCronSecret(request: Request): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected) return false;
  const authHeader = request.headers.get('authorization') || '';
  const provided = authHeader.replace(/^Bearer\s+/i, '');
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  // Allow either Vercel Cron Bearer CRON_SECRET or authenticated management staff
  if (!hasValidCronSecret(request)) {
    const auth = await requireRole(MANAGEMENT_ROLES);
    if (!auth.ok) return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const alertMinutes = Number(searchParams.get('alert_minutes')) || 5;

    const stats = await reconcileCafeTables(alertMinutes);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      reconciliation: {
        expiredHoldsReleased: stats.expiredHoldsReleased,
        unacceptedOrdersAlertedCount: stats.unacceptedOrdersAlerted.length,
        unacceptedOrdersAlerted: stats.unacceptedOrdersAlerted,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Reconciliation failed' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return GET(request);
}
