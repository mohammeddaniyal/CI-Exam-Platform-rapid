import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorServerSession } from '@/lib/security/instructor-server';
import { InstructorSubmissionDetailClient } from '@/components/instructor/instructor-submission-detail-client';

export const dynamic = 'force-dynamic';

export default async function InstructorSubmissionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireInstructorServerSession(`/instructor/submissions/${id}`);

  const detail = await ExamRepository.getInstructorSubmissionDetailData(id);

  return (
    <InstructorSubmissionDetailClient
      submissionId={id}
      initialSubmission={detail?.submission ?? null}
      initialExam={detail?.exam ?? null}
      initialAuditSummary={detail?.auditSummary ?? null}
      initialControlPayload={detail?.control ?? null}
      initialFetchedAtMs={Date.now()}
    />
  );
}
