import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ExamRepository } from '../src/lib/data/exam-repository';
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
  assertValidSessionTransition,
  canTransitionSessionStatus,
} from '../src/lib/session/session-engine';
import { GET as getMonitorApi } from '../src/app/api/exams/[id]/monitor/route';
import { PUT as putExamApi } from '../src/app/api/exams/[id]/route';
import {
  GET as getSubmissionApi,
  PATCH as patchSubmissionApi,
  POST as postSubmissionSubmitApi,
} from '../src/app/api/submissions/[id]/route';
import { POST as postSessionApi } from '../src/app/api/submissions/[id]/session/route';
import { GET as getControlApi, POST as postControlApi } from '../src/app/api/submissions/[id]/control/route';
import { POST as postVerifyResultApi } from '../src/app/api/results/verify/route';

const ORIGINAL_ENV = { ...process.env };
const SEEDED_EXAM_ID = 'exam-html-css-foundations';

async function createInstructorHeaders(): Promise<Record<string, string>> {
  const token = await createInstructorSessionToken();
  return {
    'Content-Type': 'application/json',
    Cookie: `${INSTRUCTOR_AUTH_COOKIE_NAME}=${token}`,
  };
}

function createStudentHeaders(submissionId: string, attemptSecret?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Cookie: `${STUDENT_ATTEMPT_COOKIE_NAME}=${createAttemptCookieValue(submissionId, attemptSecret || '')}`,
  };
}

async function createPublishedTestExam(options?: {
  durationMinutes?: number;
  violationPolicy?: 'warn_and_flag' | 'auto_submit_on_second';
  pausePolicy?: 'freeze_timer' | 'keep_running';
  staleThresholdSeconds?: number;
  accessEnabled?: boolean;
}) {
  const baseExam = await ExamRepository.getExamById(SEEDED_EXAM_ID);
  expect(baseExam).toBeDefined();
  const qIds = baseExam!.sections
    ? [
        baseExam!.sections[0].questionIds[0],
        baseExam!.sections[0].questionIds[1],
        baseExam!.sections[baseExam!.sections.length - 1].questionIds[0], // includes practical
      ]
    : ['HTML-D00-S08-001', 'HTML-D01-S09-001', 'PRAC-D04-001'];

  const created = await ExamRepository.createExam({
    title: `Live Control Test Exam ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    description: 'Automated test exam for Live Examination Management',
    instructions: 'Follow Focus Mode rules.',
    status: 'draft',
    durationMinutes: options?.durationMinutes ?? 60,
    passingPercentage: 60,
    questionIds: qIds,
    accessEnabled: options?.accessEnabled ?? true,
    pausePolicy: options?.pausePolicy ?? 'freeze_timer',
    heartbeatIntervalSeconds: 25,
    staleThresholdSeconds: options?.staleThresholdSeconds ?? 65,
    focusMode: {
      enabled: true,
      requireFullscreen: true,
      violationPolicy: options?.violationPolicy ?? 'warn_and_flag',
      allowReentry: true,
      maxWarningsBeforeFlag: 2,
    },
  });

  const published = await ExamRepository.publishExam(created.id);
  return { exam: published, questionIds: qIds };
}

describe('Live Examination Management & Session Control System', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Test-Key-Rotation-Live-2026';
    process.env.AUTH_SECRET = 'test-auth-secret-hmac-live-monitor-012345';
    await resetAllInstructorAuthRateLimits();
  });

  afterEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    await resetAllInstructorAuthRateLimits();
  });

  it('enforces explicit session state transitions cleanly', () => {
    expect(canTransitionSessionStatus('waiting', 'active')).toBe(true);
    expect(canTransitionSessionStatus('active', 'paused')).toBe(true);
    expect(canTransitionSessionStatus('active', 'suspended')).toBe(true);
    expect(canTransitionSessionStatus('suspended', 'active')).toBe(true);
    expect(canTransitionSessionStatus('disconnected', 'active')).toBe(true);

    // Terminal statuses must reject reactivation or overwriting
    expect(canTransitionSessionStatus('submitted', 'active')).toBe(false);
    expect(canTransitionSessionStatus('disqualified', 'active')).toBe(false);
    expect(canTransitionSessionStatus('force_submitted', 'submitted')).toBe(false);
    expect(canTransitionSessionStatus('expired', 'active')).toBe(false);
    expect(() => assertValidSessionTransition('disqualified', 'active', 'resume')).toThrow(
      /Invalid session transition/i
    );
  });

  it('Scenario A: supports normal student entry, rules acknowledgment, heartbeat, save, and submit', async () => {
    const { exam, questionIds } = await createPublishedTestExam();
    const reg = await ExamRepository.startSubmission(exam.id, { studentName: 'Scenario A Student' });
    const subId = reg.id;
    const studentHeaders = createStudentHeaders(subId, reg.attemptSecret);

    expect(reg.sessionStatus).toBe('waiting');
    expect(reg.sessionId).toBeTruthy();

    const enterRes = await postSessionApi(
      new Request(`http://localhost:3000/api/submissions/${subId}/session`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({
          action: 'enter',
          tabId: 'tab-a-1',
          rulesAcknowledged: true,
          fullscreenActive: true,
        }),
      }),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(enterRes.status).toBe(200);
    const enterData = await enterRes.json();
    expect(enterData.session.sessionStatus).toBe('active');
    expect(enterData.session.canEditAnswers).toBe(true);

    const patchRes = await patchSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${subId}`, {
        method: 'PATCH',
        headers: studentHeaders,
        body: JSON.stringify({
          questionId: questionIds[0],
          value: 'a',
          tabId: 'tab-a-1',
        }),
      }),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(patchRes.status).toBe(200);

    const submitRes = await postSubmissionSubmitApi(
      new Request(`http://localhost:3000/api/submissions/${subId}`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({ tabId: 'tab-a-1' }),
      }),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(submitRes.status).toBe(200);
    const submitData = await submitRes.json();
    expect(submitData.submission.sessionStatus).toBe('submitted');
    expect(submitData.submission.status).toBe('evaluated');
    expect(submitData.submission.isPendingReview).toBe(true);
  });

  it('Scenario B & C: deduplicates simultaneous fullscreen/visibility violation events and enforces auto_submit_on_second', async () => {
    // Part 1: warn_and_flag + dedup window
    const { exam: warnExam } = await createPublishedTestExam({ violationPolicy: 'warn_and_flag' });
    const reg1 = await ExamRepository.startSubmission(warnExam.id, { studentName: 'Warn Policy Student' });
    await ExamRepository.enterSession(reg1.id, {
      tabId: 'tab-warn',
      rulesAcknowledged: true,
      fullscreenActive: true,
    });

    const v1 = await ExamRepository.recordFocusEvent(reg1.id, {
      type: 'fullscreen_exited',
      tabId: 'tab-warn',
    });
    expect(v1.countedViolation).toBe(true);
    expect(v1.autoSubmitted).toBe(false);

    // Simultaneous tab_hidden within 2.5s dedup window must NOT double-count
    const vDup = await ExamRepository.recordFocusEvent(reg1.id, {
      type: 'tab_hidden',
      tabId: 'tab-warn',
    });
    expect(vDup.countedViolation).toBe(false);
    expect((await ExamRepository.getSubmission(reg1.id))!.violationCount).toBe(1);

    // Re-enter fullscreen logs clean recovery
    const reentry = await ExamRepository.recordFocusEvent(reg1.id, {
      type: 'fullscreen_entered',
      tabId: 'tab-warn',
    });
    expect(reentry.countedViolation).toBe(false);
    expect((await ExamRepository.getSubmission(reg1.id))!.fullscreenActive).toBe(true);

    // Part 2: auto_submit_on_second triggers on 2nd distinct violation outside dedup window
    const { exam: strictExam } = await createPublishedTestExam({ violationPolicy: 'auto_submit_on_second' });
    const reg2 = await ExamRepository.startSubmission(strictExam.id, { studentName: 'Strict Policy Student' });
    await ExamRepository.enterSession(reg2.id, {
      tabId: 'tab-strict',
      rulesAcknowledged: true,
      fullscreenActive: true,
    });

    const first = await ExamRepository.recordFocusEvent(reg2.id, {
      type: 'tab_hidden',
      tabId: 'tab-strict',
      incidentId: 'inc-1',
    });
    expect(first.countedViolation).toBe(true);
    expect(first.autoSubmitted).toBe(false);

    // Force back-date lastViolationAt outside dedup window to test distinct 2nd incident
    const sub2 = (await ExamRepository.getSubmission(reg2.id))!;
    sub2.lastViolationAt = new Date(Date.now() - 10_000).toISOString();

    const second = await ExamRepository.recordFocusEvent(reg2.id, {
      type: 'tab_hidden',
      tabId: 'tab-strict',
      incidentId: 'inc-2',
    });
    expect(second.countedViolation).toBe(true);
    expect(second.autoSubmitted).toBe(true);
    expect(second.snapshot.sessionStatus).toBe('submitted');
    const refreshedSub2 = (await ExamRepository.getSubmission(reg2.id))!;
    expect(refreshedSub2.autoSubmittedReason).toBe('violation_policy');
    expect(refreshedSub2.flaggedForReview).toBe(true);
  });

  it('Scenario D: detects stale heartbeat disconnection after 65s and restores gracefully upon reconnect', async () => {
    const { exam, questionIds } = await createPublishedTestExam({ staleThresholdSeconds: 65 });
    const reg = await ExamRepository.startSubmission(exam.id, { studentName: 'Disconnect Student' });
    const subId = reg.id;

    await ExamRepository.enterSession(subId, {
      tabId: 'tab-disc',
      rulesAcknowledged: true,
      fullscreenActive: true,
    });
    await ExamRepository.saveAnswer(subId, { questionId: questionIds[0], value: 'b' }, { tabId: 'tab-disc' });

    const hbMs = new Date((await ExamRepository.getSubmission(subId))!.lastHeartbeatAt!).getTime();
    const monitorAfterDrop = await ExamRepository.getExamMonitorData(exam.id, hbMs + 75_000);
    expect(monitorAfterDrop.overview.disconnectedCount).toBe(1);
    expect(monitorAfterDrop.sessions[0].sessionStatus).toBe('disconnected');

    // Student reconnects and heartbeat restores active status while preserving saved answers
    const restored = await ExamRepository.recordHeartbeat(subId, { tabId: 'tab-disc' });
    expect(restored.sessionStatus).toBe('active');
    expect(restored.connectionStatus).toBe('connected');
    expect((await ExamRepository.getSubmission(subId))!.answers[questionIds[0]].value).toBe('b');
  });

  it('Scenario E: handles individual and global time extensions accurately without cross-contamination', async () => {
    const { exam } = await createPublishedTestExam({ durationMinutes: 60 });
    const s1 = await ExamRepository.startSubmission(exam.id, { studentName: 'Extended Student' });
    const s2 = await ExamRepository.startSubmission(exam.id, { studentName: 'Normal Student' });

    const origS1 = new Date(s1.effectiveDeadlineAt!).getTime();
    const origS2 = new Date(s2.effectiveDeadlineAt!).getTime();

    const extendedS1 = await ExamRepository.extendSessionTime(s1.id, 15, 'Assistive accommodation');
    expect(new Date(extendedS1.effectiveDeadlineAt!).getTime() - origS1).toBe(15 * 60_000);
    expect(new Date((await ExamRepository.getSubmission(s2.id))!.effectiveDeadlineAt!).getTime()).toBe(origS2);
    expect(extendedS1.interventions?.at(-1)?.type).toBe('extend_time');

    const globalRes = await ExamRepository.extendExamGlobalTime(exam.id, 5, 'Clarification announcement');
    expect(globalRes.affectedCount).toBe(2);
    expect(new Date((await ExamRepository.getSubmission(s1.id))!.effectiveDeadlineAt!).getTime() - origS1).toBe(
      20 * 60_000
    );
    expect(new Date((await ExamRepository.getSubmission(s2.id))!.effectiveDeadlineAt!).getTime() - origS2).toBe(
      5 * 60_000
    );
  });

  it('Scenario F: enforces global pause/resume with freeze_timer shift and locks structural exam edits once attempts exist', async () => {
    const { exam, questionIds } = await createPublishedTestExam({ pausePolicy: 'freeze_timer' });
    const reg = await ExamRepository.startSubmission(exam.id, { studentName: 'Paused Candidate' });
    await ExamRepository.enterSession(reg.id, {
      tabId: 'tab-pause',
      rulesAcknowledged: true,
    });

    const headers = await createInstructorHeaders();

    // Structural edit attempt while live & running MUST fail with 409
    const blockedEditRes = await putExamApi(
      new Request(`http://localhost:3000/api/exams/${exam.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          action: 'update_settings',
          settings: { questionIds: [questionIds[0]] },
        }),
      }),
      { params: Promise.resolve({ id: exam.id }) }
    );
    expect(blockedEditRes.status).toBe(409);

    // Pause globally
    const pauseRes = await ExamRepository.pauseExam(exam.id, 'Brief classroom announcement');
    expect(pauseRes.exam.isPaused).toBe(true);
    expect(pauseRes.affectedCount).toBe(1);
    await expect(
      ExamRepository.saveAnswer(reg.id, { questionId: questionIds[0], value: 'a' }, { tabId: 'tab-pause' })
    ).rejects.toThrow(/paused/i);

    // Structural edit allowed ONLY when paused + explicit confirmation + reason
    const allowedEditRes = await putExamApi(
      new Request(`http://localhost:3000/api/exams/${exam.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          action: 'update_settings',
          settings: {
            questionIds: [questionIds[0], questionIds[1]],
            confirmStructuralChange: true,
            structuralChangeReason: 'Typo correction while paused',
          },
        }),
      }),
      { params: Promise.resolve({ id: exam.id }) }
    );
    expect(allowedEditRes.status).toBe(200);

    // Resume shifts deadline by paused duration (simulate 30s pause)
    const pausedSub = (await ExamRepository.getSubmission(reg.id))!;
    const pausedExam = (await ExamRepository.getExamById(exam.id))!;
    pausedExam.pausedAt = new Date(Date.now() - 30_000).toISOString();
    pausedSub.pausedAt = pausedExam.pausedAt;
    const beforeResumeDeadline = new Date(pausedSub.effectiveDeadlineAt!).getTime();

    await ExamRepository.resumeExam(exam.id, 'Announcement concluded');
    const afterResumeSub = (await ExamRepository.getSubmission(reg.id))!;
    expect(afterResumeSub.sessionStatus).toBe('active');
    expect(new Date(afterResumeSub.effectiveDeadlineAt!).getTime()).toBeGreaterThanOrEqual(
      beforeResumeDeadline + 29_000
    );
  });

  it('Scenario G, H & I: handles individual suspend/resume, force-submit, disqualify, and publication gates', async () => {
    const { exam, questionIds } = await createPublishedTestExam();
    const headers = await createInstructorHeaders();

    // Student 1: Suspend -> save blocked -> Resume -> save succeeds -> Force-submit
    const s1 = await ExamRepository.startSubmission(exam.id, { studentName: 'Suspend & Force' });
    await ExamRepository.enterSession(s1.id, { tabId: 'tab-1', rulesAcknowledged: true });
    await ExamRepository.saveAnswer(s1.id, { questionId: questionIds[0], value: 'a' }, { tabId: 'tab-1' });

    const suspendRes = await postControlApi(
      new Request(`http://localhost:3000/api/submissions/${s1.id}/control`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'suspend', reason: 'Verify workbench setup' }),
      }),
      { params: Promise.resolve({ id: s1.id }) }
    );
    expect(suspendRes.status).toBe(200);
    expect((await suspendRes.json()).snapshot.sessionStatus).toBe('suspended');

    const blockedSave = await patchSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${s1.id}`, {
        method: 'PATCH',
        headers: createStudentHeaders(s1.id, s1.attemptSecret),
        body: JSON.stringify({ questionId: questionIds[1], value: 'b', tabId: 'tab-1' }),
      }),
      { params: Promise.resolve({ id: s1.id }) }
    );
    expect(blockedSave.status).toBe(409);

    await ExamRepository.resumeSession(s1.id, 'Verified setup');
    const resumedSave = await patchSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${s1.id}`, {
        method: 'PATCH',
        headers: createStudentHeaders(s1.id, s1.attemptSecret),
        body: JSON.stringify({ questionId: questionIds[1], value: 'b', tabId: 'tab-1' }),
      }),
      { params: Promise.resolve({ id: s1.id }) }
    );
    expect(resumedSave.status).toBe(200);

    // Force-submit without confirm: true must fail 400
    const badForceRes = await postControlApi(
      new Request(`http://localhost:3000/api/submissions/${s1.id}/control`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'force_submit', reason: 'Missing confirm' }),
      }),
      { params: Promise.resolve({ id: s1.id }) }
    );
    expect(badForceRes.status).toBe(400);

    const forceRes = await postControlApi(
      new Request(`http://localhost:3000/api/submissions/${s1.id}/control`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'force_submit', confirm: true, reason: 'Time up at desk' }),
      }),
      { params: Promise.resolve({ id: s1.id }) }
    );
    expect(forceRes.status).toBe(200);
    const forceData = await forceRes.json();
    expect(forceData.submission.sessionStatus).toBe('force_submitted');
    expect(forceData.submission.isPendingReview).toBe(true);

    // Racing student submit call after force-submit returns idempotently without crash
    const raceSubmit = await ExamRepository.finalizeSubmissionIdempotent(s1.id, { tabId: 'tab-1' });
    expect(raceSubmit.alreadySubmitted).toBe(true);

    // Student 2: Disqualify -> blocks edits, resume, publish, and result verification while keeping audit trail
    const s2 = await ExamRepository.startSubmission(exam.id, { studentName: 'Disqualified Candidate' });
    await ExamRepository.enterSession(s2.id, { tabId: 'tab-2', rulesAcknowledged: true });
    await ExamRepository.saveAnswer(s2.id, { questionId: questionIds[0], value: 'c' }, { tabId: 'tab-2' });

    const disqRes = await postControlApi(
      new Request(`http://localhost:3000/api/submissions/${s2.id}/control`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'disqualify',
          confirm: true,
          reason: 'Confirmed unauthorized external device usage',
        }),
      }),
      { params: Promise.resolve({ id: s2.id }) }
    );
    expect(disqRes.status).toBe(200);
    expect((await disqRes.json()).submission.sessionStatus).toBe('disqualified');

    await expect(ExamRepository.resumeSession(s2.id, 'Attempt illegal resume')).rejects.toThrow(/Cannot resume|disqualified/i);
    await expect(ExamRepository.publishResult(s2.id)).rejects.toThrow(/disqualified/i);

    const verifyRes = await postVerifyResultApi(
      new Request('http://localhost:3000/api/results/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentReference: s2.studentReference,
          accessCode: s2.accessCode,
        }),
      })
    );
    expect(verifyRes.status).toBe(200);
    const verifyData = await verifyRes.json();
    expect(verifyData.status).toBe('disqualified');
    expect(verifyData.result).toBeUndefined();
    const auditAfterDisq = (await ExamRepository.getSubmission(s2.id))!;
    expect(auditAfterDisq.answers[questionIds[0]].value).toBe('c');
    expect((await ExamRepository.listSessionEvents({ submissionId: s2.id })).length).toBeGreaterThanOrEqual(3);
  });

  it('Scenario J: simulates 10 concurrent students performing mixed live workflows cleanly without lost answers', async () => {
    const { exam, questionIds } = await createPublishedTestExam({ durationMinutes: 45 });

    const studentRegistrations = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        ExamRepository.startSubmission(exam.id, {
          studentName: `Concurrent Candidate ${idx + 1}`,
          studentEmail: `candidate${idx + 1}@codeimpact.test`,
        })
      )
    );

    expect(studentRegistrations).toHaveLength(10);

    await Promise.all(
      studentRegistrations.map(async (reg, idx) => {
        const subId = reg.id;
        const tabId = `tab-concurrent-${idx + 1}`;

        await ExamRepository.enterSession(subId, {
          tabId,
          rulesAcknowledged: true,
          fullscreenActive: true,
        });
        await ExamRepository.recordHeartbeat(subId, { tabId });

        // Rapid concurrent autosaves across objective and practical items
        await ExamRepository.saveAnswer(subId, { questionId: questionIds[0], value: 'a' }, { tabId });
        await ExamRepository.saveAnswer(subId, { questionId: questionIds[1], value: 'b' }, { tabId });
        await ExamRepository.saveAnswer(
          subId,
          {
            questionId: questionIds[2],
            value: { html: `<section>Student ${idx + 1}</section>`, css: 'section { padding: 12px; }' },
          },
          { tabId }
        );

        // Divergent workflows among the 10 concurrent students
        if (idx === 0 || idx === 1) {
          await ExamRepository.recordFocusEvent(subId, { type: 'tab_hidden', tabId });
        }
        if (idx === 2) {
          await ExamRepository.extendSessionTime(subId, 10, 'Extended for individual student');
        }
        if (idx === 3) {
          await ExamRepository.suspendSession(subId, 'Temporary proctor check');
          await ExamRepository.resumeSession(subId, 'Check completed');
        }
        if (idx === 4) {
          await ExamRepository.forceSubmitSession(subId, 'Instructor collected attempt #5');
        } else if (idx === 5) {
          await ExamRepository.disqualifySubmission(subId, 'Confirmed misconduct #6');
        } else if (idx >= 6) {
          await ExamRepository.finalizeSubmissionIdempotent(subId, { tabId });
        }
      })
    );

    const monitor = await ExamRepository.getExamMonitorData(exam.id);
    expect(monitor.overview.totalRegistered).toBe(10);
    expect(monitor.overview.activeCount).toBe(4); // students 0, 1, 2, 3 remain active
    expect(monitor.overview.submittedCount).toBe(5); // force-submitted (idx 4) + 4 normal submits (idx 6..9)
    expect(monitor.overview.disqualifiedCount).toBe(1); // idx 5
    expect(monitor.overview.withViolationsCount).toBe(2); // idx 0 & 1

    // Zero lost answers across all 10 concurrent sessions
    for (const reg of studentRegistrations) {
      const saved = (await ExamRepository.getSubmission(reg.id))!;
      expect(Object.keys(saved.answers)).toHaveLength(3);
      expect((saved.answers[questionIds[2]].value as { html: string }).html).toContain('Student ');
    }
  });

  it('Scenario K & API Security: enforces single-tab switching cleanly and protects private instructor monitor/notes endpoints', async () => {
    const { exam, questionIds } = await createPublishedTestExam();
    const reg = await ExamRepository.startSubmission(exam.id, { studentName: 'Tab Switch Security' });
    const subId = reg.id;
    const studentHeaders = createStudentHeaders(subId, reg.attemptSecret);

    await ExamRepository.enterSession(subId, { tabId: 'tab-primary', rulesAcknowledged: true });

    // Second tab save is rejected cleanly with superseded info rather than disqualifying student
    const staleSaveRes = await patchSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${subId}`, {
        method: 'PATCH',
        headers: studentHeaders,
        body: JSON.stringify({
          questionId: questionIds[0],
          value: 'a',
          tabId: 'tab-secondary',
        }),
      }),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(staleSaveRes.status).toBe(409);

    // Student explicitly chooses "Continue Here" in secondary tab
    const claimRes = await postSessionApi(
      new Request(`http://localhost:3000/api/submissions/${subId}/session`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({ action: 'claim_tab', tabId: 'tab-secondary' }),
      }),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(claimRes.status).toBe(200);
    expect((await ExamRepository.getSubmission(subId))!.sessionStatus).toBe('active');

    // Add private instructor note and confirm student/public GET never exposes notes, interventions, or hashes
    await ExamRepository.addSessionNote(subId, 'Confidential instructor observation for panel');

    const unauthGetRes = await getSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${subId}`),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(unauthGetRes.status).toBe(401);

    const publicGetRes = await getSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${subId}?tabId=tab-secondary`, {
        headers: { Cookie: studentHeaders.Cookie },
      }),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(publicGetRes.status).toBe(200);
    const publicJson = await publicGetRes.json();
    expect(publicJson.submission.instructorNotes).toBeUndefined();
    expect(publicJson.submission.interventions).toBeUndefined();
    expect(publicJson.submission.accessCodeHash).toBeUndefined();
    expect(publicJson.submission.attemptSecretHash).toBeUndefined();

    // Unauthenticated callers rejected on monitor and control endpoints
    const unauthMonitor = await getMonitorApi(
      new Request(`http://localhost:3000/api/exams/${exam.id}/monitor`),
      { params: Promise.resolve({ id: exam.id }) }
    );
    expect(unauthMonitor.status).toBe(401);

    const unauthControl = await getControlApi(
      new Request(`http://localhost:3000/api/submissions/${subId}/control`),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(unauthControl.status).toBe(401);

    // Authenticated instructor receives full private audit & monitor payload
    const headers = await createInstructorHeaders();
    const authControl = await getControlApi(
      new Request(`http://localhost:3000/api/submissions/${subId}/control`, { headers }),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(authControl.status).toBe(200);
    const authJson = await authControl.json();
    expect(authJson.instructorNotes).toHaveLength(1);
    expect(authJson.instructorNotes[0].text).toContain('Confidential instructor observation');
  });
});
