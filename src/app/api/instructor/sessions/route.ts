import { NextResponse } from 'next/server';
import { ExamRepository, ExamRepositoryError } from '@/lib/data/exam-repository';
import {
  getInstructorKeyConfigurationStatus,
  getInstructorSessionFromRequest,
  requireInstructorApi,
  requireInstructorIdentityApi,
} from '@/lib/security/instructor-auth';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';

export async function GET(request: Request) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(request.url);
    const examId = searchParams.get('examId') || undefined;
    const mineOnly = searchParams.get('mine') === '1';

    const sessionInfo = await getInstructorSessionFromRequest(request);
    const [sessions, allExams] = await Promise.all([
      ExamRepository.listExamSessions({
        examId,
        instructorId: mineOnly && sessionInfo.instructor ? sessionInfo.instructor.instructorId : undefined,
      }),
      ExamRepository.listExams(),
    ]);

    const publishedExams = allExams
      .filter((e) => e.status === 'published')
      .map((e) => ({
        id: e.id,
        title: e.title,
        description: e.description,
        durationMinutes: e.durationMinutes,
        totalMarks: e.totalMarks,
        focusMode: e.focusMode,
      }));

    return NextResponse.json({
      sessions,
      availableExams: publishedExams,
      currentInstructor: sessionInfo.instructor,
      authMode: sessionInfo.authMode,
      keyConfigStatus: getInstructorKeyConfigurationStatus(),
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: toSafeClientErrorMessage(error, 'Failed to list examination sessions') },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const identityResult = await requireInstructorIdentityApi(request);
  if (identityResult.errorResponse) return identityResult.errorResponse;
  const instructor = identityResult.instructor;

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    // Never trust client-supplied instructorId; explicitly reject cross-instructor impersonation
    if (
      typeof body.instructorId === 'string' &&
      body.instructorId.trim().length > 0 &&
      body.instructorId.trim() !== instructor.instructorId
    ) {
      return NextResponse.json(
        { error: 'Cannot create examination sessions on behalf of another instructor.' },
        { status: 403 }
      );
    }

    const examId = typeof body.examId === 'string' ? body.examId.trim() : '';
    if (!examId) {
      return NextResponse.json({ error: 'Valid examination selection is required.' }, { status: 400 });
    }

    const durationMinutes = Number(body.durationMinutes);
    if (!Number.isFinite(durationMinutes) || durationMinutes <= 0 || durationMinutes > 480) {
      return NextResponse.json(
        { error: 'Session duration must be between 1 and 480 minutes.' },
        { status: 400 }
      );
    }

    const session = await ExamRepository.createExamSession(
      {
        examId,
        title: typeof body.title === 'string' ? body.title : undefined,
        durationMinutes,
        allowReentry: Boolean(body.allowReentry),
        focusMode:
          body.focusMode && typeof body.focusMode === 'object' ? body.focusMode : undefined,
      },
      instructor.instructorId
    );

    return NextResponse.json({ session }, { status: 201 });
  } catch (error: unknown) {
    const status = error instanceof ExamRepositoryError ? error.status : 400;
    return NextResponse.json(
      {
        error: toSafeClientErrorMessage(error, 'Failed to create examination session', [
          /Examination/i,
          /duration/i,
          /published/i,
          /instructor/i,
        ]),
      },
      { status }
    );
  }
}
