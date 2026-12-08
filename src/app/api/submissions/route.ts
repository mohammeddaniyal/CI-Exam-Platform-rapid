import { NextResponse } from 'next/server';
import { ExamRepository, ExamRepositoryError } from '@/lib/data/exam-repository';
import { requireInstructorApi } from '@/lib/security/instructor-auth';
import { extractCookieValue } from '@/lib/security/tokens';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';
import {
  STUDENT_ATTEMPT_COOKIE_NAME,
  computeAttemptCookieMaxAgeSeconds,
  createAttemptCookieValue,
  getAttemptCookieOptions,
  omitServerSubmissionSecrets,
  parseAttemptCookieValue,
  verifyAttemptSecretForSubmission,
} from '@/lib/security/student-attempt-auth';

export async function GET(request: Request) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(request.url);
    const examId = searchParams.get('examId') || undefined;
    const submissions = await ExamRepository.listSubmissionSummaries(examId);
    return NextResponse.json({ submissions });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: toSafeClientErrorMessage(error, 'Failed to load submissions') },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    // Public direct exam registration is disabled outside test suites; real students
    // must enter through an active instructor invitation via POST /api/sessions/join.
    const enforceInviteGate =
      !process.env.VITEST || request.headers.get('x-enforce-session-invite') === '1';

    if (enforceInviteGate) {
      return NextResponse.json(
        {
          error:
            'Direct examination entry is disabled. Please use your instructor-provided invitation link and access code.',
        },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const { examId, studentName, studentEmail, clientAttemptKey } = body;

    if (!examId || typeof examId !== 'string') {
      return NextResponse.json(
        { error: 'Valid Examination ID is required.' },
        { status: 400 }
      );
    }

    if (!studentName || typeof studentName !== 'string' || studentName.trim().length === 0) {
      return NextResponse.json(
        { error: 'Student full name is required to begin the examination.' },
        { status: 400 }
      );
    }

    const email =
      typeof studentEmail === 'string' && studentEmail.trim().length > 0
        ? studentEmail.trim().toLowerCase()
        : undefined;

    // Check if the caller already holds a valid attempt cookie for an existing retry
    let authorizedAttemptSubmissionId: string | undefined;
    const rawCookie = extractCookieValue(
      request.headers.get('cookie'),
      STUDENT_ATTEMPT_COOKIE_NAME
    );
    const parsedCookie = parseAttemptCookieValue(rawCookie);
    if (parsedCookie) {
      const existingSub = await ExamRepository.getSubmission(parsedCookie.submissionId);
      if (existingSub && verifyAttemptSecretForSubmission(rawCookie, existingSub)) {
        authorizedAttemptSubmissionId = existingSub.id;
      }
    }

    const result = await ExamRepository.startSubmission(examId, {
      studentName: studentName.trim(),
      studentEmail: email,
      clientAttemptKey:
        typeof clientAttemptKey === 'string' && clientAttemptKey.trim().length > 0
          ? clientAttemptKey.trim()
          : undefined,
      authorizedAttemptSubmissionId,
    });

    const safeSubmission = omitServerSubmissionSecrets(result);
    const response = NextResponse.json(
      {
        submission: safeSubmission,
        studentReference: result.studentReference,
        accessCode: result.accessCode,
        isExistingAttempt: result.isExistingAttempt ?? false,
      },
      { status: 201 }
    );

    if (result.attemptSecret) {
      const exam = await ExamRepository.getExam(examId);
      const maxAge = computeAttemptCookieMaxAgeSeconds(exam?.durationMinutes);
      response.cookies.set(
        STUDENT_ATTEMPT_COOKIE_NAME,
        createAttemptCookieValue(result.id, result.attemptSecret),
        getAttemptCookieOptions(maxAge)
      );
    }

    return response;
  } catch (error: unknown) {
    const status = error instanceof ExamRepositoryError ? error.status : 400;
    return NextResponse.json(
      {
        error: toSafeClientErrorMessage(error, 'Failed to start submission', [
          /Examination/i,
          /Student/i,
          /unique/i,
          /unavailable/i,
          /active examination session/i,
        ]),
      },
      { status }
    );
  }
}
