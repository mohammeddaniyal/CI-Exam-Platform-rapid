import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import { POST as loginInstructor } from '../src/app/api/instructor/auth/route';
import { POST as createSessionRoute } from '../src/app/api/instructor/sessions/route';
import { POST as sessionLifecycleRoute } from '../src/app/api/instructor/sessions/[id]/route';
import { POST as joinSessionRoute } from '../src/app/api/sessions/join/route';
import { GET as getMonitorRoute } from '../src/app/api/exams/[id]/monitor/route';
import { POST as startDirectSubmissionRoute } from '../src/app/api/submissions/route';
import {
  PATCH as saveAnswerRoute,
  POST as finalizeSubmissionRoute,
} from '../src/app/api/submissions/[id]/route';
import { POST as submissionSessionRoute } from '../src/app/api/submissions/[id]/session/route';
import { POST as gradeSubmissionRoute } from '../src/app/api/submissions/[id]/grade/route';
import { POST as verifyResultRoute } from '../src/app/api/results/verify/route';
import { GET as downloadReportRoute } from '../src/app/api/reports/[submissionId]/route';
import { BBA_QUESTIONS } from '../src/data/bba-questions';
import {
  BBA_EXAM_ID,
  BBA_EXAM_PASSING_MARKS,
  BBA_EXAM_PASSING_PERCENTAGE,
  BBA_EXAM_TOTAL_MARKS,
  BBA_LEGACY_EXAM_ID,
  HISTORICAL_BBA_90_QUESTION_MARKS,
  buildBbaExamDefinition,
  buildLegacyBbaExamDefinition,
} from '../src/data/bba-exam-blueprint';
import { ExamRepository } from '../src/lib/data/exam-repository';
import {
  buildStaticQuestionMap,
  evaluateSubmissionAgainstExam,
} from '../src/lib/data/repository-helpers';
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
} from '../src/lib/security/student-attempt-auth';
import { RESULT_AUTH_COOKIE_NAME } from '../src/lib/security/result-auth';
import { generateStudentReportPDF } from '../src/lib/pdf/report-generator';
import type { ExamSubmission } from '../src/types/exam';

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

function pdfRawUnescaped(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('latin1').replace(/\\([()\\])/g, '$1');
}

describe('BBA 100-Mark Correction, Historical 90-Mark Preservation & Live Monitoring Integration', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Master-Test-Key-100M-2026';
    process.env.INSTRUCTOR_KEY_DANIYAL = 'Daniyal-100M-Key-2026';
    process.env.INSTRUCTOR_KEY_SACHIN = 'Sachin-100M-Key-2026';
    process.env.AUTH_SECRET = 'test-auth-secret-100-marks-monitor-2026';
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

  async function signInAs(accessKey: string): Promise<Record<string, string>> {
    const res = await loginInstructor(
      makeJsonReq('http://localhost/api/instructor/auth', 'POST', { accessKey })
    );
    expect(res.status).toBe(200);
    const cookie = extractSetCookieValue(res, INSTRUCTOR_AUTH_COOKIE_NAME);
    expect(cookie).toBeTruthy();
    return { [INSTRUCTOR_AUTH_COOKIE_NAME]: cookie as string };
  }

  it('1. Enforces exact 100-mark BBA totals (70 MCQ + 30 descriptive @ 6x5, 40 pass) across blueprint, grading, verify, and PDF', async () => {
    const mcqs = BBA_QUESTIONS.filter((q) => q.type === 'single-choice');
    const descs = BBA_QUESTIONS.filter((q) => q.type === 'descriptive');
    expect(mcqs).toHaveLength(40);
    expect(descs).toHaveLength(5);
    expect(mcqs.reduce((s, q) => s + q.marks, 0)).toBe(70);
    expect(descs.reduce((s, q) => s + q.marks, 0)).toBe(30);
    for (const dq of descs) {
      expect(dq.marks).toBe(6);
      expect(dq.practicalCriteria?.[0].marks).toBe(6);
    }

    const qMap = buildStaticQuestionMap();
    const bbaExam = buildBbaExamDefinition(qMap);
    expect(bbaExam.totalMarks).toBe(BBA_EXAM_TOTAL_MARKS);
    expect(BBA_EXAM_TOTAL_MARKS).toBe(100);
    expect(bbaExam.passingPercentage).toBe(BBA_EXAM_PASSING_PERCENTAGE);
    expect(BBA_EXAM_PASSING_PERCENTAGE).toBe(40);
    expect(BBA_EXAM_PASSING_MARKS).toBe(40);

    // Full flow with partial descriptive marks totaling 40 / 100 exact pass boundary
    const daniyalCookies = await signInAs('Daniyal-100M-Key-2026');
    const sessRes = await createSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, title: '100-Mark Pass Check', durationMinutes: 75 },
        daniyalCookies
      )
    );
    expect(sessRes.status).toBe(201);
    const { session } = await sessRes.json();

    const startRes = await sessionLifecycleRoute(
      makeJsonReq(
        `http://localhost/api/instructor/sessions/${session.id}`,
        'POST',
        { action: 'start' },
        daniyalCookies
      ),
      { params: Promise.resolve({ id: session.id }) }
    );
    expect(startRes.status).toBe(200);
    const { invitationToken, accessCode: sessionCode } = await startRes.json();

    const joinRes = await joinSessionRoute(
      makeJsonReq('http://localhost/api/sessions/join', 'POST', {
        invitationToken,
        accessCode: sessionCode,
        fullName: 'Ananya Verma',
        enrollmentNumber: 'BBA-2026-404',
      })
    );
    expect(joinRes.status).toBe(201);
    const joined = await joinRes.json();
    const subId = joined.submission.id as string;
    const studentRef = joined.studentReference as string;
    const resultAccessCode = joined.resultAccessCode as string;
    const attemptCookie = extractSetCookieValue(joinRes, STUDENT_ATTEMPT_COOKIE_NAME)!;
    expect(attemptCookie).toBeTruthy();
    const studentCookies = {
      [STUDENT_ATTEMPT_COOKIE_NAME]: attemptCookie,
    };

    const tabId = 'tab-100m';
    await submissionSessionRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${subId}/session`,
        'POST',
        { action: 'enter', tabId, rulesAcknowledged: true, fullscreenActive: true },
        studentCookies
      ),
      { params: Promise.resolve({ id: subId }) }
    );

    // Earn exactly 25 auto MCQ marks (e.g. first 25 marks worth of easy/medium questions)
    // Choose 10 easy questions (20 marks) + 5 of the 1-mark medium questions (5 marks) = 25 auto marks
    const oneMarkMediums = mcqs.filter((q) => q.difficulty === 'medium' && q.marks === 1);
    const twoMarkEasies = mcqs.filter((q) => q.difficulty === 'easy');
    const selectedAutoCorrect = new Set([
      ...twoMarkEasies.slice(0, 10).map((q) => q.id),
      ...oneMarkMediums.slice(0, 5).map((q) => q.id),
    ]);

    for (const q of mcqs) {
      const value = selectedAutoCorrect.has(q.id)
        ? (q.correctAnswer as string)
        : q.options!.find((o) => o.id !== q.correctAnswer)!.id;
      const saveRes = await saveAnswerRoute(
        makeJsonReq(
          `http://localhost/api/submissions/${subId}`,
          'PATCH',
          { questionId: q.id, value, tabId },
          studentCookies
        ),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(saveRes.status).toBe(200);
    }

    for (const dq of descs) {
      const saveDesc = await saveAnswerRoute(
        makeJsonReq(
          `http://localhost/api/submissions/${subId}`,
          'PATCH',
          { questionId: dq.id, value: `Structured BBA answer for ${dq.id}`, tabId },
          studentCookies
        ),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(saveDesc.status).toBe(200);
    }

    const submitRes = await finalizeSubmissionRoute(
      makeJsonReq(`http://localhost/api/submissions/${subId}`, 'POST', { tabId }, studentCookies),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(submitRes.status).toBe(200);

    // Grade descriptive questions with partial fractional marks totaling 15 / 30:
    // 2.5 + 3 + 3.5 + 2.5 + 3.5 = 15 manual marks -> 25 + 15 = 40 / 100 exact pass boundary!
    const partialMarks = [2.5, 3, 3.5, 2.5, 3.5];
    for (let i = 0; i < descs.length; i++) {
      const dq = descs[i];
      const critId = dq.practicalCriteria![0].id;
      const res = await gradeSubmissionRoute(
        makeJsonReq(
          `http://localhost/api/submissions/${subId}/grade`,
          'POST',
          {
            questionId: dq.id,
            criteriaMarks: { [critId]: partialMarks[i] },
            feedback: `Partial credit ${partialMarks[i]}/6`,
          },
          daniyalCookies
        ),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(res.status).toBe(200);
    }

    expect(
      (
        await gradeSubmissionRoute(
          makeJsonReq(
            `http://localhost/api/submissions/${subId}/grade`,
            'POST',
            { action: 'finalize' },
            daniyalCookies
          ),
          { params: Promise.resolve({ id: subId }) }
        )
      ).status
    ).toBe(200);
    expect(
      (
        await gradeSubmissionRoute(
          makeJsonReq(
            `http://localhost/api/submissions/${subId}/grade`,
            'POST',
            { action: 'publish' },
            daniyalCookies
          ),
          { params: Promise.resolve({ id: subId }) }
        )
      ).status
    ).toBe(200);

    const verifyRes = await verifyResultRoute(
      makeJsonReq('http://localhost/api/results/verify', 'POST', {
        studentReference: studentRef,
        accessCode: resultAccessCode,
      })
    );
    expect(verifyRes.status).toBe(200);
    const verifyBody = await verifyRes.json();
    expect(verifyBody.status).toBe('published');
    expect(verifyBody.result.totalMarks).toBe(100);
    expect(verifyBody.result.autoMarksObtained).toBe(25);
    expect(verifyBody.result.manualMarksObtained).toBe(15);
    expect(verifyBody.result.marksObtained).toBe(40);
    expect(verifyBody.result.percentage).toBe(40);
    expect(verifyBody.result.passed).toBe(true);

    const resultCookie = extractSetCookieValue(verifyRes, RESULT_AUTH_COOKIE_NAME)!;
    const studentPdfRes = await downloadReportRoute(
      makeJsonReq(
        `http://localhost/api/reports/${subId}?type=student`,
        'GET',
        undefined,
        { [RESULT_AUTH_COOKIE_NAME]: resultCookie }
      ),
      { params: Promise.resolve({ submissionId: subId }) }
    );
    expect(studentPdfRes.status).toBe(200);
    const studentPdfRaw = pdfRawUnescaped(new Uint8Array(await studentPdfRes.arrayBuffer()));
    expect(studentPdfRaw).toContain('40 / 100');
    expect(studentPdfRaw).toContain('25 / 70');
    expect(studentPdfRaw).toContain('15 / 30');
    expect(studentPdfRaw).toContain('40% (40 / 100)');

    const instructorPdfRes = await downloadReportRoute(
      makeJsonReq(
        `http://localhost/api/reports/${subId}?type=instructor`,
        'GET',
        undefined,
        daniyalCookies
      ),
      { params: Promise.resolve({ submissionId: subId }) }
    );
    expect(instructorPdfRes.status).toBe(200);
    const instructorPdfRaw = pdfRawUnescaped(new Uint8Array(await instructorPdfRes.arrayBuffer()));
    expect(instructorPdfRaw).toContain('40 / 100');
    expect(instructorPdfRaw).toContain('Descriptive: 15 pts');
    expect(instructorPdfRaw).toContain('Complete Question & Answer Audit Sheet (45 Items)');
  }, 30000);

  it('2. Preserves historical 90-mark BBA submissions without distortion when re-evaluated, graded, verified, or exported as PDF', async () => {
    const qMap = buildStaticQuestionMap();
    const v2Exam = buildBbaExamDefinition(qMap);
    const legacyExam = buildLegacyBbaExamDefinition(qMap);
    expect(legacyExam.id).toBe(BBA_LEGACY_EXAM_ID);
    expect(legacyExam.totalMarks).toBe(90);

    // Construct a historical v2 submission submitted before the 100-mark update (stored totalMarks: 90):
    // Includes BBA-007 (was 1 mark, now 2 marks) + BBA-001..005 (2 marks each = 10) -> 11 auto marks under historical 90-mark weights
    // Plus descriptive grades using legacy 5, 5, 5, 5, 10 structure totaling 25 -> 36 / 90 exact historical pass!
    const answers: ExamSubmission['answers'] = {};
    for (const qId of ['BBA-001', 'BBA-002', 'BBA-003', 'BBA-004', 'BBA-005', 'BBA-007']) {
      const q = qMap.get(qId)!;
      answers[qId] = {
        questionId: qId,
        value: q.correctAnswer as string,
        timeSpentSeconds: 10,
        markedForReview: false,
      };
    }
    for (const dqId of ['BBA-D41', 'BBA-D42', 'BBA-D43', 'BBA-D44', 'BBA-D45']) {
      answers[dqId] = {
        questionId: dqId,
        value: `Historical 90-mark response for ${dqId}.`,
        timeSpentSeconds: 60,
        markedForReview: false,
      };
    }

    const historicalSub: ExamSubmission = {
      id: 'sub-historical-90-v2',
      examId: BBA_EXAM_ID,
      studentName: 'Historical Candidate',
      studentEmail: 'hist90@example.com',
      studentId: 'CI-2026-HIST90',
      studentReference: 'CI-2026-HIST90',
      enrollmentNumber: 'BBA-HIST-090',
      accessCodeHash: 'unused-hash',
      accessCodeSalt: 'unused-salt',
      startedAt: '2026-12-07T09:00:00.000Z',
      submittedAt: '2026-12-07T10:10:00.000Z',
      deadlineAt: '2026-12-07T10:15:00.000Z',
      sessionId: 'sess-hist-90',
      sessionStatus: 'submitted',
      connectionStatus: 'disconnected',
      lastHeartbeatAt: '2026-12-07T10:10:00.000Z',
      lastActivityAt: '2026-12-07T10:10:00.000Z',
      originalDeadlineAt: '2026-12-07T10:15:00.000Z',
      effectiveDeadlineAt: '2026-12-07T10:15:00.000Z',
      answers,
      practicalGrades: {
        'BBA-D41': { questionId: 'BBA-D41', marksAwarded: 4, maxMarks: 5, criteriaMarks: { 'BBA-D41-R1': 4 }, gradedAt: '2026-12-07T11:00:00.000Z' },
        'BBA-D42': { questionId: 'BBA-D42', marksAwarded: 4, maxMarks: 5, criteriaMarks: { 'BBA-D42-R1': 4 }, gradedAt: '2026-12-07T11:00:00.000Z' },
        'BBA-D43': { questionId: 'BBA-D43', marksAwarded: 4, maxMarks: 5, criteriaMarks: { 'BBA-D43-R1': 4 }, gradedAt: '2026-12-07T11:00:00.000Z' },
        'BBA-D44': { questionId: 'BBA-D44', marksAwarded: 4, maxMarks: 5, criteriaMarks: { 'BBA-D44-R1': 4 }, gradedAt: '2026-12-07T11:00:00.000Z' },
        'BBA-D45': { questionId: 'BBA-D45', marksAwarded: 9, maxMarks: 10, criteriaMarks: { 'BBA-D45-R1': 9 }, gradedAt: '2026-12-07T11:00:00.000Z' },
      },
      status: 'submitted',
      evaluationStatus: 'published',
      isPendingReview: false,
      totalMarks: 90,
      autoMarksObtained: 11,
      manualMarksObtained: 25,
      marksObtained: 36,
      percentage: 40,
      passed: true,
      resultVersion: 1,
    };

    expect(HISTORICAL_BBA_90_QUESTION_MARKS['BBA-007']).toBe(1);
    expect(HISTORICAL_BBA_90_QUESTION_MARKS['BBA-D45']).toBe(10);

    const report = evaluateSubmissionAgainstExam(historicalSub, v2Exam, qMap);
    expect(report.totalMarks).toBe(90);
    expect(report.summary.objective!.marksAvailable).toBe(60);
    expect(report.summary.descriptive!.marksAvailable).toBe(30);
    expect(report.autoMarksObtained).toBe(11);
    expect(report.manualMarksObtained).toBe(25);
    expect(report.marksObtained).toBe(36);
    expect(report.percentage).toBe(40);
    expect(report.passed).toBe(true);

    // Section 2 historically held 10 marks (now 11) and Section 3 held 8 marks (now 10); must remain historical
    expect(report.sectionBreakdown!['BBA-SEC-02'].marksAvailable).toBe(10);
    expect(report.sectionBreakdown!['BBA-SEC-02'].marksObtained).toBe(1);
    expect(report.sectionBreakdown!['BBA-SEC-03'].marksAvailable).toBe(8);

    const histPdf = pdfRawUnescaped(generateStudentReportPDF(report, v2Exam));
    expect(histPdf).toContain('36 / 90');
    expect(histPdf).toContain('11 / 60');
    expect(histPdf).toContain('25 / 30');
    expect(histPdf).toContain('40% (36 / 90)');

    // Also test grading an ungraded historical 90-mark submission with legacy 10-mark BBA-D45 via store + API
    const daniyalCookies = await signInAs('Daniyal-100M-Key-2026');
    const stores = (globalThis as unknown as {
      __codeImpactExamStores?: { submissionsStore: Map<string, ExamSubmission> };
    }).__codeImpactExamStores;
    expect(stores).toBeDefined();
    stores!.submissionsStore.set('sub-historical-ungraded-90', {
      ...historicalSub,
      id: 'sub-historical-ungraded-90',
      studentReference: 'CI-2026-HIST91',
      studentId: 'CI-2026-HIST91',
      practicalGrades: {
        'BBA-D41': { questionId: 'BBA-D41', marksAwarded: 4, maxMarks: 5, criteriaMarks: { 'BBA-D41-R1': 4 }, gradedAt: '2026-12-07T11:00:00.000Z' },
        'BBA-D42': { questionId: 'BBA-D42', marksAwarded: 4, maxMarks: 5, criteriaMarks: { 'BBA-D42-R1': 4 }, gradedAt: '2026-12-07T11:00:00.000Z' },
        'BBA-D43': { questionId: 'BBA-D43', marksAwarded: 4, maxMarks: 5, criteriaMarks: { 'BBA-D43-R1': 4 }, gradedAt: '2026-12-07T11:00:00.000Z' },
        'BBA-D44': { questionId: 'BBA-D44', marksAwarded: 4, maxMarks: 5, criteriaMarks: { 'BBA-D44-R1': 4 }, gradedAt: '2026-12-07T11:00:00.000Z' },
      },
      evaluationStatus: 'needs_manual_review',
      isPendingReview: true,
      marksObtained: undefined,
      manualMarksObtained: undefined,
      percentage: undefined,
      passed: undefined,
    });

    const gradeHistRes = await gradeSubmissionRoute(
      makeJsonReq(
        'http://localhost/api/submissions/sub-historical-ungraded-90/grade',
        'POST',
        {
          questionId: 'BBA-D45',
          criteriaMarks: { 'BBA-D45-R1': 9 },
          feedback: 'Legacy 10-mark rubric scale respected.',
        },
        daniyalCookies
      ),
      { params: Promise.resolve({ id: 'sub-historical-ungraded-90' }) }
    );
    expect(gradeHistRes.status).toBe(200);
    const gradedHistBody = await gradeHistRes.json();
    expect(gradedHistBody.submission.totalMarks).toBe(90);
    expect(gradedHistBody.submission.marksObtained).toBe(36);
  });

  it('3. Integrates BBA Live Monitor, batch session filtering, waiting/active/heartbeat tracking, instructor authorization, and preserves HTML/CSS monitoring', async () => {
    const daniyalCookies = await signInAs('Daniyal-100M-Key-2026');
    const sachinCookies = await signInAs('Sachin-100M-Key-2026');

    // Create two BBA batch sessions under different instructors
    const dSessRes = await createSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, title: 'Daniyal Morning Batch', durationMinutes: 75 },
        daniyalCookies
      )
    );
    const dCreate = await dSessRes.json();
    const dStartRes = await sessionLifecycleRoute(
      makeJsonReq(
        `http://localhost/api/instructor/sessions/${dCreate.session.id}`,
        'POST',
        { action: 'start' },
        daniyalCookies
      ),
      { params: Promise.resolve({ id: dCreate.session.id }) }
    );
    const dSess = await dStartRes.json();

    const sSessRes = await createSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, title: 'Sachin Afternoon Batch', durationMinutes: 75 },
        sachinCookies
      )
    );
    const sCreate = await sSessRes.json();
    const sStartRes = await sessionLifecycleRoute(
      makeJsonReq(
        `http://localhost/api/instructor/sessions/${sCreate.session.id}`,
        'POST',
        { action: 'start' },
        sachinCookies
      ),
      { params: Promise.resolve({ id: sCreate.session.id }) }
    );
    const sSess = await sStartRes.json();

    // Join candidate in Daniyal's session & candidate in Sachin's session
    const joinARes = await joinSessionRoute(
      makeJsonReq('http://localhost/api/sessions/join', 'POST', {
        invitationToken: dSess.invitationToken,
        accessCode: dSess.accessCode,
        fullName: 'Aarav BatchA',
        enrollmentNumber: 'BBA-A-101',
      })
    );
    expect(joinARes.status).toBe(201);
    const studentA = await joinARes.json();
    const subAId = studentA.submission.id as string;
    const cookieA = extractSetCookieValue(joinARes, STUDENT_ATTEMPT_COOKIE_NAME)!;
    expect(cookieA).toBeTruthy();
    const cookiesA = {
      [STUDENT_ATTEMPT_COOKIE_NAME]: cookieA,
    };

    const joinBRes = await joinSessionRoute(
      makeJsonReq('http://localhost/api/sessions/join', 'POST', {
        invitationToken: sSess.invitationToken,
        accessCode: sSess.accessCode,
        fullName: 'Priya BatchB',
        enrollmentNumber: 'BBA-B-202',
      })
    );
    expect(joinBRes.status).toBe(201);

    // Unauthenticated & student monitor access blocked (401)
    const unauthMonitor = await getMonitorRoute(
      makeJsonReq(`http://localhost/api/exams/${BBA_EXAM_ID}/monitor`, 'GET'),
      { params: Promise.resolve({ id: BBA_EXAM_ID }) }
    );
    expect(unauthMonitor.status).toBe(401);

    const studentMonitor = await getMonitorRoute(
      makeJsonReq(`http://localhost/api/exams/${BBA_EXAM_ID}/monitor`, 'GET', undefined, cookiesA),
      { params: Promise.resolve({ id: BBA_EXAM_ID }) }
    );
    expect(studentMonitor.status).toBe(401);

    // Cross-instructor session filtering blocked (403): Sachin cannot monitor Daniyal's specific batch session
    const crossInstructorMonitor = await getMonitorRoute(
      makeJsonReq(
        `http://localhost/api/exams/${BBA_EXAM_ID}/monitor?sessionId=${encodeURIComponent(dSess.session.id)}`,
        'GET',
        undefined,
        sachinCookies
      ),
      { params: Promise.resolve({ id: BBA_EXAM_ID }) }
    );
    expect(crossInstructorMonitor.status).toBe(403);

    // Before clicking "enter" (rules check-in), Daniyal's filtered monitor sees Waiting + enrollmentNumber
    const waitingRes = await getMonitorRoute(
      makeJsonReq(
        `http://localhost/api/exams/${BBA_EXAM_ID}/monitor?sessionId=${encodeURIComponent(dSess.session.id)}`,
        'GET',
        undefined,
        daniyalCookies
      ),
      { params: Promise.resolve({ id: BBA_EXAM_ID }) }
    );
    expect(waitingRes.status).toBe(200);
    const waitingData = await waitingRes.json();
    expect(waitingData.selectedSession.id).toBe(dSess.session.id);
    expect(waitingData.examSessions.length).toBeGreaterThanOrEqual(2);
    expect(waitingData.sessions).toHaveLength(1);
    expect(waitingData.sessions[0].studentName).toBe('Aarav BatchA');
    expect(waitingData.sessions[0].enrollmentNumber).toBe('BBA-A-101');
    expect(waitingData.sessions[0].sessionStatus).toBe('waiting');
    expect(waitingData.overview.waitingCount).toBe(1);

    // Student enters session, answers 1 MCQ, sends heartbeat -> Monitor shows Active + Connected + Progress 1 + lastActivityAt
    await submissionSessionRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${subAId}/session`,
        'POST',
        { action: 'enter', tabId: 'tab-a1', rulesAcknowledged: true, fullscreenActive: true },
        cookiesA
      ),
      { params: Promise.resolve({ id: subAId }) }
    );
    await saveAnswerRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${subAId}`,
        'PATCH',
        { questionId: 'BBA-001', value: BBA_QUESTIONS[0].correctAnswer, tabId: 'tab-a1' },
        cookiesA
      ),
      { params: Promise.resolve({ id: subAId }) }
    );
    await submissionSessionRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${subAId}/session`,
        'POST',
        { action: 'heartbeat', tabId: 'tab-a1', fullscreenActive: true },
        cookiesA
      ),
      { params: Promise.resolve({ id: subAId }) }
    );

    const activeRes = await getMonitorRoute(
      makeJsonReq(
        `http://localhost/api/exams/${BBA_EXAM_ID}/monitor?sessionId=${encodeURIComponent(dSess.session.id)}`,
        'GET',
        undefined,
        daniyalCookies
      ),
      { params: Promise.resolve({ id: BBA_EXAM_ID }) }
    );
    expect(activeRes.status).toBe(200);
    const activeData = await activeRes.json();
    expect(activeData.sessions[0].sessionStatus).toBe('active');
    expect(activeData.sessions[0].connectionStatus).toBe('connected');
    expect(activeData.sessions[0].answeredCount).toBe(1);
    expect(activeData.sessions[0].lastActivityAt).toBeTruthy();
    expect(activeData.sessions[0].status).toBe('in_progress');
    expect(activeData.overview.activeCount).toBe(1);

    // Student submits -> Monitor reflects Submitted + Needs Manual Review
    await finalizeSubmissionRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${subAId}`,
        'POST',
        { tabId: 'tab-a1' },
        cookiesA
      ),
      { params: Promise.resolve({ id: subAId }) }
    );

    const submittedRes = await getMonitorRoute(
      makeJsonReq(
        `http://localhost/api/exams/${BBA_EXAM_ID}/monitor?sessionId=${encodeURIComponent(dSess.session.id)}`,
        'GET',
        undefined,
        daniyalCookies
      ),
      { params: Promise.resolve({ id: BBA_EXAM_ID }) }
    );
    const submittedData = await submittedRes.json();
    expect(submittedData.sessions[0].sessionStatus).toBe('submitted');
    expect(submittedData.sessions[0].evaluationStatus).toBe('needs_manual_review');
    expect(submittedData.overview.submittedCount).toBe(1);

    // Frontend HTML/CSS examination Live Monitor continues working cleanly
    const htmlStartRes = await startDirectSubmissionRoute(
      makeJsonReq('http://localhost/api/submissions', 'POST', {
        examId: 'exam-html-css-foundations',
        studentName: 'Frontend Learner',
        studentEmail: 'fe@example.com',
        clientAttemptKey: 'fe-monitor-regression-1',
      })
    );
    expect(htmlStartRes.status).toBe(201);
    const htmlMonitorRes = await getMonitorRoute(
      makeJsonReq(
        'http://localhost/api/exams/exam-html-css-foundations/monitor',
        'GET',
        undefined,
        daniyalCookies
      ),
      { params: Promise.resolve({ id: 'exam-html-css-foundations' }) }
    );
    expect(htmlMonitorRes.status).toBe(200);
    const htmlMonitorData = await htmlMonitorRes.json();
    expect(htmlMonitorData.exam.id).toBe('exam-html-css-foundations');
    expect(htmlMonitorData.sessions.length).toBeGreaterThanOrEqual(1);
  });

  it('4. Verifies Live Monitor UI navigation links, polling transparency, and absence of fake real-time claims', () => {
    const read = (relPath: string) =>
      fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');

    const layoutSrc = read('src/app/instructor/(portal)/layout.tsx');
    expect(layoutSrc).toContain('href="/instructor/monitor"');
    expect(layoutSrc).not.toContain('href="/instructor/exams/exam-html-css-foundations/monitor"');

    const hubSrc = read('src/app/instructor/(portal)/monitor/page.tsx');
    expect(hubSrc).toContain('/instructor/exams/${');
    expect(hubSrc).toContain('?sessionId=');

    const sessionsListSrc = read('src/components/instructor/instructor-sessions-client.tsx');
    expect(sessionsListSrc).toContain('/instructor/exams/${session.examId}/monitor?sessionId=');
    expect(sessionsListSrc).toContain('Live Monitor');

    const sessionDetailSrc = read('src/components/instructor/instructor-session-detail-client.tsx');
    expect(sessionDetailSrc).toContain('/instructor/exams/${session.examId}/monitor?sessionId=');
    expect(sessionDetailSrc).toContain('Live Monitor');

    const submissionDetailSrc = read('src/components/instructor/instructor-submission-detail-client.tsx');
    expect(submissionDetailSrc).toContain('?sessionId=');

    const liveMonitorSrc = read('src/components/instructor/live-monitor-client.tsx');
    expect(liveMonitorSrc).toContain('initialSessionId');
    expect(liveMonitorSrc).toContain('enrollmentNumber');
    expect(liveMonitorSrc).toContain('lastActivityAt');
    expect(liveMonitorSrc).toContain('Auto-Refresh: On (10s polling)');
    expect(liveMonitorSrc).not.toMatch(/WebSocket|Socket\.IO/i);
  });
});
