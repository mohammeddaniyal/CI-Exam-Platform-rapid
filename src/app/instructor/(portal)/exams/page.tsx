import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorServerSession } from '@/lib/security/instructor-server';
import { InstructorExamsClient } from '@/components/instructor/instructor-exams-client';

export const dynamic = 'force-dynamic';

export default async function InstructorExamsPage() {
  await requireInstructorServerSession('/instructor/exams');
  const exams = await ExamRepository.listExams();

  return <InstructorExamsClient initialExams={exams} />;
}
