import { cookies } from 'next/headers';
import { ExamRepository } from '@/lib/data/exam-repository';
import { StudentExamEntryClient } from '@/components/exam/student-exam-entry-client';
import {
  STUDENT_ATTEMPT_COOKIE_NAME,
  getAttemptCookieName,
  parseAttemptCookieValue,
  verifyAttemptSecretForSubmission,
} from '@/lib/security/student-attempt-auth';

export const dynamic = 'force-dynamic';

export default async function StudentExamLandingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ sub?: string }>;
}) {
  const { id } = await params;
  const resolvedSearch = searchParams ? await searchParams : {};
  const requestedSubId = resolvedSearch.sub?.trim();
  const cookieStore = await cookies();

  const candidateCookies = requestedSubId
    ? [
        cookieStore.get(getAttemptCookieName(requestedSubId))?.value,
        cookieStore.get(STUDENT_ATTEMPT_COOKIE_NAME)?.value,
      ]
    : [
        cookieStore.get(STUDENT_ATTEMPT_COOKIE_NAME)?.value,
        ...cookieStore
          .getAll()
          .filter((c) => c.name.startsWith(`${STUDENT_ATTEMPT_COOKIE_NAME}_`))
          .map((c) => c.value),
      ];

  for (const rawAttemptCookie of candidateCookies) {
    if (!rawAttemptCookie) continue;
    const parsedAttempt = parseAttemptCookieValue(rawAttemptCookie);
    if (!parsedAttempt) continue;
    if (requestedSubId && parsedAttempt.submissionId !== requestedSubId) continue;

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
