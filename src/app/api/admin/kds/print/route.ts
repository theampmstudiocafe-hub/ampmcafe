import { NextResponse } from 'next/server';
import { requireRole, NO_STORE_HEADERS } from '@/lib/auth/session';
import {
  listQueuedPrintJobsFromDb,
  updatePrintJobStatusInDb,
} from '@/lib/cafe/kot-router';
import { renderStructuredJobToAscii } from '@/lib/hardware/escpos';

export const dynamic = 'force-dynamic';

const PRINT_ROLES = ['owner', 'admin', 'manager', 'kitchen_staff', 'front_desk'] as const;

export async function GET(request: Request) {
  const auth = await requireRole(PRINT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const target = searchParams.get('target');

    const jobs = await listQueuedPrintJobsFromDb(target);
    const rendered = jobs.map((job) => ({
      ...job,
      escposAscii: renderStructuredJobToAscii(
        job.job_data,
        job.printer_target === 'printer_pos' ? 32 : 48
      ),
    }));

    return NextResponse.json(
      {
        success: true,
        jobs: rendered,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Print queue error' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireRole(PRINT_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { jobId, status, errorMessage } = body;

    const job = await updatePrintJobStatusInDb(jobId, status, errorMessage);
    if (!job) {
      return NextResponse.json(
        { success: false, error: `Print job ${jobId} not found` },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        job: {
          id: job.id,
          status: job.status,
          retryCount: job.retry_count,
          errorMessage: job.error_message,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Print update error' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
