import { ExamRepository, ExamRepositoryError } from '@/lib/data/exam-repository';
import { requireInstructorServerSession } from '@/lib/security/instructor-server';
import { LiveMonitorClient, MonitorPayload } from '@/components/instructor/live-monitor-client';

export const dynamic = 'force-dynamic';

export default async function ExamLiveMonitorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sessionId?: string }>;
}) {
  const { id } = await params;
  const resolvedSearch = await searchParams;
  const sessionId = resolvedSearch?.sessionId?.trim() || undefined;
  const redirectPath = sessionId
    ? `/instructor/exams/${id}/monitor?sessionId=${encodeURIComponent(sessionId)}`
    : `/instructor/exams/${id}/monitor`;

  const sessionInfo = await requireInstructorServerSession(redirectPath);

  let initialData: MonitorPayload | null = null;
  let initialError: string | null = null;
  try {
    const loaded = (await ExamRepository.getExamMonitorData(id, Date.now(), {
      sessionId,
    })) as MonitorPayload;
    if (
      sessionId &&
      loaded.selectedSession &&
      !loaded.selectedSession.isDemo &&
      sessionInfo.instructor &&
      loaded.selectedSession.instructorId !== sessionInfo.instructor.instructorId
    ) {
      initialError = 'You do not have permission to monitor another instructor\'s session.';
    } else {
      initialData = loaded;
    }
  } catch (err: unknown) {
    initialError =
      err instanceof ExamRepositoryError || err instanceof Error
        ? err.message
        : 'Examination not found.';
  }

  return (
    <LiveMonitorClient
      examId={id}
      initialSessionId={sessionId}
      initialData={initialData}
      initialFetchedAtMs={Date.now()}
      initialError={initialError}
    />
  );
}
