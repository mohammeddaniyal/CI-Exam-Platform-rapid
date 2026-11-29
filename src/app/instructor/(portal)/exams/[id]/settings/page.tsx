import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorServerSession } from '@/lib/security/instructor-server';
import { ExamSettingsClient } from '@/components/instructor/exam-settings-client';

export const dynamic = 'force-dynamic';

export default async function ExamSettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireInstructorServerSession(`/instructor/exams/${id}/settings`);

  let initialData = null;
  let initialError: string | null = null;
  try {
    initialData = await ExamRepository.getExamSettingsSummary(id);
  } catch (err: unknown) {
    initialError = err instanceof Error ? err.message : 'Examination not found.';
  }

  return (
    <ExamSettingsClient
      examId={id}
      initialData={initialData}
      initialError={initialError}
    />
  );
}
