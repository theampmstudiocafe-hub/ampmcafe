import { NextResponse } from 'next/server';
import { requireRole, NO_STORE_HEADERS } from '@/lib/auth/session';
import { ADMIN_ONLY_ROLES } from '@/lib/auth/roles';
import {
  loadPricingSettingsFromDb,
  savePricingSettingsToDb,
} from '@/lib/cafe/db-cafe-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireRole(['owner', 'admin', 'manager', 'front_desk']);
  if (!auth.ok) return auth.response;

  const settings = await loadPricingSettingsFromDb();
  return NextResponse.json(
    {
      success: true,
      settings,
      notice: 'Statutory GST classification and invoice numbering format are Pending CA Confirmation.',
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const auth = await requireRole(ADMIN_ONLY_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { foodGstPercent, serviceChargePercent, serviceChargeEnabled } = body;

    const updated = await savePricingSettingsToDb({
      ...(typeof foodGstPercent === 'number' ? { foodGstPercent } : {}),
      ...(typeof serviceChargePercent === 'number' ? { serviceChargePercent } : {}),
      ...(typeof serviceChargeEnabled === 'boolean' ? { serviceChargeEnabled } : {}),
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Pricing, GST and Service Charge settings persisted to database.',
        settings: updated,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update pricing settings' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
