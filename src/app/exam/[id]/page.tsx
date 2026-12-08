import { cookies } from 'next/headers';
import { ExamRepository } from '@/lib/data/exam-repository';
import { StudentExamEntryClient } from '@/components/exam/student-exam-entry-client';
import {
  STUDENT_ATTEMPT_COOKIE_NAME,
  parseAttemptCookieValue,
  verifyAttemptSecretForSubmission,
} from '@/lib/security/student-attempt-auth';

export const dynamic = 'force-dynamic';

export default async function StudentExamLandingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cookieStore = await cookies();
  const rawAttemptCookie = cookieStore.get(STUDENT_ATTEMPT_COOKIE_NAME)?.value;
  const parsedAttempt = parseAttemptCookieValue(rawAttemptCookie);

  if (parsedAttempt && rawAttemptCookie) {
    const existingSub = await ExamRepository.getSubmission(parsedAttempt.submissionId);
    if (
      existingSub &&
      existingSub.examId === id &&
      verifyAttemptSecretForSubmission(rawAttemptCookie, existingSub)
    ) {
      const summary = await ExamRepository.getStudentExamSummary(id);
      return (
        <StudentExamEntryClient
          examId={id}
          initialSummary={summary}
          resumableSubmissionId={existingSub.id}
        />
      );
    }
  }

  return (
    <StudentExamEntryClient
      examId={id}
      initialSummary={null}
      invitationRequired
    />
  );
}
