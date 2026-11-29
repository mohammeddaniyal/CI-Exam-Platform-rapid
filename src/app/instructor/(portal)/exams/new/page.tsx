import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorServerSession } from '@/lib/security/instructor-server';
import { NewExamClient } from '@/components/instructor/new-exam-client';

export const dynamic = 'force-dynamic';

export default async function NewExamPage() {
  await requireInstructorServerSession('/instructor/exams/new');
  const approvedQuestions = await ExamRepository.listApprovedQuestionBankSummaries();

  return <NewExamClient approvedQuestions={approvedQuestions} />;
}
