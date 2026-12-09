import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST as loginInstructor } from '../src/app/api/instructor/auth/route';
import { POST as createSessionRoute } from '../src/app/api/instructor/sessions/route';
import { POST as sessionLifecycleRoute } from '../src/app/api/instructor/sessions/[id]/route';
import { POST as joinSessionRoute } from '../src/app/api/sessions/join/route';
import { GET as getMonitorRoute } from '../src/app/api/exams/[id]/monitor/route';
import {
  GET as getSubmissionRoute,
  POST as finalizeSubmissionRoute,
} from '../src/app/api/submissions/[id]/route';
import { POST as submissionSessionRoute } from '../src/app/api/submissions/[id]/session/route';
import { POST as gradeSubmissionRoute } from '../src/app/api/submissions/[id]/grade/route';
import { POST as verifyResultRoute } from '../src/app/api/results/verify/route';
import { BBA_EXAM_ID } from '../src/data/bba-exam-blueprint';
import { BCA_EXAM_ID } from '../src/data/bca-exam-blueprint';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { SupabasePostgresAdapter } from '../src/lib/data/adapters/supabase-postgres-adapter';
import { shouldReportWindowBlur } from '../src/lib/session/focus-monitor';
import { codeUsesStandardInput, runCProgram } from '../src/lib/sandbox/c-runner';
import { generateInstructorReportPDF, generateStudentReportPDF } from '../src/lib/pdf/report-generator';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import {
  resetAllResultVerifyRateLimits,
  resetAllSessionJoinRateLimits,
} from '../src/lib/security/rate-limiter';

const ORIGINAL_ENV = { ...process.env };

function makeReq(
  url: string,
  method: string,
  body?: unknown,
  cookieHeader?: string
): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function extractCookie(res: Response, name: string): string | null {
  const headers =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie') as string]
        : [];
  for (const h of headers) {
    const m = h.match(new RegExp(`^${name}=([^;]+)`));
    if (m) return decodeURIComponent(m[1]);
  }
  return null;
}

async function loginDaniyal(): Promise<string> {
  const res = await loginInstructor(
    makeReq('http://localhost/api/instructor/auth', 'POST', {
      accessKey: 'Daniyal-Release-Key-2026',
    })
  );
  expect(res.status).toBe(200);
  const val = extractCookie(res, INSTRUCTOR_AUTH_COOKIE_NAME)!;
  return `${INSTRUCTOR_AUTH_COOKIE_NAME}=${encodeURIComponent(val)}`;
}

describe('Final Release Enhancements: Violations, Overall Instructor Feedback, and C Sandbox', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Master-Release-Key-2026';
    process.env.INSTRUCTOR_KEY_DANIYAL = 'Daniyal-Release-Key-2026';
    process.env.AUTH_SECRET = 'release-qa-auth-secret-32-chars-minimum-2026';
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

  describe('1. Focus Violations & False-Positive Prevention', () => {
    it('prevents false positives for iframe preview focus, transient focus flickers, dialogs, and fullscreen entry transitions', () => {
      const base = {
        isTerminal: false,
        isPaused: false,
        isSuspended: false,
        isDisqualified: false,
        supersededByNewTab: false,
        requiresFullscreenEntry: false,
        suppressFullscreenTransition: false,
        isSubmitting: false,
        hasDocumentFocus: false,
        isDocumentHidden: false,
        activeElementTagName: 'TEXTAREA',
      };

      expect(shouldReportWindowBlur(base)).toBe(true);
      // Embedded HTML/CSS preview iframe focus must NOT trigger violation
      expect(shouldReportWindowBlur({ ...base, activeElementTagName: 'IFRAME' })).toBe(false);
      // Transient blur where focus already returned must NOT trigger violation
      expect(shouldReportWindowBlur({ ...base, hasDocumentFocus: true })).toBe(false);
      // Visibility hidden is already handled by visibilitychange (avoid double counting)
      expect(shouldReportWindowBlur({ ...base, isDocumentHidden: true })).toBe(false);
      // Fullscreen entry/transition/submit states must NOT trigger violation
      expect(shouldReportWindowBlur({ ...base, requiresFullscreenEntry: true })).toBe(false);
      expect(shouldReportWindowBlur({ ...base, suppressFullscreenTransition: true })).toBe(false);
      expect(shouldReportWindowBlur({ ...base, isSubmitting: true })).toBe(false);
      expect(shouldReportWindowBlur({ ...base, isPaused: true })).toBe(false);
    });

    it('detects, timestamps, deduplicates, and surfaces window blur, tab switch, and fullscreen exit without auto-penalizing', async () => {
      const instCookie = await loginDaniyal();
      const createRes = await createSessionRoute(
        makeReq(
          'http://localhost/api/instructor/sessions',
          'POST',
          { examId: BCA_EXAM_ID, title: 'Violations Audit Batch', durationMinutes: 90 },
          instCookie
        )
      );
      const { session } = await createRes.json();
      const startRes = await sessionLifecycleRoute(
        makeReq(
          `http://localhost/api/instructor/sessions/${session.id}`,
          'POST',
          { action: 'start' },
          instCookie
        ),
        { params: Promise.resolve({ id: session.id }) }
      );
      const { invitationToken, accessCode } = await startRes.json();

      const joinRes = await joinSessionRoute(
        makeReq('http://localhost/api/sessions/join', 'POST', {
          invitationToken,
          accessCode,
          fullName: 'Focus Audit Student',
          enrollmentNumber: 'BCA-FOC-01',
          clientAttemptKey: 'focus-audit-1',
        })
      );
      const joined = await joinRes.json();
      const subId = joined.submission.id as string;
      const attemptCookie = `ci_attempt_auth=${encodeURIComponent(extractCookie(joinRes, 'ci_attempt_auth')!)}`;

      await submissionSessionRoute(
        makeReq(
          `http://localhost/api/submissions/${subId}/session`,
          'POST',
          { action: 'enter', tabId: 'tab-foc-1', rulesAcknowledged: true, fullscreenActive: true },
          attemptCookie
        ),
        { params: Promise.resolve({ id: subId }) }
      );

      // 1. Window focus loss (window_blur) recorded with trigger & timestamp; never auto-penalizes
      const blurRes = await submissionSessionRoute(
        makeReq(
          `http://localhost/api/submissions/${subId}/session`,
          'POST',
          {
            action: 'violation',
            type: 'tab_hidden',
            tabId: 'tab-foc-1',
            incidentId: 'blur-100',
            trigger: 'window_blur',
          },
          attemptCookie
        ),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(blurRes.status).toBe(200);
      const blurData = await blurRes.json();
      expect(blurData.countedViolation).toBe(true);
      expect(blurData.autoSubmitted).toBe(false);
      expect(blurData.session.violationCount).toBe(1);

      // 2. Simultaneous fullscreen exit within dedup window is deduplicated cleanly
      const dupFsRes = await submissionSessionRoute(
        makeReq(
          `http://localhost/api/submissions/${subId}/session`,
          'POST',
          {
            action: 'violation',
            type: 'fullscreen_exited',
            tabId: 'tab-foc-1',
            incidentId: 'fs-100',
            trigger: 'fullscreen_exit',
          },
          attemptCookie
        ),
        { params: Promise.resolve({ id: subId }) }
      );
      const dupFsData = await dupFsRes.json();
      expect(dupFsData.countedViolation).toBe(false);
      expect(dupFsData.autoSubmitted).toBe(false);
      expect(dupFsData.session.violationCount).toBe(1);

      // 3. Return to window (`tab_visible`) is logged as non-violation activity
      const returnRes = await submissionSessionRoute(
        makeReq(
          `http://localhost/api/submissions/${subId}/session`,
          'POST',
          {
            action: 'violation',
            type: 'tab_visible',
            tabId: 'tab-foc-1',
            trigger: 'window_focus',
          },
          attemptCookie
        ),
        { params: Promise.resolve({ id: subId }) }
      );
      expect((await returnRes.json()).countedViolation).toBe(false);

      // Visible in instructor Live Monitor & Submission Detail control logs
      const monRes = await getMonitorRoute(
        makeReq(`http://localhost/api/exams/${BCA_EXAM_ID}/monitor?sessionId=${session.id}`, 'GET', undefined, instCookie),
        { params: Promise.resolve({ id: BCA_EXAM_ID }) }
      );
      const mon = await monRes.json();
      const blurEv = mon.recentEvents.find(
        (ev: { type: string; metadata?: { trigger?: string } }) =>
          ev.type === 'tab_hidden' && ev.metadata?.trigger === 'window_blur'
      );
      expect(blurEv).toBeDefined();
      expect(blurEv.timestamp).toBeTruthy();

      const detail = await ExamRepository.getInstructorSubmissionDetailData(subId);
      expect(
        detail?.control.events.some(
          (ev) => ev.type === 'tab_visible' && ev.metadata?.trigger === 'window_focus'
        )
      ).toBe(true);
    });
  });

  describe('2. Global Instructor Feedback Across Report Cards & PDFs', () => {
    it('saves and updates overall instructor feedback on published BBA & BCA submissions without changing marks or status', async () => {
      const instCookie = await loginDaniyal();
      const sub = await ExamRepository.startSubmission(BBA_EXAM_ID, {
        studentName: 'Feedback Candidate',
        studentEmail: 'fb@bba.test',
        enrollmentNumber: 'BBA-FB-001',
      });
      await ExamRepository.finalizeSubmission(sub.id);

      // Grade all 5 BBA descriptive questions and publish
      for (const qId of ['BBA-D41', 'BBA-D42', 'BBA-D43', 'BBA-D44', 'BBA-D45']) {
        const gRes = await gradeSubmissionRoute(
          makeReq(
            `http://localhost/api/submissions/${sub.id}/grade`,
            'POST',
            { questionId: qId, criteriaMarks: { [`${qId}-R1`]: 4 }, feedback: 'Good effort' },
            instCookie
          ),
          { params: Promise.resolve({ id: sub.id }) }
        );
        expect(gRes.status).toBe(200);
      }

      expect(
        (
          await gradeSubmissionRoute(
            makeReq(`http://localhost/api/submissions/${sub.id}/grade`, 'POST', { action: 'finalize' }, instCookie),
            { params: Promise.resolve({ id: sub.id }) }
          )
        ).status
      ).toBe(200);
      expect(
        (
          await gradeSubmissionRoute(
            makeReq(`http://localhost/api/submissions/${sub.id}/grade`, 'POST', { action: 'publish' }, instCookie),
            { params: Promise.resolve({ id: sub.id }) }
          )
        ).status
      ).toBe(200);

      const beforeSub = (await ExamRepository.getSubmission(sub.id))!;
      const feedbackMessage =
        'Strong practical clarity across business AI examples. Next, practise structured verification checklists.';

      // Save overall feedback AFTER publication — marks, status, and resultVersion must remain unchanged!
      const fbRes = await gradeSubmissionRoute(
        makeReq(
          `http://localhost/api/submissions/${sub.id}/grade`,
          'POST',
          { action: 'save_overall_feedback', overallFeedback: feedbackMessage },
          instCookie
        ),
        { params: Promise.resolve({ id: sub.id }) }
      );
      expect(fbRes.status).toBe(200);
      const fbBody = await fbRes.json();
      expect(fbBody.submission.overallFeedback).toBe(feedbackMessage);
      expect(fbBody.submission.marksObtained).toBe(beforeSub.marksObtained);
      expect(fbBody.submission.evaluationStatus).toBe('published');
      expect(fbBody.submission.resultVersion).toBe(beforeSub.resultVersion);
      expect(fbBody.report.overallFeedback).toBe(feedbackMessage);

      // Verify student report endpoint includes overallFeedback (via direct repository + PDF generation)
      const fullReport = await ExamRepository.getEvaluationReport(sub.id);
      expect(fullReport.overallFeedback).toBe(feedbackMessage);

      const exam = (await ExamRepository.getExamById(BBA_EXAM_ID))!;
      const updatedSub = (await ExamRepository.getSubmission(sub.id))!;
      const studentPdf = generateStudentReportPDF(fullReport, exam);
      const instructorPdf = generateInstructorReportPDF(fullReport, exam, updatedSub);
      expect(Buffer.from(studentPdf).subarray(0, 5).toString('utf8')).toBe('%PDF-');
      expect(Buffer.from(instructorPdf).subarray(0, 5).toString('utf8')).toBe('%PDF-');

      // Also verify /api/results/verify exposes overallFeedback once credentials match
      const regen = await ExamRepository.regenerateAccessCode(sub.id);
      const verifyRes = await verifyResultRoute(
        makeReq('http://localhost/api/results/verify', 'POST', {
          studentReference: updatedSub.studentReference,
          accessCode: regen.newAccessCode,
        })
      );
      expect(verifyRes.status).toBe(200);
      const verifyBody = await verifyRes.json();
      expect(verifyBody.result.overallFeedback).toBe(feedbackMessage);
    });

    it('defines additive overall_feedback SQL migration and invokes fn_save_overall_feedback RPC', async () => {
      const sql = fs.readFileSync(
        path.resolve(process.cwd(), 'supabase/migrations/20261209000002_overall_feedback_and_focus_triggers.sql'),
        'utf-8'
      );
      expect(sql).toContain('ADD COLUMN IF NOT EXISTS overall_feedback TEXT');
      expect(sql).toContain('fn_save_overall_feedback');
      expect(sql).toContain('fn_record_focus_event');

      const rpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];
      const fakeSubRow = {
        id: 'sub-sb-fb-1',
        exam_id: BBA_EXAM_ID,
        student_name: 'Supabase Student',
        student_reference: 'CI-2026-FB001',
        status: 'evaluated',
        evaluation_status: 'published',
        started_at: '2026-12-08T10:00:00.000Z',
        submitted_at: '2026-12-08T11:00:00.000Z',
        total_marks: 100,
        marks_obtained: 80,
        auto_marks_obtained: 60,
        manual_marks_obtained: 20,
        percentage: 80,
        passed: true,
        overall_feedback: 'Great analytical writing.',
      };

      const mockClient = {
        from: (table: string) => ({
          select: (_c?: string, opts?: { head?: boolean }) => ({
            eq: (_col: string, val: unknown) => ({
              maybeSingle: async () =>
                table === 'examination_submissions'
                  ? { data: fakeSubRow, error: null }
                  : table === 'exams'
                  ? { data: { id: val, total_marks: 100, status: 'published', title: 'BBA Exam', duration_minutes: 75, passing_percentage: 40, created_at: '2026-12-08T00:00:00.000Z', updated_at: '2026-12-08T00:00:00.000Z' }, error: null }
                  : { data: null, error: null },
              order: () => Promise.resolve({ data: [], error: null }),
            }),
            then: (resolve: (v: unknown) => void) =>
              Promise.resolve(opts?.head ? { count: 120, error: null } : { data: [], error: null }).then(resolve),
          }),
        }),
        rpc: async (fn: string, params: Record<string, unknown>) => {
          rpcCalls.push({ fn, params });
          return { data: { ok: true }, error: null };
        },
      } as unknown as SupabaseClient;

      const adapter = new SupabasePostgresAdapter(() => mockClient);
      const res = await adapter.saveOverallFeedback('sub-sb-fb-1', 'Great analytical writing.', 'inst-daniyal');
      expect(rpcCalls[0].fn).toBe('fn_save_overall_feedback');
      expect(rpcCalls[0].params.p_overall_feedback).toBe('Great analytical writing.');
      expect(res.submission.overallFeedback).toBe('Great analytical writing.');
      expect(res.submission.marksObtained).toBe(80);
    });
  });

  describe('3. Isolated C Execution Sandbox (With & Without scanf Input)', () => {
    it('executes C programs without input, with scanf input, detects compilation errors, and enforces timeout bounds', () => {
      // Program without input (BCA-PRACTICAL-002 pattern)
      const ageRes = runCProgram(
        '#include <stdio.h>\nint main() {\n  int age = 21;\n  printf("Age: %d\\n", age);\n  return 0;\n}'
      );
      expect(ageRes.ok).toBe(true);
      expect(ageRes.exitCode).toBe(0);
      expect(ageRes.stdout).toBe('Age: 21\n');
      expect(codeUsesStandardInput('int age = 21; printf("%d", age);')).toBe(false);

      // Program with scanf input (BCA-PRACTICAL-004 pattern)
      const sumCode =
        '#include <stdio.h>\nint main() {\n  int a, b, sum;\n  scanf("%d %d", &a, &b);\n  sum = a + b;\n  printf("Sum = %d", sum);\n  return 0;\n}';
      expect(codeUsesStandardInput(sumCode)).toBe(true);
      const sumRes = runCProgram(sumCode, '15 27');
      expect(sumRes.ok).toBe(true);
      expect(sumRes.exitCode).toBe(0);
      expect(sumRes.stdout).toBe('Sum = 42');

      // Compilation / syntax error reported cleanly
      const badRes = runCProgram('#include <stdio.h>\nint main() { int x = ; return 0; }');
      expect(badRes.ok).toBe(false);
      expect(badRes.errorType).toBe('compilation');
      expect(badRes.errorMessage).toBeTruthy();

      // Infinite loop terminated safely within timeout limit
      const loopRes = runCProgram('#include <stdio.h>\nint main() { while (1) {} return 0; }', '', {
        timeoutMs: 300,
      });
      expect(loopRes.ok).toBe(false);
      expect(loopRes.errorType).toBe('timeout');
    });
  });
});
