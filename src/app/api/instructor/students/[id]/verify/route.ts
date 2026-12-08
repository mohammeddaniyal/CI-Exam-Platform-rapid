import { NextResponse } from 'next/server';
import {
  ExamRepository,
  ExamRepositoryError,
  getDemoExamRepositoryAdapter,
  isDemoSessionId,
} from '@/lib/data/exam-repository';
import {
  getInstructorSessionFromRequest,
  requireInstructorApi,
  requireInstructorIdentityApi,
} from '@/lib/security/instructor-auth';
import { isDevelopmentDemoModeAllowed } from '@/utils/supabase/admin';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body = await request.json().catch(() => null);
    const status = body && typeof body === 'object' ? body.status : undefined;
    const sessionId =
      body && typeof body === 'object' && typeof body.sessionId === 'string'
        ? body.sessionId
        : undefined;

    if (status !== 'verified' && status !== 'pending') {
      return NextResponse.json(
        { error: 'Verification status must be verified or pending.' },
        { status: 400 }
      );
    }

    if (sessionId && isDemoSessionId(sessionId)) {
      const authError = await requireInstructorApi(request);
      if (authError) return authError;
      const student = await getDemoExamRepositoryAdapter().verifyStudentIdentity(
        id,
        'demo-inst-dev',
        status
      );
      return NextResponse.json({ student });
    }

    const identityResult = await requireInstructorIdentityApi(request);
    if (identityResult.errorResponse) {
      if (isDevelopmentDemoModeAllowed()) {
        const authErr = await requireInstructorApi(request);
        if (!authErr) {
          const demo = getDemoExamRepositoryAdapter();
          const demoStudent = await demo.getStudentProfileById(id);
          if (demoStudent) {
            const updated = await demo.verifyStudentIdentity(id, 'demo-inst-dev', status);
            return NextResponse.json({ student: updated });
          }
        }
      }
      return identityResult.errorResponse;
    }

    const sessionInfo = await getInstructorSessionFromRequest(request);
    const instructorId =
      identityResult.instructor?.instructorId || sessionInfo.instructor?.instructorId;
    if (!instructorId) {
      return NextResponse.json({ error: 'Instructor identity required.' }, { status: 403 });
    }

    const student = await ExamRepository.verifyStudentIdentity(id, instructorId, status);
    return NextResponse.json({ student });
  } catch (error: unknown) {
    const errStatus = error instanceof ExamRepositoryError ? error.status : 500;
    return NextResponse.json(
      {
        error: toSafeClientErrorMessage(error, 'Failed to update student verification.', [
          /not found/i,
          /authorized/i,
          /status/i,
        ]),
      },
      { status: errStatus }
    );
  }
}
