import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  isInstructorAuthConfigured,
  verifyInstructorAccessKey,
  createInstructorSessionToken,
  verifyInstructorSessionToken,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import { GET as getAuthStatus, POST as postAuthLogin, DELETE as deleteAuthLogout } from '../src/app/api/instructor/auth/route';
import { GET as getExamsApi, POST as postExamsApi } from '../src/app/api/exams/route';
import { GET as getPublicExamApi, PUT as putExamApi } from '../src/app/api/exams/[id]/route';
import { GET as getSubmissionsApi, POST as postSubmissionApi } from '../src/app/api/submissions/route';
import { GET as getSubmissionByIdApi, PATCH as patchSubmissionApi } from '../src/app/api/submissions/[id]/route';
import { POST as gradeSubmissionApi } from '../src/app/api/submissions/[id]/grade/route';
import { GET as getReportApi } from '../src/app/api/reports/[submissionId]/route';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { middleware } from '../src/middleware';

const ORIGINAL_ENV = { ...process.env };

function extractCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) return '';
  return setCookieHeader.split(';')[0] || '';
}

describe('Server-Verified Instructor Authentication & Access Protection', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Test-Key-Rotation-Alpha-991';
    process.env.AUTH_SECRET = 'test-auth-secret-hmac-key-0123456789';
    await resetAllInstructorAuthRateLimits();
  });

  afterEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    await resetAllInstructorAuthRateLimits();
  });

  it('verifies access key server-side in constant time and fails closed in production when unset', async () => {
    expect(isInstructorAuthConfigured()).toBe(true);
    expect(await verifyInstructorAccessKey('Test-Key-Rotation-Alpha-991')).toBe(true);
    expect(await verifyInstructorAccessKey('wrong-key')).toBe(false);
    expect(await verifyInstructorAccessKey('')).toBe(false);

    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    delete process.env.INSTRUCTOR_ACCESS_KEY;
    expect(isInstructorAuthConfigured()).toBe(false);
    expect(await verifyInstructorAccessKey('CI-INSTRUCTOR-DEV-2026')).toBe(false);

    const prodFailRes = await postAuthLogin(
      new Request('http://localhost:3000/api/instructor/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessKey: 'any-key' }),
      })
    );
    expect(prodFailRes.status).toBe(503);
  });

  it('blocks unauthenticated requests across all instructor API endpoints and middleware routes', async () => {
    const start = await ExamRepository.startSubmission('exam-html-css-foundations', {
      studentName: 'Public Security Check',
    });

    const examsGetRes = await getExamsApi(new Request('http://localhost:3000/api/exams'));
    expect(examsGetRes.status).toBe(401);

    const examsPostRes = await postExamsApi(
      new Request('http://localhost:3000/api/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Unauthorized Exam', durationMinutes: 30, questionIds: ['HTML-D00-S08-001'] }),
      })
    );
    expect(examsPostRes.status).toBe(401);

    const examPutRes = await putExamApi(
      new Request('http://localhost:3000/api/exams/exam-html-css-foundations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'publish' }),
      }),
      { params: Promise.resolve({ id: 'exam-html-css-foundations' }) }
    );
    expect(examPutRes.status).toBe(401);

    const subsGetRes = await getSubmissionsApi(new Request('http://localhost:3000/api/submissions'));
    expect(subsGetRes.status).toBe(401);

    const gradeRes = await gradeSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${start.id}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'publish' }),
      }),
      { params: Promise.resolve({ id: start.id }) }
    );
    expect(gradeRes.status).toBe(401);

    const instructorReportRes = await getReportApi(
      new Request(`http://localhost:3000/api/reports/${start.id}?type=instructor`),
      { params: Promise.resolve({ submissionId: start.id }) }
    );
    expect(instructorReportRes.status).toBe(401);

    // Middleware redirects unauthenticated access on /instructor/* pages to /instructor/login
    const pageRedirect = await middleware(new NextRequest('http://localhost:3000/instructor/submissions'));
    expect(pageRedirect.status).toBe(307);
    expect(pageRedirect.headers.get('location')).toContain('/instructor/login');

    const nestedPageRedirect = await middleware(
      new NextRequest(`http://localhost:3000/instructor/submissions/${start.id}`)
    );
    expect(nestedPageRedirect.status).toBe(307);
    expect(nestedPageRedirect.headers.get('location')).toContain('/instructor/login');
  });

  it('prevents GET /api/submissions/[id] from leaking exam keys or scores and requires attempt/result/instructor auth', async () => {
    const start = await ExamRepository.startSubmission('exam-html-css-foundations', {
      studentName: 'Leak Prevention Candidate',
    });

    const strangerRes = await getSubmissionByIdApi(
      new Request(`http://localhost:3000/api/submissions/${start.id}`),
      { params: Promise.resolve({ id: start.id }) }
    );
    expect(strangerRes.status).toBe(401);

    // Candidate with valid attempt cookie sees sanitized attempt data with zero answer keys or scores
    const attemptCookie = `ci_attempt_auth=v1.${start.id}.${start.attemptSecret}`;
    const studentRes = await getSubmissionByIdApi(
      new Request(`http://localhost:3000/api/submissions/${start.id}`, {
        headers: { cookie: attemptCookie },
      }),
      { params: Promise.resolve({ id: start.id }) }
    );
    expect(studentRes.status).toBe(200);
    const studentData = await studentRes.json();
    expect(studentData.exam).toBeUndefined();
    expect(studentData.report).toBeUndefined();
    expect(studentData.submission.accessCodeHash).toBeUndefined();
    expect(studentData.submission.attemptSecretHash).toBeUndefined();
    expect(studentData.submission.marksObtained).toBeUndefined();

    // Authenticated instructor receives full audit payload
    const token = await createInstructorSessionToken();
    const authRes = await getSubmissionByIdApi(
      new Request(`http://localhost:3000/api/submissions/${start.id}`, {
        headers: { cookie: `${INSTRUCTOR_AUTH_COOKIE_NAME}=${token}` },
      }),
      { params: Promise.resolve({ id: start.id }) }
    );
    expect(authRes.status).toBe(200);
    const authData = await authRes.json();
    expect(authData.exam?.id).toBe('exam-html-css-foundations');
    expect(authData.submission.attemptSecretHash).toBeUndefined();
  });

  it('issues HttpOnly session cookies upon valid login, enforces rate limiting, and supports key rotation', async () => {
    // 5 failed attempts trigger 429 rate limit
    for (let i = 0; i < 5; i++) {
      const failRes = await postAuthLogin(
        new Request('http://localhost:3000/api/instructor/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
          body: JSON.stringify({ accessKey: `wrong-${i}` }),
        })
      );
      expect(failRes.status).toBe(401);
      expect(await failRes.text()).not.toContain('Test-Key-Rotation-Alpha-991');
    }

    const lockedRes = await postAuthLogin(
      new Request('http://localhost:3000/api/instructor/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
        body: JSON.stringify({ accessKey: 'Test-Key-Rotation-Alpha-991' }),
      })
    );
    expect(lockedRes.status).toBe(429);

    // Separate IP logs in cleanly
    const loginRes = await postAuthLogin(
      new Request('http://localhost:3000/api/instructor/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.20' },
        body: JSON.stringify({ accessKey: 'Test-Key-Rotation-Alpha-991' }),
      })
    );
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get('set-cookie');
    expect(setCookie).toContain(INSTRUCTOR_AUTH_COOKIE_NAME);
    expect(setCookie?.toLowerCase()).toContain('httponly');
    expect(setCookie?.toLowerCase()).toContain('samesite=lax');

    const cookiePair = extractCookiePair(setCookie);

    // Status endpoint never leaks plaintext key
    const statusRes = await getAuthStatus(
      new Request('http://localhost:3000/api/instructor/auth', { headers: { cookie: cookiePair } })
    );
    const statusBody = await statusRes.json();
    expect(statusBody).toEqual({ authenticated: true, configured: true });

    // Authenticated requests succeed on protected instructor routes and middleware
    const examsRes = await getExamsApi(
      new Request('http://localhost:3000/api/exams', { headers: { cookie: cookiePair } })
    );
    expect(examsRes.status).toBe(200);

    const mwAllowed = await middleware(
      new NextRequest('http://localhost:3000/instructor/submissions', {
        headers: { cookie: cookiePair },
      })
    );
    expect(mwAllowed.status).toBe(200);

    // Rotating INSTRUCTOR_ACCESS_KEY invalidates the previous cookie immediately
    process.env.INSTRUCTOR_ACCESS_KEY = 'Test-Key-Rotation-Beta-992';
    const tokenValue = cookiePair.split('=').slice(1).join('=');
    expect(await verifyInstructorSessionToken(tokenValue)).toBe(false);

    const postRotationRes = await getSubmissionsApi(
      new Request('http://localhost:3000/api/submissions', { headers: { cookie: cookiePair } })
    );
    expect(postRotationRes.status).toBe(401);

    // Logout clears cookie
    const logoutRes = await deleteAuthLogout();
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('keeps public student exam-taking endpoints functional without instructor authentication', async () => {
    const publicExamRes = await getPublicExamApi(
      new Request('http://localhost:3000/api/exams/exam-html-css-foundations'),
      { params: Promise.resolve({ id: 'exam-html-css-foundations' }) }
    );
    expect(publicExamRes.status).toBe(200);
    const examPayload = await publicExamRes.json();
    expect(examPayload.session.questions[0].correctAnswer).toBeUndefined();

    const startRes = await postSubmissionApi(
      new Request('http://localhost:3000/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ examId: 'exam-html-css-foundations', studentName: 'Student Flow OK' }),
      })
    );
    expect(startRes.status).toBe(201);
    const startData = await startRes.json();
    const attemptCookiePair = extractCookiePair(startRes.headers.get('set-cookie'));
    expect(attemptCookiePair).toContain('ci_attempt_auth=');
    expect(startData.submission.attemptSecretHash).toBeUndefined();
    expect(startData.submission.attemptSecret).toBeUndefined();

    const saveRes = await patchSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${startData.submission.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: attemptCookiePair },
        body: JSON.stringify({ questionId: 'HTML-D00-S08-001', value: 'A' }),
      }),
      { params: Promise.resolve({ id: startData.submission.id }) }
    );
    expect(saveRes.status).toBe(200);
  });
});
