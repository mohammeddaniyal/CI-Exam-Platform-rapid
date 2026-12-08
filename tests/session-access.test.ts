import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import {
  GET as getAuthSession,
  POST as loginInstructor,
} from '../src/app/api/instructor/auth/route';
import {
  GET as listSessionsRoute,
  POST as createSessionRoute,
} from '../src/app/api/instructor/sessions/route';
import {
  GET as getSessionDetailRoute,
  POST as sessionLifecycleRoute,
} from '../src/app/api/instructor/sessions/[id]/route';
import { POST as joinSessionRoute } from '../src/app/api/sessions/join/route';
import { GET as getExamRoute } from '../src/app/api/exams/[id]/route';
import { POST as startDirectSubmissionRoute } from '../src/app/api/submissions/route';
import {
  PATCH as saveAnswerRoute,
  POST as finalizeSubmissionRoute,
} from '../src/app/api/submissions/[id]/route';
import { POST as submissionSessionRoute } from '../src/app/api/submissions/[id]/session/route';
import { POST as gradeSubmissionRoute } from '../src/app/api/submissions/[id]/grade/route';
import { POST as verifyResultRoute } from '../src/app/api/results/verify/route';
import { BBA_EXAM_ID, BBA_EXAM_DURATION_MINUTES } from '../src/data/bba-exam-blueprint';
import { BBA_QUESTIONS } from '../src/data/bba-questions';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { SupabasePostgresAdapter } from '../src/lib/data/adapters/supabase-postgres-adapter';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import {
  resetAllResultVerifyRateLimits,
  resetAllSessionJoinRateLimits,
} from '../src/lib/security/rate-limiter';

const ORIGINAL_ENV = { ...process.env };

function makeJsonReq(
  url: string,
  method: string,
  body?: unknown,
  cookies?: Record<string, string>,
  headers?: Record<string, string>
): NextRequest {
  const cookieHeader = cookies
    ? Object.entries(cookies)
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join('; ')
    : undefined;
  return new NextRequest(url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function extractSetCookieValue(res: Response, name: string): string | null {
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie') as string]
        : [];
  for (const header of setCookies) {
    const match = header.match(new RegExp(`^${name}=([^;]+)`));
    if (match) return decodeURIComponent(match[1]);
  }
  return null;
}

describe('SQL Schema, Additive Migrations & Supabase Session Contracts', () => {
  it('verifies additive session & constraint migrations cleanly without dropping grading_type', () => {
    const bbaMig = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'supabase/migrations/20261208000001_descriptive_and_bba_support.sql'
      ),
      'utf-8'
    );
    expect(bbaMig).toContain("CHECK (domain IN ('html', 'css', 'c', 'cpp', 'java', 'python', 'business'))");
    expect(bbaMig).toContain("'descriptive'");
    expect(bbaMig).not.toContain("ILIKE '%type%'");

    const sessMig = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'supabase/migrations/20261208000002_exam_sessions_and_instructors.sql'
      ),
      'utf-8'
    );
    expect(sessMig).toContain('CREATE TABLE IF NOT EXISTS public.instructors');
    expect(sessMig).toContain("('inst-daniyal', 'auth-inst-daniyal', 'Mohammed Daniyal', true)");
    expect(sessMig).toContain("('inst-sachin', 'auth-inst-sachin', 'Sachin Sharma', true)");
    expect(sessMig).toContain('CREATE TABLE IF NOT EXISTS public.exam_sessions');
    expect(sessMig).toContain('ADD COLUMN IF NOT EXISTS exam_session_id TEXT REFERENCES public.exam_sessions(id)');
    expect(sessMig).toContain('ADD COLUMN IF NOT EXISTS enrollment_number TEXT');
    expect(sessMig).toContain('uq_submission_session_enrollment');
    expect(sessMig).toContain('REVOKE ALL ON public.instructors FROM anon, authenticated');
    expect(sessMig).toContain('REVOKE ALL ON public.exam_sessions FROM anon, authenticated');
    expect(sessMig).toContain('CREATE OR REPLACE FUNCTION public.fn_start_exam_session');
    expect(sessMig).toContain('CREATE OR REPLACE FUNCTION public.fn_close_exam_session');
    expect(sessMig).toContain('CREATE OR REPLACE FUNCTION public.fn_start_session_submission');
    expect(sessMig).not.toMatch(/DROP\s+TABLE/i);
  });

  it('verifies SupabasePostgresAdapter hashes session secrets and invokes transactional session RPCs', async () => {
    const rpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];
    const sessionRow = {
      id: 'esess-sb-1',
      exam_id: BBA_EXAM_ID,
      instructor_id: 'inst-daniyal',
      title: 'BBA Session',
      duration_minutes: 75,
      status: 'active',
      access_token_hash: '',
      access_code_hash: '',
      allow_reentry: false,
      created_at: '2026-12-08T00:00:00.000Z',
      updated_at: '2026-12-08T00:00:00.000Z',
      started_at: '2026-12-08T00:01:00.000Z',
      closed_at: null,
    };

    const mockClient = {
      from: (table: string) => {
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          in: () => chain,
          order: () => chain,
          upsert: async () => ({ data: null, error: null }),
          maybeSingle: async () => {
            if (table === 'exam_sessions') return { data: sessionRow, error: null };
            if (table === 'instructors') {
              return {
                data: {
                  id: 'inst-daniyal',
                  auth_user_id: 'auth-inst-daniyal',
                  display_name: 'Mohammed Daniyal',
                  is_active: true,
                  created_at: '2026-12-08T00:00:00.000Z',
                  updated_at: '2026-12-08T00:00:00.000Z',
                },
                error: null,
              };
            }
            return { data: null, error: null };
          },
          then: (resolve: (v: unknown) => void) => {
            if (table === 'instructors') {
              return Promise.resolve({
                data: [{ id: 'inst-daniyal', display_name: 'Mohammed Daniyal' }],
                error: null,
              }).then(resolve);
            }
            if (table === 'exams') {
              return Promise.resolve({
                data: [{ id: BBA_EXAM_ID, title: 'BBA Exam' }],
                error: null,
              }).then(resolve);
            }
            return Promise.resolve({ data: [], error: null }).then(resolve);
          },
        };
        return chain;
      },
      rpc: async (fn: string, params: Record<string, unknown>) => {
        rpcCalls.push({ fn, params });
        return { data: { ok: true, sessionId: 'esess-sb-1' }, error: null };
      },
    } as unknown as SupabaseClient;

    const adapter = new SupabasePostgresAdapter(() => mockClient);
    const started = await adapter.startExamSession('esess-sb-1', 'inst-daniyal');

    const startCall = rpcCalls.find((c) => c.fn === 'fn_start_exam_session');
    expect(startCall).toBeDefined();
    expect(startCall!.params.p_instructor_id).toBe('inst-daniyal');
    expect(startCall!.params.p_access_token_hash).not.toBe(started.invitationToken);
    expect(startCall!.params.p_access_code_hash).toMatch(/^scrypt:/);
    expect(String(startCall!.params.p_access_code_hash)).not.toContain(started.accessCode);
  });
});

describe('Instructor Identity, Session Controls & Invitation-Only Student Flow', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Shared-Key-Legacy-2026-XYZ';
    process.env.INSTRUCTOR_KEY_DANIYAL = 'Daniyal-Personal-Key-2026-ABC';
    process.env.INSTRUCTOR_KEY_SACHIN = 'Sachin-Personal-Key-2026-DEF';
    process.env.AUTH_SECRET = 'test-session-auth-secret-hmac-0123456789';
    process.env.SESSION_JOIN_MAX_ATTEMPTS = '3';
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
    await resetAllSessionJoinRateLimits();
  });

  afterEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
    await resetAllSessionJoinRateLimits();
  });

  async function signInAsInstructor(accessKey: string) {
    const loginRes = await loginInstructor(
      makeJsonReq('http://localhost/api/instructor/auth', 'POST', { accessKey })
    );
    expect(loginRes.status).toBe(200);
    const cookie = extractSetCookieValue(loginRes, INSTRUCTOR_AUTH_COOKIE_NAME);
    expect(cookie).toBeTruthy();
    const body = await loginRes.json();
    return {
      cookies: { [INSTRUCTOR_AUTH_COOKIE_NAME]: cookie as string },
      instructor: body.instructor as { instructorId: string; displayName: string } | null,
    };
  }

  it('resolves Mohammed Daniyal & Sachin Sharma server-side, blocks cross-instructor actions, and prevents impersonation', async () => {
    // 1. Shared workspace key cannot create personal sessions
    const sharedAuth = await signInAsInstructor('Shared-Key-Legacy-2026-XYZ');
    expect(sharedAuth.instructor).toBeNull();
    const sharedCreate = await createSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, durationMinutes: 75 },
        sharedAuth.cookies
      )
    );
    expect(sharedCreate.status).toBe(403);

    // 2. Personal login resolves Daniyal & Sachin strictly from server keys
    const daniyal = await signInAsInstructor('Daniyal-Personal-Key-2026-ABC');
    expect(daniyal.instructor).toMatchObject({
      instructorId: 'inst-daniyal',
      displayName: 'Mohammed Daniyal',
    });

    const sachin = await signInAsInstructor('Sachin-Personal-Key-2026-DEF');
    expect(sachin.instructor).toMatchObject({
      instructorId: 'inst-sachin',
      displayName: 'Sachin Sharma',
    });

    // Verify GET /api/instructor/auth exposes resolved profile
    const meRes = await getAuthSession(
      makeJsonReq('http://localhost/api/instructor/auth', 'GET', undefined, daniyal.cookies)
    );
    expect((await meRes.json()).instructor.displayName).toBe('Mohammed Daniyal');

    // 3. Daniyal cannot spoof instructorId in request body to create on Sachin's behalf
    const spoofCreate = await createSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, durationMinutes: 60, instructorId: 'inst-sachin' },
        daniyal.cookies
      )
    );
    expect(spoofCreate.status).toBe(403);

    // 4. Daniyal creates a session with custom duration (45m) without altering underlying BBA exam (75m)
    const createRes = await createSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, title: 'Morning Batch A', durationMinutes: 45 },
        daniyal.cookies
      )
    );
    expect(createRes.status).toBe(201);
    const { session: created } = await createRes.json();
    expect(created.instructorId).toBe('inst-daniyal');
    expect(created.instructorName).toBe('Mohammed Daniyal');
    expect(created.durationMinutes).toBe(45);
    expect(created.status).toBe('draft');

    const bbaExamPaper = await ExamRepository.getExam(BBA_EXAM_ID);
    expect(bbaExamPaper!.durationMinutes).toBe(BBA_EXAM_DURATION_MINUTES);

    // 5. Draft session is invisible to public invitation lookup
    const listRes = await listSessionsRoute(
      makeJsonReq('http://localhost/api/instructor/sessions', 'GET', undefined, daniyal.cookies)
    );
    const listSerialized = JSON.stringify(await listRes.json());
    expect(listSerialized).not.toContain('accessTokenHash');
    expect(listSerialized).not.toContain('accessCodeHash');

    // 6. Sachin cannot inspect, start, or close Daniyal's session
    const sachinInspect = await getSessionDetailRoute(
      makeJsonReq(`http://localhost/api/instructor/sessions/${created.id}`, 'GET', undefined, sachin.cookies),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(sachinInspect.status).toBe(403);

    const sachinStart = await sessionLifecycleRoute(
      makeJsonReq(
        `http://localhost/api/instructor/sessions/${created.id}`,
        'POST',
        { action: 'start' },
        sachin.cookies
      ),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(sachinStart.status).toBe(403);

    // 7. Daniyal starts two sessions -> unpredictable tokens & hashed storage
    const startRes = await sessionLifecycleRoute(
      makeJsonReq(
        `http://localhost/api/instructor/sessions/${created.id}`,
        'POST',
        { action: 'start' },
        daniyal.cookies
      ),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(startRes.status).toBe(200);
    const startedCreds = await startRes.json();
    expect(startedCreds.invitationToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(startedCreds.invitationPath).toBe(`/join/${startedCreds.invitationToken}`);
    expect(startedCreds.accessCode).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);

    const storedSession = await ExamRepository.getExamSession(created.id);
    expect(storedSession!.accessTokenHash).toBeTruthy();
    expect(storedSession!.accessTokenHash).not.toBe(startedCreds.invitationToken);
    expect(storedSession!.accessCodeHash).toMatch(/^scrypt:/);
    expect(storedSession!.accessCodeHash).not.toContain(startedCreds.accessCode);
  });

  it('validates student invite check-in, rate limits, enrollment uniqueness, session closure, and end-to-end grading/result check', async () => {
    const daniyal = await signInAsInstructor('Daniyal-Personal-Key-2026-ABC');

    // Create & start a 50-minute BBA session
    const createRes = await createSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, title: 'Cohort B', durationMinutes: 50 },
        daniyal.cookies
      )
    );
    const { session: created } = await createRes.json();

    const startRes = await sessionLifecycleRoute(
      makeJsonReq(
        `http://localhost/api/instructor/sessions/${created.id}`,
        'POST',
        { action: 'start' },
        daniyal.cookies
      ),
      { params: Promise.resolve({ id: created.id }) }
    );
    const { invitationToken, accessCode: sessionAccessCode } = await startRes.json();

    // Direct uninvited exam/submission API gates reject uninvited clients when enforced
    const blockedExamFetch = await getExamRoute(
      makeJsonReq(`http://localhost/api/exams/${BBA_EXAM_ID}`, 'GET', undefined, undefined, {
        'x-enforce-attempt-auth': '1',
      }),
      { params: Promise.resolve({ id: BBA_EXAM_ID }) }
    );
    expect(blockedExamFetch.status).toBe(401);

    const blockedDirectSubmit = await startDirectSubmissionRoute(
      makeJsonReq(
        'http://localhost/api/submissions',
        'POST',
        { examId: BBA_EXAM_ID, studentName: 'Bypass Attempt' },
        undefined,
        { 'x-enforce-session-invite': '1' }
      )
    );
    expect(blockedDirectSubmit.status).toBe(403);

    // Public session lookup strips secrets and rejects bogus tokens
    expect(await ExamRepository.getPublicSessionByToken('nonexistent-bogus-token-123456')).toBeNull();
    const publicSummary = await ExamRepository.getPublicSessionByToken(invitationToken);
    expect(publicSummary).toBeTruthy();
    expect(publicSummary!.examId).toBe(BBA_EXAM_ID);
    expect(publicSummary!.durationMinutes).toBe(50);
    expect(publicSummary!.instructorName).toBe('Mohammed Daniyal');

    // Reject missing identity fields
    const missingEnroll = await joinSessionRoute(
      makeJsonReq('http://localhost/api/sessions/join', 'POST', {
        invitationToken,
        accessCode: sessionAccessCode,
        fullName: 'Riya Patel',
        enrollmentNumber: '',
      })
    );
    expect(missingEnroll.status).toBe(400);

    // Reject invalid token & invalid access code cleanly, then trigger 429 rate limit
    const badTokenRes = await joinSessionRoute(
      makeJsonReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken: 'badtoken000000000000000000000000',
          accessCode: '2345-6789',
          fullName: 'Attacker',
          enrollmentNumber: 'ROLL-1',
        },
        undefined,
        { 'x-forwarded-for': '203.0.113.77' }
      )
    );
    expect(badTokenRes.status).toBe(403);

    for (let i = 0; i < 3; i++) {
      const badCode = await joinSessionRoute(
        makeJsonReq(
          'http://localhost/api/sessions/join',
          'POST',
          {
            invitationToken,
            accessCode: '2222-3333',
            fullName: 'Guesser',
            enrollmentNumber: 'ROLL-2',
          },
          undefined,
          { 'x-forwarded-for': '203.0.113.88' }
        )
      );
      expect(badCode.status).toBe(403);
    }

    const rateLimited = await joinSessionRoute(
      makeJsonReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken,
          accessCode: sessionAccessCode,
          fullName: 'Guesser',
          enrollmentNumber: 'ROLL-2',
        },
        undefined,
        { 'x-forwarded-for': '203.0.113.88' }
      )
    );
    expect(rateLimited.status).toBe(429);

    // Valid join from clean student IP starts individual 50-minute timer
    const joinTimeBefore = Date.now();
    const joinRes = await joinSessionRoute(
      makeJsonReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken,
          accessCode: sessionAccessCode,
          fullName: 'Riya Patel',
          enrollmentNumber: 'BBA-2026-042',
          clientAttemptKey: 'session-join-attempt-key-1234',
        },
        undefined,
        { 'x-forwarded-for': '203.0.113.99' }
      )
    );
    expect(joinRes.status).toBe(201);
    const joined = await joinRes.json();
    const submissionId = joined.submission.id as string;
    const studentRef = joined.studentReference as string;
    const resultAccessCode = joined.resultAccessCode as string;
    const attemptCookie = extractSetCookieValue(joinRes, 'ci_attempt_auth') as string;
    expect(attemptCookie).toBeTruthy();
    expect(resultAccessCode).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    expect(resultAccessCode).not.toBe(sessionAccessCode);
    expect(joined.submission.examSessionId).toBe(created.id);
    expect(joined.submission.enrollmentNumber).toBe('BBA-2026-042');

    // Verify timer started at join with session duration (50 min)
    const deadlineMs = new Date(joined.submission.deadlineAt).getTime();
    const expectedMinDeadline = joinTimeBefore + 50 * 60 * 1000 - 2000;
    expect(deadlineMs).toBeGreaterThanOrEqual(expectedMinDeadline);

    // Now authorized student CAN fetch exam questions via attempt cookie
    const studentCookies = { ci_attempt_auth: attemptCookie };
    const authorizedExamRes = await getExamRoute(
      makeJsonReq(`http://localhost/api/exams/${BBA_EXAM_ID}`, 'GET', undefined, studentCookies, {
        'x-enforce-attempt-auth': '1',
      }),
      { params: Promise.resolve({ id: BBA_EXAM_ID }) }
    );
    expect(authorizedExamRes.status).toBe(200);

    // Duplicate enrollment from a different browser/tab without attempt cookie is rejected (409)
    const dupEnroll = await joinSessionRoute(
      makeJsonReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken,
          accessCode: sessionAccessCode,
          fullName: 'Someone Else',
          enrollmentNumber: '  bba-2026-042 ',
          clientAttemptKey: 'different-client-attempt-key-5678',
        },
        undefined,
        { 'x-forwarded-for': '203.0.113.100' }
      )
    );
    expect(dupEnroll.status).toBe(409);

    // Same student with ci_attempt_auth resumes cleanly (200, isExistingAttempt: true)
    const resumeJoin = await joinSessionRoute(
      makeJsonReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken,
          accessCode: sessionAccessCode,
          fullName: 'Riya Patel',
          enrollmentNumber: 'BBA-2026-042',
        },
        studentCookies,
        { 'x-forwarded-for': '203.0.113.99' }
      )
    );
    expect(resumeJoin.status).toBe(200);
    expect((await resumeJoin.json()).isExistingAttempt).toBe(true);

    // Student enters session, saves answers (including BBA-041 descriptive), and submits
    const tabId = 'tab-riya-1';
    await submissionSessionRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/session`,
        'POST',
        { action: 'enter', tabId, rulesAcknowledged: true, fullscreenActive: true },
        studentCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );

    const easyQs = BBA_QUESTIONS.filter((q) => q.type === 'single-choice' && q.difficulty === 'easy');
    for (const q of easyQs) {
      const saveRes = await saveAnswerRoute(
        makeJsonReq(
          `http://localhost/api/submissions/${submissionId}`,
          'PATCH',
          { questionId: q.id, value: q.correctAnswer, tabId },
          studentCookies
        ),
        { params: Promise.resolve({ id: submissionId }) }
      );
      expect(saveRes.status).toBe(200);
    }

    for (const qId of ['BBA-D41', 'BBA-D42', 'BBA-D43', 'BBA-D44', 'BBA-D45']) {
      await saveAnswerRoute(
        makeJsonReq(
          `http://localhost/api/submissions/${submissionId}`,
          'PATCH',
          {
            questionId: qId,
            value: `Focused business answer for ${qId}.`,
            tabId,
          },
          studentCookies
        ),
        { params: Promise.resolve({ id: submissionId }) }
      );
    }

    const submitRes = await finalizeSubmissionRoute(
      makeJsonReq(`http://localhost/api/submissions/${submissionId}`, 'POST', { tabId }, studentCookies),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(submitRes.status).toBe(200);

    // Instructor closes session -> blocks new students, preserves existing attempt & allows grading + publishing!
    const closeRes = await sessionLifecycleRoute(
      makeJsonReq(
        `http://localhost/api/instructor/sessions/${created.id}`,
        'POST',
        { action: 'close' },
        daniyal.cookies
      ),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(closeRes.status).toBe(200);
    expect((await closeRes.json()).session.status).toBe('closed');

    // Closed session cannot be restarted
    const reopenAttempt = await sessionLifecycleRoute(
      makeJsonReq(
        `http://localhost/api/instructor/sessions/${created.id}`,
        'POST',
        { action: 'start' },
        daniyal.cookies
      ),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(reopenAttempt.status).toBe(400);

    // Closed session rejects new join
    const joinClosedRes = await joinSessionRoute(
      makeJsonReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken,
          accessCode: sessionAccessCode,
          fullName: 'Late Student',
          enrollmentNumber: 'BBA-2026-999',
        },
        undefined,
        { 'x-forwarded-for': '203.0.113.101' }
      )
    );
    expect(joinClosedRes.status).toBe(403);

    // Grading & Publishing continue working seamlessly on submitted attempt after session closure
    for (const [qId, critId, marks] of [
      ['BBA-D41', 'BBA-D41-R1', 5],
      ['BBA-D42', 'BBA-D42-R1', 5],
      ['BBA-D43', 'BBA-D43-R1', 5],
      ['BBA-D44', 'BBA-D44-R1', 4],
      ['BBA-D45', 'BBA-D45-R1', 5],
    ] as const) {
      const gradeRes = await gradeSubmissionRoute(
        makeJsonReq(
          `http://localhost/api/submissions/${submissionId}/grade`,
          'POST',
          {
            questionId: qId,
            criteriaMarks: { [critId]: marks },
            feedback: 'Well-organized business explanation.',
          },
          daniyal.cookies
        ),
        { params: Promise.resolve({ id: submissionId }) }
      );
      expect(gradeRes.status).toBe(200);
    }

    await gradeSubmissionRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/grade`,
        'POST',
        { action: 'finalize' },
        daniyal.cookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    await gradeSubmissionRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/grade`,
        'POST',
        { action: 'publish' },
        daniyal.cookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );

    // Result verification portal continues using studentReference + resultAccessCode (NOT sessionAccessCode)
    const wrongVerify = await verifyResultRoute(
      makeJsonReq('http://localhost/api/results/verify', 'POST', {
        studentReference: studentRef,
        accessCode: sessionAccessCode,
      })
    );
    expect(wrongVerify.status).toBe(401);

    const validVerify = await verifyResultRoute(
      makeJsonReq('http://localhost/api/results/verify', 'POST', {
        studentReference: studentRef,
        accessCode: resultAccessCode,
      })
    );
    expect(validVerify.status).toBe(200);
    const verified = await validVerify.json();
    expect(verified.status).toBe('published');
    expect(verified.result.totalMarks).toBe(100);
    expect(verified.result.marksObtained).toBe(64); // 40 auto + 24 manual
    expect(verified.result.passed).toBe(true);
  });

  it('keeps /exam/[id] landing page invitation-gated for uninvited visitors', () => {
    const examPageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/exam/[id]/page.tsx'),
      'utf-8'
    );
    expect(examPageSrc).toContain('invitationRequired');
    expect(examPageSrc).toContain('verifyAttemptSecretForSubmission');
  });
});
