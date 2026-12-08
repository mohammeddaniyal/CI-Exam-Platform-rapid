import { NextResponse } from 'next/server';
import { ExamRepository, ExamRepositoryError, isDemoInvitationToken } from '@/lib/data/exam-repository';
import {
  hashSessionInvitationToken,
  isValidSessionInvitationTokenFormat,
} from '@/lib/security/credentials';
import {
  checkSessionJoinRateLimit,
  clearSessionJoinRateLimit,
  getClientRateLimitKey,
  recordFailedSessionJoinAttempt,
} from '@/lib/security/rate-limiter';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';
import {
  STUDENT_ATTEMPT_COOKIE_NAME,
  computeAttemptCookieMaxAgeSeconds,
  extractAllAttemptCookies,
  getAttemptCookieOptions,
  omitServerSubmissionSecrets,
  setAttemptAuthCookies,
  verifyAttemptSecretForSubmission,
} from '@/lib/security/student-attempt-auth';

export async function POST(request: Request) {
  const clientIp = getClientRateLimitKey(request);

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const invitationToken =
      typeof body.invitationToken === 'string' ? body.invitationToken.trim() : '';
    const accessCode = typeof body.accessCode === 'string' ? body.accessCode.trim() : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const enrollmentNumber =
      typeof body.enrollmentNumber === 'string' ? body.enrollmentNumber.trim() : '';
    const clientAttemptKey =
      typeof body.clientAttemptKey === 'string' && body.clientAttemptKey.trim().length > 0
        ? body.clientAttemptKey.trim()
        : undefined;

    if (!invitationToken || !accessCode) {
      return NextResponse.json(
        { error: 'Invitation token and session access code are required.' },
        { status: 400 }
      );
    }

    const tokenKey = isValidSessionInvitationTokenFormat(invitationToken)
      ? hashSessionInvitationToken(invitationToken).slice(0, 16)
      : 'invalid-fmt';
    const isDemoToken = isDemoInvitationToken(invitationToken);

    const rateLimit = await checkSessionJoinRateLimit(clientIp, tokenKey, Date.now(), isDemoToken);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: 'Too many invalid access attempts. Please wait 15 minutes before trying again.',
          retryAfterSeconds: rateLimit.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) },
        }
      );
    }

    const authorizedAttemptSubmissionIds: string[] = [];
    const rawCookieHeader = request.headers.get('cookie') || '';
    for (const candidate of extractAllAttemptCookies(rawCookieHeader)) {
      const existingSub = await ExamRepository.getSubmission(candidate.parsed.submissionId);
      if (existingSub && verifyAttemptSecretForSubmission(candidate.rawValue, existingSub)) {
        authorizedAttemptSubmissionIds.push(existingSub.id);
      }
    }

    try {
      const result = await ExamRepository.joinExamSessionWithCode(invitationToken, {
        accessCode,
        fullName,
        enrollmentNumber,
        clientAttemptKey,
        authorizedAttemptSubmissionId: authorizedAttemptSubmissionIds[0],
        authorizedAttemptSubmissionIds,
      });

      await clearSessionJoinRateLimit(clientIp, tokenKey, isDemoToken);

      const safeSubmission = omitServerSubmissionSecrets(result.submission);
      const response = NextResponse.json(
        {
          session: result.session,
          submission: safeSubmission,
          studentReference: result.studentReference,
          resultAccessCode: result.resultAccessCode,
          isExistingAttempt: result.isExistingAttempt ?? false,
          ...(result.studentProfile ? { studentProfile: result.studentProfile } : {}),
        },
        { status: result.isExistingAttempt ? 200 : 201 }
      );

      if (result.attemptSecret) {
        const maxAge = computeAttemptCookieMaxAgeSeconds(result.session.durationMinutes);
        setAttemptAuthCookies(response.cookies, result.submission.id, result.attemptSecret, maxAge);
      }

      return response;
    } catch (joinError: unknown) {
      if (
        joinError instanceof ExamRepositoryError &&
        joinError.status === 403 &&
        /invalid/i.test(joinError.message)
      ) {
        await recordFailedSessionJoinAttempt(clientIp, tokenKey, Date.now(), isDemoToken);
      }
      throw joinError;
    }
  } catch (error: unknown) {
    const status = error instanceof ExamRepositoryError ? error.status : 400;
    return NextResponse.json(
      {
        error: toSafeClientErrorMessage(error, 'Unable to verify invitation credentials.', [
          /Invitation/i,
          /closed/i,
          /full name/i,
          /enrollment/i,
          /already registered/i,
          /recovery/i,
          /session/i,
          /Examination/i,
        ]),
      },
      { status }
    );
  }
}
