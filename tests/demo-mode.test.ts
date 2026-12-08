import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import { POST as loginInstructor } from '../src/app/api/instructor/auth/route';
import {
  POST as createDemoSessionRoute,
  DELETE as resetDemoSessionRoute,
} from '../src/app/api/instructor/sessions/demo/route';
import { GET as listSessionsRoute } from '../src/app/api/instructor/sessions/route';
import {
  GET as getSessionDetailRoute,
  POST as sessionLifecycleRoute,
} from '../src/app/api/instructor/sessions/[id]/route';
import { POST as joinSessionRoute } from '../src/app/api/sessions/join/route';
import { GET as getExamRoute } from '../src/app/api/exams/[id]/route';
import {
  PATCH as saveAnswerRoute,
  POST as finalizeSubmissionRoute,
} from '../src/app/api/submissions/[id]/route';
import { POST as submissionSessionRoute } from '../src/app/api/submissions/[id]/session/route';
import { POST as gradeSubmissionRoute } from '../src/app/api/submissions/[id]/grade/route';
import { POST as verifyResultRoute } from '../src/app/api/results/verify/route';
import { GET as downloadReportRoute } from '../src/app/api/reports/[submissionId]/route';
import { BBA_EXAM_ID } from '../src/data/bba-exam-blueprint';
import { BBA_QUESTIONS } from '../src/data/bba-questions';
import {
  ExamRepository,
  getDemoExamRepositoryAdapter,
  resetDemoSessionsData,
  setExamRepositoryAdapterForTests,
  type ExamRepositoryAdapter,
} from '../src/lib/data/exam-repository';
import { LocalFileExamAdapter } from '../src/lib/data/adapters/local-file-adapter';
import { isDevelopmentDemoModeAllowed } from '../src/utils/supabase/admin';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  createInstructorSessionToken,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import { RESULT_AUTH_COOKIE_NAME } from '../src/lib/security/result-auth';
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

describe('Development Demo Mode & Production Isolation', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Shared-Dev-Demo-Test-Key-2026';
    process.env.AUTH_SECRET = 'demo-mode-test-auth-secret-hmac-0123456789';
    delete process.env.INSTRUCTOR_KEY_DANIYAL;
    delete process.env.INSTRUCTOR_KEY_SACHIN;
    delete process.env.VERCEL;
    setExamRepositoryAdapterForTests(null);
    await resetDemoSessionsData();
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
    await resetAllSessionJoinRateLimits();
  });

  afterEach(async () => {
    setExamRepositoryAdapterForTests(null);
    if (process.env.NODE_ENV !== 'production' && process.env.VERCEL !== '1') {
      await resetDemoSessionsData();
    }
    process.env = { ...ORIGINAL_ENV };
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
    await resetAllSessionJoinRateLimits();
  });

  it('requires authentication in development and rejects all demo actions unconditionally in production', async () => {
    // 1. Unauthenticated request in dev MUST return 401 (never bypass auth)
    const unauthRes = await createDemoSessionRoute(
      makeJsonReq('http://localhost/api/instructor/sessions/demo', 'POST', {
        examId: BBA_EXAM_ID,
      })
    );
    expect(unauthRes.status).toBe(401);

    const unauthDel = await resetDemoSessionRoute(
      makeJsonReq('http://localhost/api/instructor/sessions/demo', 'DELETE')
    );
    expect(unauthDel.status).toBe(401);

    // Prepare authenticated instructor cookie before flipping NODE_ENV=production
    const token = await createInstructorSessionToken();
    const instructorCookies = { [INSTRUCTOR_AUTH_COOKIE_NAME]: token };

    // 2. Production mode disables demo APIs and adapter completely even with valid instructor auth
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    expect(isDevelopmentDemoModeAllowed()).toBe(false);
    expect(() => getDemoExamRepositoryAdapter()).toThrow(/disabled in production/i);

    const prodCreate = await createDemoSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions/demo',
        'POST',
        { examId: BBA_EXAM_ID },
        instructorCookies
      )
    );
    expect(prodCreate.status).toBe(403);

    const prodDelete = await resetDemoSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions/demo',
        'DELETE',
        undefined,
        instructorCookies
      )
    );
    expect(prodDelete.status).toBe(403);

    // Vercel flag alone also blocks demo mode even if NODE_ENV !== 'production'
    (process.env as Record<string, string | undefined>).NODE_ENV = 'development';
    process.env.VERCEL = '1';
    expect(isDevelopmentDemoModeAllowed()).toBe(false);
    const vercelCreate = await createDemoSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions/demo',
        'POST',
        { examId: BBA_EXAM_ID },
        instructorCookies
      )
    );
    expect(vercelCreate.status).toBe(403);
  });

  it('executes full demo lifecycle cleanly in isolated dev persistence without writing a single record to primary CI-Exam-Portal-V1 adapter', async () => {
    // Wrap primary adapter with spies mimicking CI-Exam-Portal-V1 production DB
    const realPrimary = new LocalFileExamAdapter({ persistToDisk: false });
    const createSessionSpy = vi.spyOn(realPrimary, 'createExamSession');
    const startSessionSpy = vi.spyOn(realPrimary, 'startExamSession');
    const closeSessionSpy = vi.spyOn(realPrimary, 'closeExamSession');
    const joinSessionSpy = vi.spyOn(realPrimary, 'joinExamSessionWithCode');
    const saveAnswerSpy = vi.spyOn(realPrimary, 'saveAnswer');
    const finalizeSpy = vi.spyOn(realPrimary, 'finalizeSubmissionIdempotent');
    const gradeSpy = vi.spyOn(realPrimary, 'gradePracticalQuestion');
    const publishSpy = vi.spyOn(realPrimary, 'publishResult');
    setExamRepositoryAdapterForTests(realPrimary as unknown as ExamRepositoryAdapter);

    // 1. Authenticate using only shared INSTRUCTOR_ACCESS_KEY (like .env.local without personal keys)
    const loginRes = await loginInstructor(
      makeJsonReq('http://localhost/api/instructor/auth', 'POST', {
        accessKey: 'Shared-Dev-Demo-Test-Key-2026',
      })
    );
    expect(loginRes.status).toBe(200);
    const cookie = extractSetCookieValue(loginRes, INSTRUCTOR_AUTH_COOKIE_NAME)!;
    const instructorCookies = { [INSTRUCTOR_AUTH_COOKIE_NAME]: cookie };

    // 2. Create Demo Session via POST /api/instructor/sessions/demo
    const demoCreateRes = await createDemoSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions/demo',
        'POST',
        { examId: BBA_EXAM_ID, durationMinutes: 75 },
        instructorCookies
      )
    );
    expect(demoCreateRes.status).toBe(201);
    const demoData = await demoCreateRes.json();

    expect(demoData.isDemo).toBe(true);
    expect(demoData.session.isDemo).toBe(true);
    expect(demoData.session.id).toMatch(/^demo-esess-/);
    expect(demoData.session.title).toMatch(/^\[DEMO\]/);
    expect(demoData.session.instructorName).toBe('[DEMO] Development Instructor');
    expect(demoData.invitationToken).toMatch(/^demo_/);
    expect(demoData.invitationPath).toBe(`/join/${demoData.invitationToken}`);
    expect(demoData.accessCode).toMatch(
      /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/
    );

    // Ensure session shows up in instructor session list clearly marked isDemo
    const listRes = await listSessionsRoute(
      makeJsonReq('http://localhost/api/instructor/sessions', 'GET', undefined, instructorCookies)
    );
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(
      listBody.sessions.some(
        (s: { id: string; isDemo?: boolean }) => s.id === demoData.session.id && s.isDemo === true
      )
    ).toBe(true);

    // 3. Public invite page lookup & student check-in workflow
    const publicSession = await ExamRepository.getPublicSessionByToken(demoData.invitationToken);
    expect(publicSession).toBeTruthy();
    expect(publicSession!.isDemo).toBe(true);
    expect(publicSession!.examId).toBe(BBA_EXAM_ID);

    const joinRes = await joinSessionRoute(
      makeJsonReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken: demoData.invitationToken,
          accessCode: demoData.accessCode,
          fullName: 'Demo Candidate A',
          enrollmentNumber: 'DEMO-ROLL-01',
          clientAttemptKey: 'demo-client-attempt-key-001',
        },
        undefined,
        { 'x-forwarded-for': '198.51.100.10' }
      )
    );
    expect(joinRes.status).toBe(201);
    const joined = await joinRes.json();
    const demoSubId = joined.submission.id as string;
    const studentReference = joined.studentReference as string;
    const resultAccessCode = joined.resultAccessCode as string;
    const attemptCookie = extractSetCookieValue(joinRes, 'ci_attempt_auth')!;

    expect(demoSubId).toMatch(/^demo-sub-/);
    expect(joined.submission.isDemo).toBe(true);
    expect(attemptCookie).toBeTruthy();

    // 4. Student fetches sanitized exam, enters session, saves answers & descriptive Q41, submits
    const studentCookies = { ci_attempt_auth: attemptCookie };
    const examRes = await getExamRoute(
      makeJsonReq(`http://localhost/api/exams/${BBA_EXAM_ID}`, 'GET', undefined, studentCookies, {
        'x-enforce-attempt-auth': '1',
      }),
      { params: Promise.resolve({ id: BBA_EXAM_ID }) }
    );
    expect(examRes.status).toBe(200);

    const tabId = 'demo-tab-1';
    await submissionSessionRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${demoSubId}/session`,
        'POST',
        { action: 'enter', tabId, rulesAcknowledged: true, fullscreenActive: true },
        studentCookies
      ),
      { params: Promise.resolve({ id: demoSubId }) }
    );

    const easyQs = BBA_QUESTIONS.filter((q) => q.type === 'single-choice' && q.difficulty === 'easy');
    for (const q of easyQs) {
      const saveRes = await saveAnswerRoute(
        makeJsonReq(
          `http://localhost/api/submissions/${demoSubId}`,
          'PATCH',
          { questionId: q.id, value: q.correctAnswer, tabId },
          studentCookies
        ),
        { params: Promise.resolve({ id: demoSubId }) }
      );
      expect(saveRes.status).toBe(200);
    }

    for (const qId of ['BBA-D41', 'BBA-D42', 'BBA-D43', 'BBA-D44', 'BBA-D45']) {
      const descSave = await saveAnswerRoute(
        makeJsonReq(
          `http://localhost/api/submissions/${demoSubId}`,
          'PATCH',
          { questionId: qId, value: `Demo focused answer for ${qId}.`, tabId },
          studentCookies
        ),
        { params: Promise.resolve({ id: demoSubId }) }
      );
      expect(descSave.status).toBe(200);
    }

    const submitRes = await finalizeSubmissionRoute(
      makeJsonReq(`http://localhost/api/submissions/${demoSubId}`, 'POST', { tabId }, studentCookies),
      { params: Promise.resolve({ id: demoSubId }) }
    );
    expect(submitRes.status).toBe(200);

    // 5. Instructor inspects demo session detail, grades Q41, finalizes, publishes, closes demo session
    const detailRes = await getSessionDetailRoute(
      makeJsonReq(
        `http://localhost/api/instructor/sessions/${demoData.session.id}`,
        'GET',
        undefined,
        instructorCookies
      ),
      { params: Promise.resolve({ id: demoData.session.id }) }
    );
    expect(detailRes.status).toBe(200);
    const detailBody = await detailRes.json();
    expect(detailBody.submissions).toHaveLength(1);
    expect(detailBody.submissions[0].isDemo).toBe(true);

    for (const [qId, critId, marks] of [
      ['BBA-D41', 'BBA-D41-R1', 5],
      ['BBA-D42', 'BBA-D42-R1', 5],
      ['BBA-D43', 'BBA-D43-R1', 5],
      ['BBA-D44', 'BBA-D44-R1', 5],
      ['BBA-D45', 'BBA-D45-R1', 5],
    ] as const) {
      const gradeRes = await gradeSubmissionRoute(
        makeJsonReq(
          `http://localhost/api/submissions/${demoSubId}/grade`,
          'POST',
          {
            questionId: qId,
            criteriaMarks: { [critId]: marks },
            feedback: 'Demo grading feedback.',
          },
          instructorCookies
        ),
        { params: Promise.resolve({ id: demoSubId }) }
      );
      expect(gradeRes.status).toBe(200);
    }

    expect(
      (
        await gradeSubmissionRoute(
          makeJsonReq(
            `http://localhost/api/submissions/${demoSubId}/grade`,
            'POST',
            { action: 'finalize' },
            instructorCookies
          ),
          { params: Promise.resolve({ id: demoSubId }) }
        )
      ).status
    ).toBe(200);

    expect(
      (
        await gradeSubmissionRoute(
          makeJsonReq(
            `http://localhost/api/submissions/${demoSubId}/grade`,
            'POST',
            { action: 'publish' },
            instructorCookies
          ),
          { params: Promise.resolve({ id: demoSubId }) }
        )
      ).status
    ).toBe(200);

    // Close demo session works cleanly under shared-key dev session too
    const closeDemoRes = await sessionLifecycleRoute(
      makeJsonReq(
        `http://localhost/api/instructor/sessions/${demoData.session.id}`,
        'POST',
        { action: 'close' },
        instructorCookies
      ),
      { params: Promise.resolve({ id: demoData.session.id }) }
    );
    expect(closeDemoRes.status).toBe(200);
    expect((await closeDemoRes.json()).session.status).toBe('closed');

    // 6. Result verification & PDF download work seamlessly via demo store
    const verifyRes = await verifyResultRoute(
      makeJsonReq('http://localhost/api/results/verify', 'POST', {
        studentReference,
        accessCode: resultAccessCode,
      })
    );
    expect(verifyRes.status).toBe(200);
    const verified = await verifyRes.json();
    expect(verified.status).toBe('published');
    expect(verified.result.totalMarks).toBe(100);
    expect(verified.result.marksObtained).toBe(65); // 40 auto + 25 manual

    const resultCookie = extractSetCookieValue(verifyRes, RESULT_AUTH_COOKIE_NAME)!;
    const pdfRes = await downloadReportRoute(
      makeJsonReq(
        `http://localhost/api/reports/${demoSubId}?type=student`,
        'GET',
        undefined,
        { [RESULT_AUTH_COOKIE_NAME]: resultCookie }
      ),
      { params: Promise.resolve({ submissionId: demoSubId }) }
    );
    expect(pdfRes.status).toBe(200);
    const pdfPrefix = Buffer.from(await pdfRes.arrayBuffer()).subarray(0, 5).toString('ascii');
    expect(pdfPrefix).toBe('%PDF-');

    // 7. Reset demo data cleans local demo store completely
    const resetRes = await resetDemoSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions/demo',
        'DELETE',
        undefined,
        instructorCookies
      )
    );
    expect(resetRes.status).toBe(200);
    expect(await ExamRepository.getSubmission(demoSubId)).toBeUndefined();

    // 8. Primary CI-Exam-Portal-V1 adapter spies MUST have ZERO write/session invocations!
    expect(createSessionSpy).not.toHaveBeenCalled();
    expect(startSessionSpy).not.toHaveBeenCalled();
    expect(closeSessionSpy).not.toHaveBeenCalled();
    expect(joinSessionSpy).not.toHaveBeenCalled();
    expect(saveAnswerSpy).not.toHaveBeenCalled();
    expect(finalizeSpy).not.toHaveBeenCalled();
    expect(gradeSpy).not.toHaveBeenCalled();
    expect(publishSpy).not.toHaveBeenCalled();
    expect((await realPrimary.listExamSessions()).length).toBe(0);
    expect((await realPrimary.listAllSubmissions()).length).toBe(0);
  }, 20000);

  it('guards Create Demo Session UI behind allowDemoMode server prop', () => {
    const pageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/instructor/(portal)/sessions/page.tsx'),
      'utf-8'
    );
    const clientSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/instructor/instructor-sessions-client.tsx'),
      'utf-8'
    );
    expect(pageSrc).toContain('allowDemoMode={isDevelopmentDemoModeAllowed()}');
    expect(clientSrc).toContain('allowDemoMode = false');
    expect(clientSrc).toContain('Create Demo Session');
  });
});
