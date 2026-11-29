import { ExamRepository } from '@/lib/data/exam-repository';
import { StudentExamEntryClient } from '@/components/exam/student-exam-entry-client';

export const dynamic = 'force-dynamic';

export default async function StudentExamLandingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const summary = await ExamRepository.getStudentExamSummary(id);

  return <StudentExamEntryClient examId={id} initialSummary={summary} />;
}
