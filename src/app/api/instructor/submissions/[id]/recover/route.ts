import { NextResponse } from 'next/server';
import {
  ExamRepository,
  ExamRepositoryError,
  isDemoSubmissionId,
} from '@/lib/data/exam-repository';
import {
  getInstructorSessionFromRequest,
  requireInstructorApi,
  requireInstructorIdentityApi,
} from '@/lib/security/instructor-auth';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';
import { omitServerSubmissionSecrets } from '@/lib/security/student-attempt-auth';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  let actorInstructorId: string;
  if (isDemoSubmissionId(id)) {
    const authErr = await requireInstructorApi(request);
    if (authErr) return authErr;
    const sub = await ExamRepository.getSubmission(id);
    if (!sub) {
      return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
    }
    const sess = sub.examSessionId ? await ExamRepository.getExamSession(sub.examSessionId) : undefined;
    const sessionInfo = await getInstructorSessionFromRequest(request);
    actorInstructorId =
      sess?.instructorId || sessionInfo.instructor?.instructorId || 'demo-inst-dev';
  } else {
    const identityResult = await requireInstructorIdentityApi(request);
    if (identityResult.errorResponse) return identityResult.errorResponse;
    actorInstructorId = identityResult.instructor.instructorId;
  }

  try {
    const updated = await ExamRepository.authorizeAttemptRecovery(id, actorInstructorId);
    return NextResponse.json({
      submission: omitServerSubmissionSecrets(updated),
      recoveryAuthorizedAt: updated.recoveryAuthorizedAt,
    });
  } catch (error: unknown) {
    const status = error instanceof ExamRepositoryError ? error.status : 500;
    return NextResponse.json(
      {
        error: toSafeClientErrorMessage(error, 'Failed to authorize attempt recovery.', [
          /not found/i,
          /permission/i,
          /cannot/i,
          /recovery/i,
          /in-progress/i,
          /submitted/i,
        ]),
      },
      { status }
    );
  }
}
