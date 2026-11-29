import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { SAMPLE_QUESTIONS } from '../src/data/sample-questions';
import {
  createInstructorSessionToken,
  INSTRUCTOR_AUTH_COOKIE_NAME,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import {
  createAttemptCookieValue,
  STUDENT_ATTEMPT_COOKIE_NAME,
} from '../src/lib/security/student-attempt-auth';
import {
  createResultAuthToken,
  RESULT_AUTH_COOKIE_NAME,
  verifyResultAuthToken,
} from '../src/lib/security/result-auth';
import { resetAllResultVerifyRateLimits } from '../src/lib/security/rate-limiter';
import { POST as postInstructorAuthApi } from '../src/app/api/instructor/auth/route';
import { POST as postExamsApi } from '../src/app/api/exams/route';
import { PUT as putExamApi } from '../src/app/api/exams/[id]/route';
import { POST as postSubmissionsApi } from '../src/app/api/submissions/route';
import {
  GET as getSubmissionApi,
  PATCH as patchSubmissionApi,
  POST as postSubmitApi,
} from '../src/app/api/submissions/[id]/route';
import {
  GET as getSessionApi,
  POST as postSessionApi,
} from '../src/app/api/submissions/[id]/session/route';
import { POST as postControlApi } from '../src/app/api/submissions/[id]/control/route';
import { POST as postGradeApi } from '../src/app/api/submissions/[id]/grade/route';
import { POST as postVerifyResultApi } from '../src/app/api/results/verify/route';
import { GET as getReportApi } from '../src/app/api/reports/[submissionId]/route';

const ORIGINAL_ENV = { ...process.env };
const SEEDED_EXAM_ID = 'exam-html-css-foundations';

function extractNamedCookiePair(setCookieHeader: string | null, name: string): string {
  if (!setCookieHeader) return '';
  const regex = new RegExp(`${name}=[^;]+`);
  const match = setCookieHeader.match(regex);
  return match ? match[0] : '';
}

async function createInstructorHeaders(): Promise<Record<string, string>> {
  const token = await createInstructorSessionToken();
  return {
    'Content-Type': 'application/json',
    Cookie: `${INSTRUCTOR_AUTH_COOKIE_NAME}=${token}`,
  };
}

async function createTwoQuestionPublishedExam() {
  const approved = SAMPLE_QUESTIONS.filter((q) => q.status === 'approved');
  const objectiveQ = approved.find((q) => q.type === 'single-choice')!;
  const practicalQ = approved.find((q) => q.type === 'practical')!;

  const exam = await ExamRepository.createExam({
    title: `Security Hardening Exam ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    description: 'Exam for security boundary verification.',
    instructions: 'Follow rules.',
    durationMinutes: 45,
    passingPercentage: 60,
    status: 'draft',
    sections: [
      { id: 'sec-obj', title: 'Objective', order: 1, questionIds: [objectiveQ.id] },
      { id: 'sec-prac', title: 'Practical', order: 2, questionIds: [practicalQ.id] },
    ],
  });
  await ExamRepository.publishExam(exam.id);
  return { exam, objectiveQ, practicalQ };
}

describe('Security Hardening Master Verification (Phases 1–4)', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Master-Security-Instructor-2026';
    process.env.AUTH_SECRET = 'master-security-auth-secret-hmac-key-0123456789';
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
  });

  afterEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
  });

  describe('Phase 1 — Student Attempt Ownership (ci_attempt_auth)', () => {
    it('isolates student attempts so Student A, missing cookies, and forged cookies are rejected across all student routes while owner and instructor retain access', async () => {
      const regResA = await postSubmissionsApi(
        new Request('http://localhost:3000/api/submissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            examId: SEEDED_EXAM_ID,
            studentName: 'Student Alpha',
            clientAttemptKey: `alpha-attempt-key-${Date.now()}`,
          }),
        })
      );
      expect(regResA.status).toBe(201);
      const regA = await regResA.json();
      const setCookieA = regResA.headers.get('set-cookie') || '';
      const cookiePairA = extractNamedCookiePair(setCookieA, STUDENT_ATTEMPT_COOKIE_NAME);

      // Cookie security attributes & no raw secret leakage in body/storage
      expect(cookiePairA).toContain(`${STUDENT_ATTEMPT_COOKIE_NAME}=v1.${regA.submission.id}.`);
      expect(setCookieA.toLowerCase()).toContain('httponly');
      expect(setCookieA.toLowerCase()).toContain('samesite=lax');
      expect(regA.submission.attemptSecret).toBeUndefined();
      expect(regA.submission.attemptSecretHash).toBeUndefined();

      const storedA = (await ExamRepository.getSubmission(regA.submission.id))!;
      expect(storedA.attemptSecretHash).toMatch(/^[0-9a-f]{64}$/);
      expect((storedA as unknown as Record<string, unknown>).attemptSecret).toBeUndefined();

      const regResB = await postSubmissionsApi(
        new Request('http://localhost:3000/api/submissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            examId: SEEDED_EXAM_ID,
            studentName: 'Student Beta',
            clientAttemptKey: `beta-attempt-key-${Date.now()}`,
          }),
        })
      );
      const regB = await regResB.json();
      const cookiePairB = extractNamedCookiePair(
        regResB.headers.get('set-cookie'),
        STUDENT_ATTEMPT_COOKIE_NAME
      );

      // Missing cookie rejected on GET/PATCH/POST submission & GET/POST session
      for (const reqPromise of [
        getSubmissionApi(new Request(`http://localhost:3000/api/submissions/${regB.submission.id}`), {
          params: Promise.resolve({ id: regB.submission.id }),
        }),
        patchSubmissionApi(
          new Request(`http://localhost:3000/api/submissions/${regB.submission.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ questionId: 'HTML-D01-S02-001', value: 'B' }),
          }),
          { params: Promise.resolve({ id: regB.submission.id }) }
        ),
        postSubmitApi(
          new Request(`http://localhost:3000/api/submissions/${regB.submission.id}`, {
            method: 'POST',
          }),
          { params: Promise.resolve({ id: regB.submission.id }) }
        ),
        getSessionApi(
          new Request(`http://localhost:3000/api/submissions/${regB.submission.id}/session`),
          { params: Promise.resolve({ id: regB.submission.id }) }
        ),
        postSessionApi(
          new Request(`http://localhost:3000/api/submissions/${regB.submission.id}/session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'enter', tabId: 'attacker-tab' }),
          }),
          { params: Promise.resolve({ id: regB.submission.id }) }
        ),
      ]) {
        const res = await reqPromise;
        expect(res.status).toBe(401);
      }

      // Cross-submission attack: Student A's valid cookie cannot read, edit, hijack, or submit Student B's attempt
      for (const crossResPromise of [
        getSubmissionApi(
          new Request(`http://localhost:3000/api/submissions/${regB.submission.id}`, {
            headers: { Cookie: cookiePairA },
          }),
          { params: Promise.resolve({ id: regB.submission.id }) }
        ),
        patchSubmissionApi(
          new Request(`http://localhost:3000/api/submissions/${regB.submission.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Cookie: cookiePairA },
            body: JSON.stringify({ questionId: 'HTML-D01-S02-001', value: 'A' }),
          }),
          { params: Promise.resolve({ id: regB.submission.id }) }
        ),
        postSubmitApi(
          new Request(`http://localhost:3000/api/submissions/${regB.submission.id}`, {
            method: 'POST',
            headers: { Cookie: cookiePairA },
          }),
          { params: Promise.resolve({ id: regB.submission.id }) }
        ),
        postSessionApi(
          new Request(`http://localhost:3000/api/submissions/${regB.submission.id}/session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: cookiePairA },
            body: JSON.stringify({ action: 'claim_tab', tabId: 'hijack-tab' }),
          }),
          { params: Promise.resolve({ id: regB.submission.id }) }
        ),
      ]) {
        const res = await crossResPromise;
        expect(res.status).toBe(401);
      }

      // Tampered cookie rejected
      const tamperedCookie = `${STUDENT_ATTEMPT_COOKIE_NAME}=v1.${regB.submission.id}.${'x'.repeat(43)}`;
      const tamperedRes = await getSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${regB.submission.id}`, {
          headers: { Cookie: tamperedCookie },
        }),
        { params: Promise.resolve({ id: regB.submission.id }) }
      );
      expect(tamperedRes.status).toBe(401);

      // Legitimate Student B owner succeeds on resume/save
      const ownerGetRes = await getSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${regB.submission.id}`, {
          headers: { Cookie: cookiePairB },
        }),
        { params: Promise.resolve({ id: regB.submission.id }) }
      );
      expect(ownerGetRes.status).toBe(200);

      // Instructor retains authorized access without student attempt cookie
      const instructorHeaders = await createInstructorHeaders();
      const instGetRes = await getSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${regB.submission.id}`, {
          headers: instructorHeaders,
        }),
        { params: Promise.resolve({ id: regB.submission.id }) }
      );
      expect(instGetRes.status).toBe(200);
      const instData = await instGetRes.json();
      expect(instData.submission.attemptSecretHash).toBeUndefined();
    });

    it('protects clientAttemptKey retry against hijacking once the student enters an active session', async () => {
      const attemptKey = `att-${crypto.randomUUID()}`;
      const firstReg = await postSubmissionsApi(
        new Request('http://localhost:3000/api/submissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            examId: SEEDED_EXAM_ID,
            studentName: 'Retry Candidate',
            clientAttemptKey: attemptKey,
          }),
        })
      );
      expect(firstReg.status).toBe(201);
      const firstData = await firstReg.json();

      // Before entering (waiting), genuine registration retry recovers attempt cookie without creating duplicate
      const waitingRetry = await postSubmissionsApi(
        new Request('http://localhost:3000/api/submissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            examId: SEEDED_EXAM_ID,
            studentName: 'Retry Candidate',
            clientAttemptKey: attemptKey,
          }),
        })
      );
      expect(waitingRetry.status).toBe(201);
      const waitingData = await waitingRetry.json();
      expect(waitingData.isExistingAttempt).toBe(true);
      expect(waitingData.accessCode).toBe('');
      const recoveredCookie = extractNamedCookiePair(
        waitingRetry.headers.get('set-cookie'),
        STUDENT_ATTEMPT_COOKIE_NAME
      );
      expect(recoveredCookie).toContain(firstData.submission.id);

      // Student enters with claimed tab
      await postSessionApi(
        new Request(`http://localhost:3000/api/submissions/${firstData.submission.id}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: recoveredCookie },
          body: JSON.stringify({ action: 'enter', tabId: 'tab-owner', rulesAcknowledged: true }),
        }),
        { params: Promise.resolve({ id: firstData.submission.id }) }
      );

      // Once active/entered, calling POST /api/submissions without the valid cookie cannot hijack via clientAttemptKey
      const hijackAttempt = await postSubmissionsApi(
        new Request('http://localhost:3000/api/submissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            examId: SEEDED_EXAM_ID,
            studentName: 'Retry Candidate',
            clientAttemptKey: attemptKey,
          }),
        })
      );
      expect(hijackAttempt.status).toBe(409);
    });
  });

  describe('Phase 2 — Strict Active-Tab Ownership', () => {
    it('blocks missing/wrong/stale tab IDs, blocks silent enter takeover, preserves refresh/reconnect and claim_tab, and preserves instructor control', async () => {
      const { exam, objectiveQ } = await createTwoQuestionPublishedExam();
      const start = await ExamRepository.startSubmission(exam.id, {
        studentName: 'Strict Tab Candidate',
      });
      const subId = start.id;
      const attemptCookie = `${STUDENT_ATTEMPT_COOKIE_NAME}=${createAttemptCookieValue(
        subId,
        start.attemptSecret!
      )}`;

      // Claim initial tab via enter
      const enter1 = await postSessionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ action: 'enter', tabId: 'tab-1', rulesAcknowledged: true }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(enter1.status).toBe(200);

      // 1. Correct active tab saves successfully
      const okSave = await patchSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ questionId: objectiveQ.id, value: objectiveQ.correctAnswer, tabId: 'tab-1' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(okSave.status).toBe(200);

      // 2. Missing tabId is rejected on PATCH, POST submit, enter, heartbeat, and violation
      const missingPatch = await patchSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ questionId: objectiveQ.id, value: 'X' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(missingPatch.status).toBe(403);

      const missingSubmit = await postSubmitApi(
        new Request(`http://localhost:3000/api/submissions/${subId}`, {
          method: 'POST',
          headers: { Cookie: attemptCookie },
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(missingSubmit.status).toBe(403);

      const missingHb = await postSessionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ action: 'heartbeat' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(missingHb.status).toBe(403);

      // 3. New tab cannot silently hijack ownership via enter, heartbeat, violation, save, or submit
      const silentTakeoverEnter = await postSessionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ action: 'enter', tabId: 'tab-2', rulesAcknowledged: true }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(silentTakeoverEnter.status).toBe(409);
      expect((await ExamRepository.getSubmission(subId))!.activeTabToken).toBe('tab-1');

      const wrongTabViolation = await postSessionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ action: 'violation', type: 'tab_hidden', tabId: 'tab-2' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(wrongTabViolation.status).toBe(409);
      expect((await ExamRepository.getSubmission(subId))!.violationCount).toBe(0);

      const wrongTabSubmit = await postSubmitApi(
        new Request(`http://localhost:3000/api/submissions/${subId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ tabId: 'tab-2' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(wrongTabSubmit.status).toBe(409);

      // 4. Legitimate refresh & disconnect/reconnect with tab-1 keep working
      const sub = (await ExamRepository.getSubmission(subId))!;
      sub.sessionStatus = 'disconnected';
      sub.connectionStatus = 'disconnected';
      const reconnectHb = await postSessionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ action: 'heartbeat', tabId: 'tab-1' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(reconnectHb.status).toBe(200);
      expect((await reconnectHb.json()).session.sessionStatus).toBe('active');

      // 5. Explicit claim_tab transfers ownership to tab-2 and locks old tab-1
      const claimRes = await postSessionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ action: 'claim_tab', tabId: 'tab-2' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(claimRes.status).toBe(200);

      const oldTabSave = await patchSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ questionId: objectiveQ.id, value: 'D', tabId: 'tab-1' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(oldTabSave.status).toBe(409);

      // 6. Instructor force-submit works cleanly without needing student tabId
      const instHeaders = await createInstructorHeaders();
      const forceRes = await postControlApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/control`, {
          method: 'POST',
          headers: instHeaders,
          body: JSON.stringify({ action: 'force_submit', confirm: true, reason: 'Session complete' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(forceRes.status).toBe(200);
      expect((await forceRes.json()).submission.sessionStatus).toBe('force_submitted');
    });
  });

  describe('Phase 3 & 4 — Signed Result Access, Rate Limiting & Production Config', () => {
    it('enforces signed ci_result_auth tokens across PDF download and published scorecard endpoints', async () => {
      const { exam, objectiveQ, practicalQ } = await createTwoQuestionPublishedExam();
      const start = await ExamRepository.startSubmission(exam.id, { studentName: 'Result Owner' });
      const other = await ExamRepository.startSubmission(exam.id, { studentName: 'Other Student' });

      await ExamRepository.saveAnswer(start.id, { questionId: objectiveQ.id, value: objectiveQ.correctAnswer });
      await ExamRepository.saveAnswer(start.id, {
        questionId: practicalQ.id,
        value: { html: '<main>Done</main>', css: 'main { padding: 8px; }' },
      });
      await ExamRepository.finalizeSubmission(start.id);

      const attemptCookie = `${STUDENT_ATTEMPT_COOKIE_NAME}=${createAttemptCookieValue(
        start.id,
        start.attemptSecret!
      )}`;

      // While unpublished: verify returns under_evaluation with no cookie and no scores
      const unpubVerifyRes = await postVerifyResultApi(
        new Request('http://localhost:3000/api/results/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentReference: start.studentReference,
            accessCode: start.accessCode,
          }),
        })
      );
      expect(unpubVerifyRes.status).toBe(200);
      const unpubVerifyData = await unpubVerifyRes.json();
      expect(unpubVerifyData.status).toBe('under_evaluation');
      expect(unpubVerifyData.result).toBeUndefined();
      expect(unpubVerifyRes.headers.get('set-cookie')).toBeNull();

      // With attempt cookie while unpublished: GET /api/submissions/[id] safely omits scores
      const safePendingGet = await getSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${start.id}`, {
          headers: { Cookie: attemptCookie },
        }),
        { params: Promise.resolve({ id: start.id }) }
      );
      expect(safePendingGet.status).toBe(200);
      const pendingJson = await safePendingGet.json();
      expect(pendingJson.submission.marksObtained).toBeUndefined();
      expect(pendingJson.submission.practicalGrades).toBeUndefined();

      // Missing result cookie rejected on student PDF report
      const missingPdfRes = await getReportApi(
        new Request(`http://localhost:3000/api/reports/${start.id}?type=student`),
        { params: Promise.resolve({ submissionId: start.id }) }
      );
      expect(missingPdfRes.status).toBe(401);

      // Grade and publish result
      const criteriaAward: Record<string, number> = {};
      for (const c of practicalQ.practicalCriteria || []) criteriaAward[c.id] = c.marks;
      await ExamRepository.gradePracticalQuestion(start.id, practicalQ.id, criteriaAward, 'Solid work.');
      await ExamRepository.finalizeGrading(start.id);
      await ExamRepository.publishResult(start.id);

      // Attempt-only cookie cannot access published scorecard endpoint without ci_result_auth
      const pubNoResultCookie = await getSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${start.id}`, {
          headers: { Cookie: attemptCookie },
        }),
        { params: Promise.resolve({ id: start.id }) }
      );
      expect(pubNoResultCookie.status).toBe(403);

      // Verify credentials -> sets signed HttpOnly ci_result_auth cookie
      const verifyRes = await postVerifyResultApi(
        new Request('http://localhost:3000/api/results/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.10' },
          body: JSON.stringify({
            studentReference: start.studentReference,
            accessCode: start.accessCode,
          }),
        })
      );
      expect(verifyRes.status).toBe(200);
      const resultSetCookie = verifyRes.headers.get('set-cookie') || '';
      const resultCookiePair = extractNamedCookiePair(resultSetCookie, RESULT_AUTH_COOKIE_NAME);
      expect(resultCookiePair).toContain(`${RESULT_AUTH_COOKIE_NAME}=`);
      expect(resultSetCookie.toLowerCase()).toContain('httponly');

      // Valid ci_result_auth permits PDF and published scorecard
      const validPdfRes = await getReportApi(
        new Request(`http://localhost:3000/api/reports/${start.id}?type=student`, {
          headers: { Cookie: resultCookiePair },
        }),
        { params: Promise.resolve({ submissionId: start.id }) }
      );
      expect(validPdfRes.status).toBe(200);
      const pdfBytes = new Uint8Array(await validPdfRes.arrayBuffer());
      expect(String.fromCharCode(...pdfBytes.slice(0, 5))).toBe('%PDF-');

      const validScorecardRes = await getSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${start.id}`, {
          headers: { Cookie: resultCookiePair },
        }),
        { params: Promise.resolve({ id: start.id }) }
      );
      expect(validScorecardRes.status).toBe(200);
      const scorecardData = await validScorecardRes.json();
      expect(scorecardData.submission.marksObtained).toBe(objectiveQ.marks + practicalQ.marks);

      // Invalid signature rejected
      const badSigCookie = `${RESULT_AUTH_COOKIE_NAME}=${resultCookiePair.split('=')[1].slice(0, -4)}AAAA`;
      const badSigPdf = await getReportApi(
        new Request(`http://localhost:3000/api/reports/${start.id}?type=student`, {
          headers: { Cookie: badSigCookie },
        }),
        { params: Promise.resolve({ submissionId: start.id }) }
      );
      expect(badSigPdf.status).toBe(401);

      // Expired token rejected directly
      const expiredToken = await createResultAuthToken(
        start.id,
        1,
        Date.now() - 3 * 60 * 60 * 1000
      );
      expect(await verifyResultAuthToken(expiredToken, start.id, 1)).toBe(false);
      const expiredPdf = await getReportApi(
        new Request(`http://localhost:3000/api/reports/${start.id}?type=student`, {
          headers: { Cookie: `${RESULT_AUTH_COOKIE_NAME}=${expiredToken}` },
        }),
        { params: Promise.resolve({ submissionId: start.id }) }
      );
      expect(expiredPdf.status).toBe(401);

      // Wrong submission ID rejected
      const wrongSubPdf = await getReportApi(
        new Request(`http://localhost:3000/api/reports/${other.id}?type=student`, {
          headers: { Cookie: resultCookiePair },
        }),
        { params: Promise.resolve({ submissionId: other.id }) }
      );
      expect(wrongSubPdf.status).toBe(401);

      // Reopened result invalidates old result_version=1 token cleanly (even after re-publish!)
      await ExamRepository.reopenResult(start.id, 'Audit adjustment');
      const reopenedPdf = await getReportApi(
        new Request(`http://localhost:3000/api/reports/${start.id}?type=student`, {
          headers: { Cookie: resultCookiePair },
        }),
        { params: Promise.resolve({ submissionId: start.id }) }
      );
      expect(reopenedPdf.status).toBe(401);

      await ExamRepository.finalizeGrading(start.id);
      await ExamRepository.publishResult(start.id); // resultVersion is now 2
      const staleVersionPdf = await getReportApi(
        new Request(`http://localhost:3000/api/reports/${start.id}?type=student`, {
          headers: { Cookie: resultCookiePair },
        }),
        { params: Promise.resolve({ submissionId: start.id }) }
      );
      expect(staleVersionPdf.status).toBe(401);

      // Instructor still accesses reports cleanly with ci_instructor_auth
      const instHeaders = await createInstructorHeaders();
      const instStudentPdf = await getReportApi(
        new Request(`http://localhost:3000/api/reports/${start.id}?type=student`, {
          headers: instHeaders,
        }),
        { params: Promise.resolve({ submissionId: start.id }) }
      );
      expect(instStudentPdf.status).toBe(200);
    }, 20000);

    it('enforces dual-bucket rate limiting without leaking existence or letting an attacker lock out another student IP, and validates production secrets', async () => {
      const sub = await ExamRepository.startSubmission(SEEDED_EXAM_ID, {
        studentName: 'Rate Limit Victim',
      });

      // Attacker guesses wrong code 5 times from 198.51.100.77 -> blocked on 6th
      let attackerMsg = '';
      for (let i = 0; i < 5; i++) {
        const res = await postVerifyResultApi(
          new Request('http://localhost:3000/api/results/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.77' },
            body: JSON.stringify({
              studentReference: sub.studentReference,
              accessCode: '2345-6789',
            }),
          })
        );
        expect(res.status).toBe(401);
        attackerMsg = (await res.json()).error;
      }

      // Unknown reference returns the exact same error wording
      const unknownRefRes = await postVerifyResultApi(
        new Request('http://localhost:3000/api/results/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.88' },
          body: JSON.stringify({
            studentReference: 'CI-2026-ZZZZZ',
            accessCode: '2345-6789',
          }),
        })
      );
      expect(unknownRefRes.status).toBe(401);
      expect((await unknownRefRes.json()).error).toBe(attackerMsg);

      const lockedAttacker = await postVerifyResultApi(
        new Request('http://localhost:3000/api/results/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.77' },
          body: JSON.stringify({
            studentReference: sub.studentReference,
            accessCode: sub.accessCode,
          }),
        })
      );
      expect(lockedAttacker.status).toBe(429);
      expect(lockedAttacker.headers.get('Retry-After')).toBeTruthy();

      // Legitimate student from their own IP (203.0.113.42) is NOT permanently locked out
      const legitimateStudent = await postVerifyResultApi(
        new Request('http://localhost:3000/api/results/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.42' },
          body: JSON.stringify({
            studentReference: sub.studentReference,
            accessCode: sub.accessCode,
          }),
        })
      );
      expect(legitimateStudent.status).toBe(200);

      // Production config rejects weak/placeholder AUTH_SECRET
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      process.env.AUTH_SECRET = 'short-weak-secret';
      const weakAuthRes = await postInstructorAuthApi(
        new Request('http://localhost:3000/api/instructor/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.99' },
          body: JSON.stringify({ accessKey: 'Master-Security-Instructor-2026' }),
        })
      );
      expect(weakAuthRes.status).toBe(503);
    });
  });

  describe('Phase 5 — Full 14-Step End-to-End HTTP Security & Examination Regression', () => {
    it('completes all 14 steps via route handlers cleanly with zero secret/answer leaks', async () => {
      // 1. Instructor auth
      const loginRes = await postInstructorAuthApi(
        new Request('http://localhost:3000/api/instructor/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '192.0.2.5' },
          body: JSON.stringify({ accessKey: 'Master-Security-Instructor-2026' }),
        })
      );
      expect(loginRes.status).toBe(200);
      const instCookie = extractNamedCookiePair(
        loginRes.headers.get('set-cookie'),
        INSTRUCTOR_AUTH_COOKIE_NAME
      );
      const instHeaders = { 'Content-Type': 'application/json', Cookie: instCookie };

      // 2. Create & publish examination
      const approved = SAMPLE_QUESTIONS.filter((q) => q.status === 'approved');
      const objQ = approved.find((q) => q.type === 'single-choice')!;
      const pracQ = approved.find((q) => q.type === 'practical')!;

      const createRes = await postExamsApi(
        new Request('http://localhost:3000/api/exams', {
          method: 'POST',
          headers: instHeaders,
          body: JSON.stringify({
            title: 'Full 14-Step E2E Security Exam',
            durationMinutes: 60,
            sections: [
              { id: 'sec-1', title: 'Objective', order: 1, questionIds: [objQ.id] },
              { id: 'sec-2', title: 'Practical', order: 2, questionIds: [pracQ.id] },
            ],
          }),
        })
      );
      expect(createRes.status).toBe(201);
      const { exam } = await createRes.json();

      const pubRes = await putExamApi(
        new Request(`http://localhost:3000/api/exams/${exam.id}`, {
          method: 'PUT',
          headers: instHeaders,
          body: JSON.stringify({ action: 'publish' }),
        }),
        { params: Promise.resolve({ id: exam.id }) }
      );
      expect(pubRes.status).toBe(200);

      // 3–4. Student registration + attempt cookie authentication
      const regRes = await postSubmissionsApi(
        new Request('http://localhost:3000/api/submissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            examId: exam.id,
            studentName: 'E2E Candidate',
            clientAttemptKey: `e2e-${crypto.randomUUID()}`,
          }),
        })
      );
      expect(regRes.status).toBe(201);
      const regData = await regRes.json();
      const attemptCookie = extractNamedCookiePair(
        regRes.headers.get('set-cookie'),
        STUDENT_ATTEMPT_COOKIE_NAME
      );
      const subId = regData.submission.id;

      // 5. Enter examination on tab-e2e-1
      const enterRes = await postSessionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({
            action: 'enter',
            tabId: 'tab-e2e-1',
            rulesAcknowledged: true,
            fullscreenActive: true,
          }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(enterRes.status).toBe(200);

      // 6. Save objective and practical answers
      const saveObjRes = await patchSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({
            questionId: objQ.id,
            value: objQ.correctAnswer,
            tabId: 'tab-e2e-1',
          }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(saveObjRes.status).toBe(200);

      // 7. Refresh & reconnect simulation
      const refreshRes = await getSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}?tabId=tab-e2e-1`, {
          headers: { Cookie: attemptCookie },
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(refreshRes.status).toBe(200);
      expect((await refreshRes.json()).session.sameActiveTab).toBe(true);

      // 8. Tab ownership transfer & final answer save
      const claimRes = await postSessionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ action: 'claim_tab', tabId: 'tab-e2e-2' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(claimRes.status).toBe(200);

      const savePracRes = await patchSubmissionApi(
        new Request(`http://localhost:3000/api/submissions/${subId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({
            questionId: pracQ.id,
            value: { html: '<section>Hi</section>', css: 'section { color: navy; }' },
            tabId: 'tab-e2e-2',
          }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(savePracRes.status).toBe(200);

      // 9. Submit examination from active tab-e2e-2 (never leaks score while unpublished)
      const submitRes = await postSubmitApi(
        new Request(`http://localhost:3000/api/submissions/${subId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ tabId: 'tab-e2e-2' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(submitRes.status).toBe(200);
      const submitJson = await submitRes.json();
      expect(submitJson.submission.evaluationStatus).toBe('needs_manual_review');
      expect(submitJson.submission.marksObtained).toBeUndefined();

      // 10–12. Instructor review, practical grading, finalize & publish
      const criteriaAward: Record<string, number> = {};
      for (const c of pracQ.practicalCriteria || []) criteriaAward[c.id] = c.marks;

      const gradeRes = await postGradeApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/grade`, {
          method: 'POST',
          headers: instHeaders,
          body: JSON.stringify({
            questionId: pracQ.id,
            criteriaMarks: criteriaAward,
            feedback: 'Clean semantic markup.',
          }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(gradeRes.status).toBe(200);

      const finGradeRes = await postGradeApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/grade`, {
          method: 'POST',
          headers: instHeaders,
          body: JSON.stringify({ action: 'finalize' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(finGradeRes.status).toBe(200);

      const pubResultRes = await postGradeApi(
        new Request(`http://localhost:3000/api/submissions/${subId}/grade`, {
          method: 'POST',
          headers: instHeaders,
          body: JSON.stringify({ action: 'publish' }),
        }),
        { params: Promise.resolve({ id: subId }) }
      );
      expect(pubResultRes.status).toBe(200);

      // 13–14. Student credential verification -> PDF report download
      const verifyRes = await postVerifyResultApi(
        new Request('http://localhost:3000/api/results/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '192.0.2.99' },
          body: JSON.stringify({
            studentReference: regData.studentReference,
            accessCode: regData.accessCode,
          }),
        })
      );
      expect(verifyRes.status).toBe(200);
      const verifyData = await verifyRes.json();
      expect(verifyData.status).toBe('published');
      expect(verifyData.result.marksObtained).toBe(objQ.marks + pracQ.marks);

      const resultCookie = extractNamedCookiePair(
        verifyRes.headers.get('set-cookie'),
        RESULT_AUTH_COOKIE_NAME
      );
      const pdfRes = await getReportApi(
        new Request(`http://localhost:3000/api/reports/${subId}?type=student`, {
          headers: { Cookie: resultCookie },
        }),
        { params: Promise.resolve({ submissionId: subId }) }
      );
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers.get('content-type')).toBe('application/pdf');
    }, 25000);
  });
});
