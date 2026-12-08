import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as loginInstructor } from '../src/app/api/instructor/auth/route';
import { POST as createSessionRoute } from '../src/app/api/instructor/sessions/route';
import { POST as sessionLifecycleRoute } from '../src/app/api/instructor/sessions/[id]/route';
import { POST as joinSessionRoute } from '../src/app/api/sessions/join/route';
import { GET as getExamRoute } from '../src/app/api/exams/[id]/route';
import {
  GET as getSubmissionRoute,
  PATCH as saveAnswerRoute,
  POST as finalizeSubmissionRoute,
} from '../src/app/api/submissions/[id]/route';
import {
  GET as getSessionRoute,
  POST as submissionSessionRoute,
} from '../src/app/api/submissions/[id]/session/route';
import { POST as gradeSubmissionRoute } from '../src/app/api/submissions/[id]/grade/route';
import { POST as verifyResultRoute } from '../src/app/api/results/verify/route';
import { BBA_EXAM_ID } from '../src/data/bba-exam-blueprint';
import { BBA_QUESTIONS } from '../src/data/bba-questions';
import { ExamRepository } from '../src/lib/data/exam-repository';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import {
  resetAllResultVerifyRateLimits,
  resetAllSessionJoinRateLimits,
} from '../src/lib/security/rate-limiter';
import {
  STUDENT_ATTEMPT_COOKIE_NAME,
  getAttemptCookieName,
} from '../src/lib/security/student-attempt-auth';

const ORIGINAL_ENV = { ...process.env };

/**
 * Simulates a real browser cookie jar (accumulating Set-Cookie updates by cookie name).
 */
class CookieJar {
  private readonly cookies = new Map<string, string>();

  capture(res: Response) {
    const setCookies =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : res.headers.get('set-cookie')
          ? [res.headers.get('set-cookie') as string]
          : [];
    for (const rawHeader of setCookies) {
      const firstPart = rawHeader.split(';')[0];
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx === -1) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      if (/max-age=0/i.test(rawHeader) || val === '') {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, decodeURIComponent(val));
      }
    }
  }

  get(name: string): string | undefined {
    return this.cookies.get(name);
  }

  toHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('; ');
  }
}

function makeReq(
  url: string,
  method: string,
  body?: unknown,
  cookieHeader?: string,
  headers?: Record<string, string>
): NextRequest {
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

function extractSingleCookie(res: Response, name: string): string | null {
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

describe('Multi-Student Attempt & Cookie Isolation (Same Browser & Separate Browsers)', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Master-MultiStudent-2026';
    process.env.INSTRUCTOR_KEY_DANIYAL = 'Daniyal-MultiStudent-Key-2026';
    process.env.AUTH_SECRET = 'test-auth-secret-multi-student-isolation-2026';
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
    await resetAllSessionJoinRateLimits();
    await ExamRepository.resetExamsToDefault();
    await ExamRepository.resetSubmissions();
  });

  afterEach(async () => {
    await ExamRepository.resetSubmissions();
    process.env = { ...ORIGINAL_ENV };
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
    await resetAllSessionJoinRateLimits();
  });

  async function setupActiveBbaSession() {
    const loginRes = await loginInstructor(
      makeReq('http://localhost/api/instructor/auth', 'POST', {
        accessKey: 'Daniyal-MultiStudent-Key-2026',
      })
    );
    expect(loginRes.status).toBe(200);
    const instToken = extractSingleCookie(loginRes, INSTRUCTOR_AUTH_COOKIE_NAME)!;
    const instCookieHeader = `${INSTRUCTOR_AUTH_COOKIE_NAME}=${encodeURIComponent(instToken)}`;

    const createRes = await createSessionRoute(
      makeReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, title: 'Multi-Student Isolation Batch', durationMinutes: 75 },
        instCookieHeader
      )
    );
    expect(createRes.status).toBe(201);
    const { session } = await createRes.json();

    const startRes = await sessionLifecycleRoute(
      makeReq(
        `http://localhost/api/instructor/sessions/${session.id}`,
        'POST',
        { action: 'start' },
        instCookieHeader
      ),
      { params: Promise.resolve({ id: session.id }) }
    );
    expect(startRes.status).toBe(200);
    const started = await startRes.json();
    return {
      instCookieHeader,
      sessionId: session.id as string,
      invitationToken: started.invitationToken as string,
      sessionCode: started.accessCode as string,
    };
  }

  it('Same-Browser Scenario: keeps Student A, Student B, and Student C independently authenticated across shared cookie jar (save, heartbeat, refresh, submit, and result)', async () => {
    const { instCookieHeader, invitationToken, sessionCode } = await setupActiveBbaSession();
    const sharedBrowserJar = new CookieJar();

    // 1. Student A joins in Tab 1
    const joinARes = await joinSessionRoute(
      makeReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken,
          accessCode: sessionCode,
          fullName: 'Alice StudentA',
          enrollmentNumber: 'BBA-MULTI-001',
          clientAttemptKey: 'att-same-browser-alice-001',
        },
        sharedBrowserJar.toHeader()
      )
    );
    expect(joinARes.status).toBe(201);
    sharedBrowserJar.capture(joinARes);
    const dataA = await joinARes.json();
    const subA = dataA.submission.id as string;

    expect(sharedBrowserJar.get(getAttemptCookieName(subA))).toContain(`v1.${subA}.`);

    await submissionSessionRoute(
      makeReq(
        `http://localhost/api/submissions/${subA}/session`,
        'POST',
        { action: 'enter', tabId: 'tab-alice', rulesAcknowledged: true, fullscreenActive: true },
        sharedBrowserJar.toHeader()
      ),
      { params: Promise.resolve({ id: subA }) }
    );

    // 2. Student B joins SAME session in Tab 2 of the SAME browser (overwrites legacy ci_attempt_auth only)
    const joinBRes = await joinSessionRoute(
      makeReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken,
          accessCode: sessionCode,
          fullName: 'Bob StudentB',
          enrollmentNumber: 'BBA-MULTI-002',
          clientAttemptKey: 'att-same-browser-bob-002',
        },
        sharedBrowserJar.toHeader()
      )
    );
    expect(joinBRes.status).toBe(201);
    sharedBrowserJar.capture(joinBRes);
    const dataB = await joinBRes.json();
    const subB = dataB.submission.id as string;
    expect(subB).not.toBe(subA);

    // Shared jar now has Student B in legacy `ci_attempt_auth`, while scoped cookies remain intact for both
    expect(sharedBrowserJar.get(STUDENT_ATTEMPT_COOKIE_NAME)).toContain(`v1.${subB}.`);
    expect(sharedBrowserJar.get(getAttemptCookieName(subA))).toContain(`v1.${subA}.`);
    expect(sharedBrowserJar.get(getAttemptCookieName(subB))).toContain(`v1.${subB}.`);

    await submissionSessionRoute(
      makeReq(
        `http://localhost/api/submissions/${subB}/session`,
        'POST',
        { action: 'enter', tabId: 'tab-bob', rulesAcknowledged: true, fullscreenActive: true },
        sharedBrowserJar.toHeader()
      ),
      { params: Promise.resolve({ id: subB }) }
    );

    // 3. Student A can STILL save answers, send heartbeat, refresh exam/submission in Tab 1 after Student B joined!
    const saveARes1 = await saveAnswerRoute(
      makeReq(
        `http://localhost/api/submissions/${subA}`,
        'PATCH',
        {
          questionId: 'BBA-001',
          value: BBA_QUESTIONS.find((q) => q.id === 'BBA-001')!.correctAnswer,
          tabId: 'tab-alice',
        },
        sharedBrowserJar.toHeader()
      ),
      { params: Promise.resolve({ id: subA }) }
    );
    expect(saveARes1.status).toBe(200);

    const hbARes = await submissionSessionRoute(
      makeReq(
        `http://localhost/api/submissions/${subA}/session`,
        'POST',
        { action: 'heartbeat', tabId: 'tab-alice' },
        sharedBrowserJar.toHeader()
      ),
      { params: Promise.resolve({ id: subA }) }
    );
    expect(hbARes.status).toBe(200);

    // Refresh recovery for Student A on same browser returns Student A's own exam payload + submission + timer
    const examARes = await getExamRoute(
      makeReq(
        `http://localhost/api/exams/${BBA_EXAM_ID}?sub=${encodeURIComponent(subA)}`,
        'GET',
        undefined,
        sharedBrowserJar.toHeader(),
        { 'x-enforce-attempt-auth': '1' }
      ),
      { params: Promise.resolve({ id: BBA_EXAM_ID }) }
    );
    expect(examARes.status).toBe(200);

    const reloadARes = await getSubmissionRoute(
      makeReq(
        `http://localhost/api/submissions/${subA}?tabId=tab-alice`,
        'GET',
        undefined,
        sharedBrowserJar.toHeader()
      ),
      { params: Promise.resolve({ id: subA }) }
    );
    expect(reloadARes.status).toBe(200);
    const reloadABody = await reloadARes.json();
    expect(reloadABody.submission.studentName).toBe('Alice StudentA');
    expect(reloadABody.submission.answers['BBA-001'].value).toBe(
      BBA_QUESTIONS.find((q) => q.id === 'BBA-001')!.correctAnswer
    );

    // 4. Student B independently saves answers & refreshes
    const saveBRes = await saveAnswerRoute(
      makeReq(
        `http://localhost/api/submissions/${subB}`,
        'PATCH',
        {
          questionId: 'BBA-002',
          value: BBA_QUESTIONS.find((q) => q.id === 'BBA-002')!.correctAnswer,
          tabId: 'tab-bob',
        },
        sharedBrowserJar.toHeader()
      ),
      { params: Promise.resolve({ id: subB }) }
    );
    expect(saveBRes.status).toBe(200);

    // 5. Third student (Student C) joins SAME browser & SAME session — neither A nor B is invalidated!
    const joinCRes = await joinSessionRoute(
      makeReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken,
          accessCode: sessionCode,
          fullName: 'Charlie StudentC',
          enrollmentNumber: 'BBA-MULTI-003',
          clientAttemptKey: 'att-same-browser-charlie-003',
        },
        sharedBrowserJar.toHeader()
      )
    );
    expect(joinCRes.status).toBe(201);
    sharedBrowserJar.capture(joinCRes);
    const dataC = await joinCRes.json();
    const subC = dataC.submission.id as string;

    await submissionSessionRoute(
      makeReq(
        `http://localhost/api/submissions/${subC}/session`,
        'POST',
        { action: 'enter', tabId: 'tab-charlie', rulesAcknowledged: true, fullscreenActive: true },
        sharedBrowserJar.toHeader()
      ),
      { params: Promise.resolve({ id: subC }) }
    );

    // A, B, and C ALL still save & heartbeat & submit cleanly
    for (const [subId, qId, tabId] of [
      [subA, 'BBA-D41', 'tab-alice'],
      [subB, 'BBA-D41', 'tab-bob'],
      [subC, 'BBA-D41', 'tab-charlie'],
    ] as const) {
      const saveRes = await saveAnswerRoute(
        makeReq(
          `http://localhost/api/submissions/${subId}`,
          'PATCH',
          { questionId: qId, value: `Independent answer for ${subId}`, tabId },
          sharedBrowserJar.toHeader()
        ),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(saveRes.status).toBe(200);

      const submitRes = await finalizeSubmissionRoute(
        makeReq(
          `http://localhost/api/submissions/${subId}`,
          'POST',
          { tabId },
          sharedBrowserJar.toHeader()
        ),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(submitRes.status).toBe(200);
    }

    // Grade & publish A and verify A & B remain distinct submissions
    const descQs = BBA_QUESTIONS.filter((q) => q.type === 'descriptive');
    for (const dq of descQs) {
      await gradeSubmissionRoute(
        makeReq(
          `http://localhost/api/submissions/${subA}/grade`,
          'POST',
          {
            questionId: dq.id,
            criteriaMarks: { [dq.practicalCriteria![0].id]: 4 },
            feedback: 'Good.',
          },
          instCookieHeader
        ),
        { params: Promise.resolve({ id: subA }) }
      );
    }
    await gradeSubmissionRoute(
      makeReq(`http://localhost/api/submissions/${subA}/grade`, 'POST', { action: 'finalize' }, instCookieHeader),
      { params: Promise.resolve({ id: subA }) }
    );
    await gradeSubmissionRoute(
      makeReq(`http://localhost/api/submissions/${subA}/grade`, 'POST', { action: 'publish' }, instCookieHeader),
      { params: Promise.resolve({ id: subA }) }
    );

    const verifyARes = await verifyResultRoute(
      makeReq('http://localhost/api/results/verify', 'POST', {
        studentReference: dataA.studentReference,
        accessCode: dataA.resultAccessCode,
      })
    );
    expect(verifyARes.status).toBe(200);
    const verifiedA = await verifyARes.json();
    expect(verifiedA.status).toBe('published');
    expect(verifiedA.result.studentName).toBe('Alice StudentA');
    expect(verifiedA.result.marksObtained).toBe(22); // BBA-001 (2) + 5*4 (20)

    const verifyBPreRes = await verifyResultRoute(
      makeReq('http://localhost/api/results/verify', 'POST', {
        studentReference: dataB.studentReference,
        accessCode: dataB.resultAccessCode,
      })
    );
    expect(verifyBPreRes.status).toBe(200);
    expect((await verifyBPreRes.json()).status).toBe('under_evaluation');
  });

  it('Separate-Browser Scenario: enforces strict cross-student credential isolation across 3 independent browser cookie jars', async () => {
    const { invitationToken, sessionCode } = await setupActiveBbaSession();
    const jarA = new CookieJar();
    const jarB = new CookieJar();
    const jarC = new CookieJar();

    const joinA = await joinSessionRoute(
      makeReq('http://localhost/api/sessions/join', 'POST', {
        invitationToken,
        accessCode: sessionCode,
        fullName: 'Separate Alpha',
        enrollmentNumber: 'SEP-001',
        clientAttemptKey: 'att-sep-alpha',
      })
    );
    expect(joinA.status).toBe(201);
    jarA.capture(joinA);
    const subA = (await joinA.json()).submission.id as string;

    const joinB = await joinSessionRoute(
      makeReq('http://localhost/api/sessions/join', 'POST', {
        invitationToken,
        accessCode: sessionCode,
        fullName: 'Separate Beta',
        enrollmentNumber: 'SEP-002',
        clientAttemptKey: 'att-sep-beta',
      })
    );
    expect(joinB.status).toBe(201);
    jarB.capture(joinB);
    const subB = (await joinB.json()).submission.id as string;

    const joinC = await joinSessionRoute(
      makeReq('http://localhost/api/sessions/join', 'POST', {
        invitationToken,
        accessCode: sessionCode,
        fullName: 'Separate Gamma',
        enrollmentNumber: 'SEP-003',
        clientAttemptKey: 'att-sep-gamma',
      })
    );
    expect(joinC.status).toBe(201);
    jarC.capture(joinC);
    const subC = (await joinC.json()).submission.id as string;

    // Enter sessions independently
    for (const [subId, jar, tab] of [
      [subA, jarA, 'tab-sep-a'],
      [subB, jarB, 'tab-sep-b'],
      [subC, jarC, 'tab-sep-c'],
    ] as const) {
      const enterRes = await submissionSessionRoute(
        makeReq(
          `http://localhost/api/submissions/${subId}/session`,
          'POST',
          { action: 'enter', tabId: tab, rulesAcknowledged: true, fullscreenActive: true },
          jar.toHeader()
        ),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(enterRes.status).toBe(200);
    }

    // Student A CANNOT read, save, heartbeat, fetch exam for, or submit Student B's attempt (and vice versa)
    expect(
      (
        await getSubmissionRoute(
          makeReq(`http://localhost/api/submissions/${subB}`, 'GET', undefined, jarA.toHeader()),
          { params: Promise.resolve({ id: subB }) }
        )
      ).status
    ).toBe(401);

    expect(
      (
        await saveAnswerRoute(
          makeReq(
            `http://localhost/api/submissions/${subB}`,
            'PATCH',
            { questionId: 'BBA-001', value: 'A', tabId: 'tab-sep-b' },
            jarA.toHeader()
          ),
          { params: Promise.resolve({ id: subB }) }
        )
      ).status
    ).toBe(401);

    expect(
      (
        await getSessionRoute(
          makeReq(`http://localhost/api/submissions/${subA}/session`, 'GET', undefined, jarB.toHeader()),
          { params: Promise.resolve({ id: subA }) }
        )
      ).status
    ).toBe(401);

    expect(
      (
        await getExamRoute(
          makeReq(
            `http://localhost/api/exams/${BBA_EXAM_ID}?sub=${encodeURIComponent(subA)}`,
            'GET',
            undefined,
            jarB.toHeader(),
            { 'x-enforce-attempt-auth': '1' }
          ),
          { params: Promise.resolve({ id: BBA_EXAM_ID }) }
        )
      ).status
    ).toBe(401);

    expect(
      (
        await finalizeSubmissionRoute(
          makeReq(`http://localhost/api/submissions/${subA}`, 'POST', { tabId: 'tab-sep-a' }, jarC.toHeader()),
          { params: Promise.resolve({ id: subA }) }
        )
      ).status
    ).toBe(401);

    // Meanwhile all 3 owners still save, reload, and submit cleanly with their own cookie jars
    for (const [subId, jar, tab] of [
      [subA, jarA, 'tab-sep-a'],
      [subB, jarB, 'tab-sep-b'],
      [subC, jarC, 'tab-sep-c'],
    ] as const) {
      expect(
        (
          await saveAnswerRoute(
            makeReq(
              `http://localhost/api/submissions/${subId}`,
              'PATCH',
              { questionId: 'BBA-001', value: BBA_QUESTIONS[0].correctAnswer, tabId: tab },
              jar.toHeader()
            ),
            { params: Promise.resolve({ id: subId }) }
          )
        ).status
      ).toBe(200);

      expect(
        (
          await finalizeSubmissionRoute(
            makeReq(`http://localhost/api/submissions/${subId}`, 'POST', { tabId: tab }, jar.toHeader()),
            { params: Promise.resolve({ id: subId }) }
          )
        ).status
      ).toBe(200);
    }
  });
});
