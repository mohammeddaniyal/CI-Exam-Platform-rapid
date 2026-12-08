import { NextResponse } from 'next/server';
import {
  ExamRepositoryError,
  createAndStartDemoSession,
  resetDemoSessionsData,
} from '@/lib/data/exam-repository';
import {
  getInstructorSessionFromRequest,
  requireInstructorApi,
} from '@/lib/security/instructor-auth';
import { isDevelopmentDemoModeAllowed } from '@/utils/supabase/admin';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';

/**
 * Development-only demo session generator.
 * Stores all demo data strictly in the isolated local `.data-demo/` store,
 * NEVER touching Supabase CI-Exam-Portal-V1, and is unconditionally disabled in production.
 */
export async function POST(request: Request) {
  if (!isDevelopmentDemoModeAllowed()) {
    return NextResponse.json(
      { error: 'Development demo mode is strictly unavailable in production.' },
      { status: 403 }
    );
  }

  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const body = await request.json().catch(() => ({}));
    const safeBody = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const sessionInfo = await getInstructorSessionFromRequest(request);

    const examId =
      typeof safeBody.examId === 'string' && safeBody.examId.trim().length > 0
        ? safeBody.examId.trim()
        : undefined;
    const title =
      typeof safeBody.title === 'string' && safeBody.title.trim().length > 0
        ? safeBody.title.trim()
        : undefined;
    const durationMinutes =
      typeof safeBody.durationMinutes === 'number' && Number.isFinite(safeBody.durationMinutes)
        ? safeBody.durationMinutes
        : undefined;

    const result = await createAndStartDemoSession({
      examId,
      title,
      durationMinutes,
      instructorId: sessionInfo.instructor?.instructorId ?? 'demo-inst-dev',
    });

    return NextResponse.json({ ...result, isDemo: true }, { status: 201 });
  } catch (error: unknown) {
    const status = error instanceof ExamRepositoryError ? error.status : 400;
    return NextResponse.json(
      {
        error: toSafeClientErrorMessage(error, 'Failed to create development demo session', [
          /demo/i,
          /published/i,
          /Examination/i,
          /production/i,
        ]),
      },
      { status }
    );
  }
}

export async function DELETE(request: Request) {
  if (!isDevelopmentDemoModeAllowed()) {
    return NextResponse.json(
      { error: 'Development demo mode is strictly unavailable in production.' },
      { status: 403 }
    );
  }

  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    await resetDemoSessionsData();
    return NextResponse.json({ reset: true });
  } catch (error: unknown) {
    const status = error instanceof ExamRepositoryError ? error.status : 500;
    return NextResponse.json(
      { error: toSafeClientErrorMessage(error, 'Failed to clear development demo records') },
      { status }
    );
  }
}
