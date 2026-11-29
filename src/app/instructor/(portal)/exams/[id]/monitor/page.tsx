import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorServerSession } from '@/lib/security/instructor-server';
import { LiveMonitorClient, MonitorPayload } from '@/components/instructor/live-monitor-client';

export const dynamic = 'force-dynamic';

export default async function ExamLiveMonitorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireInstructorServerSession(`/instructor/exams/${id}/monitor`);

  let initialData: MonitorPayload | null = null;
  let initialError: string | null = null;
  try {
    initialData = (await ExamRepository.getExamMonitorData(id)) as MonitorPayload;
  } catch (err: unknown) {
    initialError = err instanceof Error ? err.message : 'Examination not found.';
  }

  return (
    <LiveMonitorClient
      examId={id}
      initialData={initialData}
      initialFetchedAtMs={Date.now()}
      initialError={initialError}
    />
  );
}
