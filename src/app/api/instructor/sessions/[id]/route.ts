import { NextResponse } from 'next/server';
import {
  ExamRepository,
  ExamRepositoryError,
  isDemoSessionId,
} from '@/lib/data/exam-repository';
import {
  getInstructorSessionFromRequest,
  requireInstructorApi,
  requireInstructorIdentityApi,
} from '@/lib/security/instructor-auth';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';

async function resolveSessionActorId(
  request: Request,
  sessionId: string
): Promise<{ instructorId: string; errorResponse?: never } | { instructorId?: never; errorResponse: NextResponse }> {
  if (isDemoSessionId(sessionId)) {
    const authError = await requireInstructorApi(request);
    if (authError) return { errorResponse: authError };
    const sessionInfo = await getInstructorSessionFromRequest(request);
    const demoSession = await ExamRepository.getExamSession(sessionId);
    if (!demoSession) {
      return {
        errorResponse: NextResponse.json({ error: 'Examination session not found.' }, { status: 404 }),
      };
    }
    if (demoSession.instructorId === 'demo-inst-dev') {
      return { instructorId: 'demo-inst-dev' };
    }
    if (sessionInfo.instructor) {
      return { instructorId: sessionInfo.instructor.instructorId };
    }
    return { instructorId: demoSession.instructorId };
  }

  const identityResult = await requireInstructorIdentityApi(request);
  if (identityResult.errorResponse) return { errorResponse: identityResult.errorResponse };
  return { instructorId: identityResult.instructor.instructorId };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const actor = await resolveSessionActorId(request, id);
  if (actor.errorResponse) return actor.errorResponse;

  try {
    const detail = await ExamRepository.getExamSessionDetailForInstructor(id, actor.instructorId);

    if (!detail) {
      return NextResponse.json({ error: 'Examination session not found.' }, { status: 404 });
    }

    return NextResponse.json(detail);
  } catch (error: unknown) {
    const status = error instanceof ExamRepositoryError ? error.status : 500;
    return NextResponse.json(
      {
        error: toSafeClientErrorMessage(error, 'Failed to load examination session details', [
          /permission/i,
          /session/i,
        ]),
      },
      { status }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const actor = await resolveSessionActorId(request, id);
  if (actor.errorResponse) return actor.errorResponse;

  try {
    const body = await request.json().catch(() => null);
    const action = body && typeof body === 'object' ? body.action : undefined;

    if (action === 'start') {
      const result = await ExamRepository.startExamSession(id, actor.instructorId);
      return NextResponse.json(result);
    }

    if (action === 'regenerate') {
      const result = await ExamRepository.regenerateExamSessionCredentials(id, actor.instructorId);
      return NextResponse.json(result);
    }

    if (action === 'close') {
      const session = await ExamRepository.closeExamSession(id, actor.instructorId);
      return NextResponse.json({ session });
    }

    return NextResponse.json(
      { error: 'Unsupported session action. Expected start, regenerate, or close.' },
      { status: 400 }
    );
  } catch (error: unknown) {
    const status = error instanceof ExamRepositoryError ? error.status : 400;
    return NextResponse.json(
      {
        error: toSafeClientErrorMessage(error, 'Failed to update examination session', [
          /permission/i,
          /session/i,
          /draft/i,
          /closed/i,
          /published/i,
          /active/i,
        ]),
      },
      { status }
    );
  }
}
