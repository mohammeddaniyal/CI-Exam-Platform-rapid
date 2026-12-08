import {
  ExamRepository,
  ExamRepositoryError,
  isDemoSessionId,
} from '@/lib/data/exam-repository';
import { requireInstructorServerSession } from '@/lib/security/instructor-server';
import { InstructorSessionDetailClient } from '@/components/instructor/instructor-session-detail-client';

export const dynamic = 'force-dynamic';

export default async function InstructorSessionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const sessionInfo = await requireInstructorServerSession(`/instructor/sessions/${id}`);

  let actorInstructorId = sessionInfo.instructor?.instructorId;
  if (isDemoSessionId(id)) {
    const demoSession = await ExamRepository.getExamSession(id);
    if (demoSession && demoSession.instructorId === 'demo-inst-dev') {
      actorInstructorId = 'demo-inst-dev';
    }
  }

  if (!actorInstructorId) {
    return (
      <InstructorSessionDetailClient
        initialSession={null}
        initialSubmissions={[]}
        errorMessage="Personal instructor account mapping is required to view session rosters. Configure INSTRUCTOR_KEY_DANIYAL / INSTRUCTOR_KEY_SACHIN and sign in with your personal key."
      />
    );
  }

  try {
    const detail = await ExamRepository.getExamSessionDetailForInstructor(
      id,
      actorInstructorId
    );
    return (
      <InstructorSessionDetailClient
        initialSession={detail?.session ?? null}
        initialSubmissions={detail?.submissions ?? []}
      />
    );
  } catch (error: unknown) {
    return (
      <InstructorSessionDetailClient
        initialSession={null}
        initialSubmissions={[]}
        errorMessage={
          error instanceof ExamRepositoryError
            ? error.message
            : 'Unable to load examination session details.'
        }
      />
    );
  }
}
