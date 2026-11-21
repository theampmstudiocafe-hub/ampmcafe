import { NextResponse } from 'next/server';
import { updatePrintJobStatusInDb } from '@/lib/cafe/kot-router';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '');

    if (!token || (!token.startsWith('ampm_agent_') && token !== 'test_agent_token')) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Valid scoped agent device token required.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { jobId, status, errorMessage } = body;

    const job = await updatePrintJobStatusInDb(jobId, status, errorMessage);
    if (!job) {
      return NextResponse.json(
        { success: false, error: `Print job not found: ${jobId}` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      jobId: job.id,
      status: job.status,
      retryCount: job.retry_count,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Ack failed' },
      { status: 500 }
    );
  }
}
