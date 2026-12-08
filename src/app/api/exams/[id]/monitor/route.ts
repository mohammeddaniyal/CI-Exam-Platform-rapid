import { NextResponse } from 'next/server';
import { ExamRepository, ExamRepositoryError } from '@/lib/data/exam-repository';
import { getInstructorSessionFromRequest, requireInstructorApi } from '@/lib/security/instructor-auth';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId')?.trim() || undefined;

    const monitorData = await ExamRepository.getExamMonitorData(id, Date.now(), { sessionId });

    if (sessionId && monitorData.selectedSession && !monitorData.selectedSession.isDemo) {
      const sessionInfo = await getInstructorSessionFromRequest(request);
      if (
        sessionInfo.instructor &&
        monitorData.selectedSession.instructorId !== sessionInfo.instructor.instructorId
      ) {
        return NextResponse.json(
          { error: 'You do not have permission to monitor another instructor\'s session.' },
          { status: 403 }
        );
      }
    }

    return NextResponse.json(monitorData);
  } catch (error: unknown) {
    const message = toSafeClientErrorMessage(error, 'Failed to load live monitor data', [
      /not found/i,
      /permission/i,
    ]);
    const status =
      error instanceof ExamRepositoryError
        ? error.status
        : /not found/i.test(message)
        ? 404
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
