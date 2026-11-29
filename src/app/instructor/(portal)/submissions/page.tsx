import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorServerSession } from '@/lib/security/instructor-server';
import { InstructorSubmissionsClient } from '@/components/instructor/instructor-submissions-client';

export const dynamic = 'force-dynamic';

export default async function SubmissionsListPage() {
  await requireInstructorServerSession('/instructor/submissions');
  const [submissions, allExams] = await Promise.all([
    ExamRepository.listSubmissionSummaries(),
    ExamRepository.listExams(),
  ]);
  const examTitles = allExams.map((e) => ({
    id: e.id,
    title: e.title,
  }));

  return (
    <InstructorSubmissionsClient
      initialSubmissions={submissions}
      examTitles={examTitles}
    />
  );
}
