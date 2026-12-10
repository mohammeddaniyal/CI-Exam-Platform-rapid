import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { BBA_QUESTIONS, BBA_LEGACY_QUESTIONS } from '../src/data/bba-questions';
import { BBA_EXAM_ID, buildLegacyBbaExamDefinition } from '../src/data/bba-exam-blueprint';
import { buildStaticQuestionMap, validateAndSanitizeStudentAnswer } from '../src/lib/data/repository-helpers';
import { ExamRepository } from '../src/lib/data/exam-repository';
import {
  getOfficialWordmarkAsset,
  generateStudentReportPDF,
  generateInstructorReportPDF,
} from '../src/lib/pdf/report-generator';
import { POST as createSessionRoute } from '../src/app/api/instructor/sessions/route';
import { POST as sessionLifecycleRoute } from '../src/app/api/instructor/sessions/[id]/route';
import { POST as joinSessionRoute } from '../src/app/api/sessions/join/route';
import { GET as getExamRoute } from '../src/app/api/exams/[id]/route';
import {
  GET as getSubmissionRoute,
  PATCH as saveAnswerRoute,
} from '../src/app/api/submissions/[id]/route';
import { POST as submissionSessionRoute } from '../src/app/api/submissions/[id]/session/route';
import { POST as loginInstructorRoute } from '../src/app/api/instructor/auth/route';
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
        .map(([k, v]) => `${k}=${v}`)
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

describe('Final UI Refinement: Minimal Descriptive Answer UX, Length Caps & Official Wordmark', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Test-Key-Refinement-UI-2026';
    process.env.INSTRUCTOR_KEY_DANIYAL = 'Test-Key-Daniyal-UI-2026';
    process.env.AUTH_SECRET = 'test-auth-secret-final-ui-refinement-2026';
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

  it('defines exact suggestedWords and maxCharacters on BBA-D41 through BBA-D45 and enforces server & historical rules', async () => {
    const expectedLimits: Record<string, { marks: number; suggestedWords: string; maxCharacters: number }> = {
      'BBA-D41': { marks: 6, suggestedWords: '80–120', maxCharacters: 1200 },
      'BBA-D42': { marks: 6, suggestedWords: '80–120', maxCharacters: 1200 },
      'BBA-D43': { marks: 6, suggestedWords: '100–150', maxCharacters: 1500 },
      'BBA-D44': { marks: 6, suggestedWords: '80–120', maxCharacters: 1200 },
      'BBA-D45': { marks: 6, suggestedWords: '150–220', maxCharacters: 2200 },
    };

    for (const [qId, spec] of Object.entries(expectedLimits)) {
      const q = BBA_QUESTIONS.find((item) => item.id === qId);
      expect(q).toBeDefined();
      expect(q!.marks).toBe(spec.marks);
      expect(q!.suggestedWords).toBe(spec.suggestedWords);
      expect(q!.maxCharacters).toBe(spec.maxCharacters);
    }

    // Legacy historical BBA-041 retains full 50,000-character compatibility without synthetic cap
    const qMap = buildStaticQuestionMap();
    const legacyExam = buildLegacyBbaExamDefinition(qMap);
    expect(BBA_LEGACY_QUESTIONS[0].maxCharacters).toBeUndefined();
    const legacyValid = validateAndSanitizeStudentAnswer(legacyExam, qMap, {
      questionId: 'BBA-041',
      value: 'L'.repeat(3000),
    });
    expect(String(legacyValid.value)).toHaveLength(3000);

    // Join session & test client payload metadata + API PATCH character enforcement across all 5 descriptive items
    const loginRes = await loginInstructorRoute(
      makeJsonReq('http://localhost/api/instructor/auth', 'POST', {
        accessKey: 'Test-Key-Daniyal-UI-2026',
      })
    );
    const instructorCookie = extractSetCookieValue(loginRes, INSTRUCTOR_AUTH_COOKIE_NAME)!;
    const daniyalCookies = { [INSTRUCTOR_AUTH_COOKIE_NAME]: instructorCookie };

    const createRes = await createSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, title: 'Limits Check', durationMinutes: 75 },
        daniyalCookies
      )
    );
    const sessionId = (await createRes.json()).session.id as string;
    const { invitationToken, accessCode } = await (
      await sessionLifecycleRoute(
        makeJsonReq(
          `http://localhost/api/instructor/sessions/${sessionId}`,
          'POST',
          { action: 'start' },
          daniyalCookies
        ),
        { params: Promise.resolve({ id: sessionId }) }
      )
    ).json();

    const joinRes = await joinSessionRoute(
      makeJsonReq('http://localhost/api/sessions/join', 'POST', {
        invitationToken,
        accessCode,
        fullName: 'Nisha Rao',
        enrollmentNumber: 'BBA-2026-777',
      })
    );
    expect(joinRes.status).toBe(201);
    const subId = (await joinRes.json()).submission.id as string;
    const studentCookie = extractSetCookieValue(joinRes, 'ci_attempt_auth')!;

    await submissionSessionRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${subId}/session`,
        'POST',
        { action: 'enter', tabId: 'tab-nisha', rulesAcknowledged: true },
        { ci_attempt_auth: studentCookie }
      ),
      { params: Promise.resolve({ id: subId }) }
    );

    const examPayload = (
      await (
        await getExamRoute(
          makeJsonReq(
            `http://localhost/api/exams/${BBA_EXAM_ID}`,
            'GET',
            undefined,
            { ci_attempt_auth: studentCookie },
            { 'x-enforce-attempt-auth': '1' }
          ),
          { params: Promise.resolve({ id: BBA_EXAM_ID }) }
        )
      ).json()
    ).session;

    for (const [qId, spec] of Object.entries(expectedLimits)) {
      const sanitizedQ = examPayload.questions.find((q: { id: string }) => q.id === qId);
      expect(sanitizedQ.maxCharacters).toBe(spec.maxCharacters);
      expect(sanitizedQ.suggestedWords).toBe(spec.suggestedWords);

      // Exceeding by 1 character rejected 400 by server
      const overRes = await saveAnswerRoute(
        makeJsonReq(
          `http://localhost/api/submissions/${subId}`,
          'PATCH',
          {
            questionId: qId,
            value: 'X'.repeat(spec.maxCharacters + 1),
            tabId: 'tab-nisha',
          },
          { ci_attempt_auth: studentCookie }
        ),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(overRes.status).toBe(400);
      expect((await overRes.json()).error).toMatch(/exceeds the maximum limit/i);

      // Exact limit persists cleanly via autosave PATCH and restores on GET
      const exactRes = await saveAnswerRoute(
        makeJsonReq(
          `http://localhost/api/submissions/${subId}`,
          'PATCH',
          {
            questionId: qId,
            value: 'A'.repeat(spec.maxCharacters),
            tabId: 'tab-nisha',
          },
          { ci_attempt_auth: studentCookie }
        ),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(exactRes.status).toBe(200);
    }

    const reloadRes = await getSubmissionRoute(
      makeJsonReq(`http://localhost/api/submissions/${subId}`, 'GET', undefined, {
        ci_attempt_auth: studentCookie,
      }),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(reloadRes.status).toBe(200);
    const reloaded = (await reloadRes.json()).submission;
    expect(reloaded.answers['BBA-D41'].value).toHaveLength(1200);
    expect(reloaded.answers['BBA-D43'].value).toHaveLength(1500);
    expect(reloaded.answers['BBA-D45'].value).toHaveLength(2200);
  });

  it('removes dynamic word/char counters and duplicate save statuses from descriptive writing area while keeping header status and offline flush', () => {
    const takeSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/exam/[id]/take/page.tsx'),
      'utf-8'
    );

    const descriptiveBlockStart = takeSrc.indexOf("{/* Type 9: Descriptive Written Response");
    const descriptiveBlockEnd = takeSrc.indexOf("{/* Navigation Controls */}");
    expect(descriptiveBlockStart).toBeGreaterThan(-1);
    expect(descriptiveBlockEnd).toBeGreaterThan(descriptiveBlockStart);

    const descriptiveBlock = takeSrc.slice(descriptiveBlockStart, descriptiveBlockEnd);
    expect(descriptiveBlock).not.toContain('wordCount');
    expect(descriptiveBlock).not.toContain('.length} chars');
    expect(descriptiveBlock).not.toContain('syncLabel');
    expect(descriptiveBlock).not.toContain('Retry Save');
    expect(descriptiveBlock).toContain('Your Written Response');
    expect(descriptiveBlock).toContain('maxLength={maxChars}');
    expect(descriptiveBlock).toContain('Suggested guide: around {currentQuestion.suggestedWords} words.');
    expect(descriptiveBlock).toContain('Maximum limit of {maxChars} characters reached.');

    // Global header status + offline flush recovery remain intact
    expect(takeSrc).toContain('ci_unsynced_${submissionId}');
    expect(takeSrc).toContain('void flushPendingSaves()');
    expect(takeSrc).toContain('isOnline && saveStatus === \'error\'');
  });

  it('uses the official Code Impact wordmark on matching dark navy (#0A1A2B) surfaces across all branded pages and report PDFs', async () => {
    // Original source JPEG under public/images/brand/ and square icon PNG preserved untouched
    expect(fs.existsSync(path.resolve(process.cwd(), 'public/images/brand/logo-text.jpeg'))).toBe(true);
    const wordmarkAsset = getOfficialWordmarkAsset();
    expect(wordmarkAsset).not.toBeNull();
    expect(wordmarkAsset!.widthPx).toBe(505);
    expect(wordmarkAsset!.heightPx).toBe(85);
    expect(wordmarkAsset!.aspectRatio).toBeCloseTo(505 / 85, 3);

    const logoComponentSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/brand/logo.tsx'),
      'utf-8'
    );
    expect(logoComponentSrc).toContain('/brand/logo-wordmark-navy.png');
    expect(logoComponentSrc).toContain('alt="CODE IMPACT"');

    const brandedPages = [
      'src/app/page.tsx',
      'src/app/not-found.tsx',
      'src/app/instructor/login/page.tsx',
      'src/app/instructor/(portal)/layout.tsx',
      'src/components/exam/student-session-join-client.tsx',
      'src/components/exam/student-exam-entry-client.tsx',
      'src/app/exam/[id]/take/page.tsx',
      'src/app/check-result/page.tsx',
      'src/app/exam/[id]/result/[submissionId]/page.tsx',
    ];
    for (const relPath of brandedPages) {
      const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
      expect(src).toContain('<CodeImpactLogo');
      expect(src).toContain('bg-[#0A1A2B]');
    }

    // Verify generated student & instructor PDFs embed exact 505x85 wordmark on navy banner without Academy leakage
    const exam = await ExamRepository.createExam({
      title: 'Wordmark PDF Check',
      description: 'Verifies embedded wordmark PDF banner.',
      instructions: 'Complete exam.',
      durationMinutes: 30,
      passingPercentage: 40,
      status: 'draft',
      questionIds: ['HTML-D01-S02-001', 'CSS-D15-S02-001'],
    });
    await ExamRepository.publishExam(exam.id);
    const sub = await ExamRepository.startSubmission(exam.id, {
      studentName: 'Rohan Joshi',
    });
    await ExamRepository.saveAnswer(sub.id, { questionId: 'HTML-D01-S02-001', value: 'B' });
    await ExamRepository.saveAnswer(sub.id, {
      questionId: 'CSS-D15-S02-001',
      value: 'var(--brand-color)',
    });
    await ExamRepository.finalizeSubmission(sub.id);

    const stored = (await ExamRepository.getSubmission(sub.id))!;
    const report = await ExamRepository.getEvaluationReport(sub.id);

    const studentPdf = Buffer.from(generateStudentReportPDF(report, exam));
    const instructorPdf = Buffer.from(generateInstructorReportPDF(report, exam, stored));

    for (const buf of [studentPdf, instructorPdf]) {
      expect(buf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(buf.includes('/Width 505')).toBe(true);
      expect(buf.includes('/Height 85')).toBe(true);
      expect(buf.includes('Code Impact')).toBe(true);
      expect(buf.includes('Code Impact Academy')).toBe(false);
    }
  });
});
