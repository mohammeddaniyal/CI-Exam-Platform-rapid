import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ExamRepository } from '../src/lib/data/exam-repository';
import {
  createInstructorSessionToken,
  INSTRUCTOR_AUTH_COOKIE_NAME,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import { GET as getExamApi } from '../src/app/api/exams/[id]/route';
import { GET as getExamSettingsApi } from '../src/app/api/exams/[id]/settings/route';
import { GET as getSubmissionsListApi } from '../src/app/api/submissions/route';
import { GET as getSubmissionApi } from '../src/app/api/submissions/[id]/route';
import { POST as postSessionApi } from '../src/app/api/submissions/[id]/session/route';
import {
  STUDENT_ATTEMPT_COOKIE_NAME,
  createAttemptCookieValue,
} from '../src/lib/security/student-attempt-auth';
import { startVisibilityAwarePoller } from '../src/lib/session/visibility-polling';

const ORIGINAL_ENV = { ...process.env };
const SEEDED_EXAM_ID = 'exam-html-css-foundations';

async function createInstructorHeaders(): Promise<Record<string, string>> {
  const token = await createInstructorSessionToken();
  return {
    'Content-Type': 'application/json',
    Cookie: `${INSTRUCTOR_AUTH_COOKIE_NAME}=${token}`,
  };
}

describe('Sprint 1 Performance & Optimization Verification', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Test-Sprint1-Perf-Key-2026';
    process.env.AUTH_SECRET = 'test-sprint1-auth-secret-hmac-0123456789';
    await resetAllInstructorAuthRateLimits();
  });

  afterEach(async () => {
    vi.useRealTimers();
    process.env = { ...ORIGINAL_ENV };
    await resetAllInstructorAuthRateLimits();
  });

  it('Task 3: serves lightweight summary on GET /api/exams/[id]?summary=1 without full question payload or answer keys', async () => {
    const summaryRes = await getExamApi(
      new Request(`http://localhost:3000/api/exams/${SEEDED_EXAM_ID}?summary=1`),
      { params: Promise.resolve({ id: SEEDED_EXAM_ID }) }
    );
    expect(summaryRes.status).toBe(200);
    const summaryText = await summaryRes.text();
    const summaryData = JSON.parse(summaryText);

    const fullRes = await getExamApi(
      new Request(`http://localhost:3000/api/exams/${SEEDED_EXAM_ID}`),
      { params: Promise.resolve({ id: SEEDED_EXAM_ID }) }
    );
    expect(fullRes.status).toBe(200);
    const fullText = await fullRes.text();
    const fullData = JSON.parse(fullText);

    // Summary excludes full questions array while preserving landing page metadata
    expect(summaryData.session.examId).toBe(SEEDED_EXAM_ID);
    expect(summaryData.session.questionCount).toBe(35);
    expect(summaryData.session.sections).toHaveLength(7);
    expect(summaryData.session.questions).toBeUndefined();
    expect(summaryText).not.toContain('correctAnswer');
    expect(summaryText).not.toContain('explanation');
    expect(summaryText).not.toContain('isCorrect');

    // Significant payload reduction (>80% smaller than full sanitized question payload)
    expect(summaryText.length).toBeLessThan(3500);
    expect(fullText.length).toBeGreaterThan(20_000);
    expect(fullData.session.questions).toHaveLength(35);
  });

  it('Task 2: preserves tab-scoped session snapshot and keeps duplicate enter calls idempotent', async () => {
    const start = await ExamRepository.startSubmission(SEEDED_EXAM_ID, {
      studentName: 'Sprint One Candidate',
      clientAttemptKey: `sprint1-dedup-${Date.now()}`,
    });
    const attemptCookie = `${STUDENT_ATTEMPT_COOKIE_NAME}=${createAttemptCookieValue(
      start.id,
      start.attemptSecret!
    )}`;

    // First entry from tab-1 transitions waiting -> active and logs exam_started once
    const enterRes1 = await postSessionApi(
      new Request(`http://localhost:3000/api/submissions/${start.id}/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
        body: JSON.stringify({
          action: 'enter',
          tabId: 'tab-1',
          rulesAcknowledged: true,
          fullscreenActive: true,
        }),
      }),
      { params: Promise.resolve({ id: start.id }) }
    );
    expect(enterRes1.status).toBe(200);
    const enterData1 = await enterRes1.json();
    expect(enterData1.session.sameActiveTab).toBe(true);
    expect(enterData1.session.sessionStatus).toBe('active');

    const eventsBefore = await ExamRepository.listSessionEvents({ submissionId: start.id });
    const startedBefore = eventsBefore.filter((e) => e.type === 'exam_started').length;
    expect(startedBefore).toBe(1);

    // GET /api/submissions/[id]?tabId=tab-1 tells /take it is already entered on this exact tab
    const subSameTabRes = await getSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${start.id}?tabId=tab-1`, {
        headers: { Cookie: attemptCookie },
      }),
      { params: Promise.resolve({ id: start.id }) }
    );
    expect(subSameTabRes.status).toBe(200);
    const subSameTabData = await subSameTabRes.json();
    expect(subSameTabData.session.sameActiveTab).toBe(true);
    expect(subSameTabData.session.supersededByNewTab).toBe(false);
    expect(subSameTabData.session.fullscreenActive).toBe(true);

    // Immediate repeated enter on the same tab stays idempotent without emitting duplicate events
    const enterRes2 = await postSessionApi(
      new Request(`http://localhost:3000/api/submissions/${start.id}/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
        body: JSON.stringify({
          action: 'enter',
          tabId: 'tab-1',
          rulesAcknowledged: true,
          fullscreenActive: true,
        }),
      }),
      { params: Promise.resolve({ id: start.id }) }
    );
    expect(enterRes2.status).toBe(200);

    const eventsAfter = await ExamRepository.listSessionEvents({ submissionId: start.id });
    expect(eventsAfter).toHaveLength(eventsBefore.length);

    // Opening in a different tab is still flagged as superseded
    const subOtherTabRes = await getSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${start.id}?tabId=tab-2`, {
        headers: { Cookie: attemptCookie },
      }),
      { params: Promise.resolve({ id: start.id }) }
    );
    const subOtherTabData = await subOtherTabRes.json();
    expect(subOtherTabData.session.sameActiveTab).toBe(false);
    expect(subOtherTabData.session.supersededByNewTab).toBe(true);
  });

  it('Task 4: strips heavy nested fields from GET /api/submissions while retaining table summary fields', async () => {
    const start = await ExamRepository.startSubmission(SEEDED_EXAM_ID, {
      studentName: 'Payload Trim Student',
      studentEmail: 'trim@codeimpact.test',
    });
    await ExamRepository.saveAnswer(start.id, {
      questionId: 'HTML-D01-S02-001',
      value: 'B',
    });
    await ExamRepository.addSessionNote(start.id, 'Confidential note that must not appear in list endpoint.');

    const unauthRes = await getSubmissionsListApi(new Request('http://localhost:3000/api/submissions'));
    expect(unauthRes.status).toBe(401);

    const headers = await createInstructorHeaders();
    const listRes = await getSubmissionsListApi(
      new Request('http://localhost:3000/api/submissions', { headers })
    );
    expect(listRes.status).toBe(200);
    const listData = await listRes.json();

    const row = listData.submissions.find((s: { id: string }) => s.id === start.id);
    expect(row).toBeDefined();
    expect(row.studentName).toBe('Payload Trim Student');
    expect(row.studentReference).toBe(start.studentReference);
    expect(row.totalMarks).toBeGreaterThan(0);

    // Heavy / sensitive fields must not be shipped in the list payload
    expect(row.answers).toBeUndefined();
    expect(row.practicalGrades).toBeUndefined();
    expect(row.interventions).toBeUndefined();
    expect(row.instructorNotes).toBeUndefined();
    expect(row.accessCodeHash).toBeUndefined();
    expect(row.accessCodeSalt).toBeUndefined();
    expect(row.activeTabToken).toBeUndefined();
  });

  it('Task 5: serves lightweight settings payload via GET /api/exams/[id]/settings without sessions or recentEvents', async () => {
    const start = await ExamRepository.startSubmission(SEEDED_EXAM_ID, {
      studentName: 'Settings Summary Student',
    });
    // Simulate elapsed deadline to prove settings summary does NOT run expireSessionIfElapsed sweep
    const stored = (await ExamRepository.getSubmission(start.id))!;
    stored.sessionStatus = 'active';
    stored.effectiveDeadlineAt = new Date(Date.now() - 60_000).toISOString();

    const unauthRes = await getExamSettingsApi(
      new Request(`http://localhost:3000/api/exams/${SEEDED_EXAM_ID}/settings`),
      { params: Promise.resolve({ id: SEEDED_EXAM_ID }) }
    );
    expect(unauthRes.status).toBe(401);

    const headers = await createInstructorHeaders();
    const settingsRes = await getExamSettingsApi(
      new Request(`http://localhost:3000/api/exams/${SEEDED_EXAM_ID}/settings`, { headers }),
      { params: Promise.resolve({ id: SEEDED_EXAM_ID }) }
    );
    expect(settingsRes.status).toBe(200);
    const data = await settingsRes.json();

    expect(data.exam.id).toBe(SEEDED_EXAM_ID);
    expect(data.config).toBeDefined();
    expect(data.availability).toBeDefined();
    expect(data.overview.totalRegistered).toBeGreaterThanOrEqual(1);
    expect(data.overview.activeCount).toBeGreaterThanOrEqual(1);
    expect(data.sessions).toBeUndefined();
    expect(data.recentEvents).toBeUndefined();

    // Verify no accidental write/expiration sweep occurred
    expect((await ExamRepository.getSubmission(start.id))!.sessionStatus).toBe('active');
  });

  it('Task 6: pauses polling when hidden, prevents overlapping polls, refreshes immediately on visible, and cleans up', async () => {
    vi.useFakeTimers();

    let hidden = false;
    let visibilityListener: (() => void) | undefined;
    let resolveInFlight: (() => void) | undefined;
    const pollCalls: number[] = [];

    const stopPolling = startVisibilityAwarePoller({
      intervalMs: 10_000,
      isHidden: () => hidden,
      subscribeVisibility: (cb) => {
        visibilityListener = cb;
        return () => {
          visibilityListener = undefined;
        };
      },
      onPoll: () => {
        pollCalls.push(Date.now());
        if (pollCalls.length === 2) {
          return new Promise<void>((resolve) => {
            resolveInFlight = resolve;
          });
        }
      },
    });

    // Tick 1 (10s, visible): fires poll 1
    await vi.advanceTimersByTimeAsync(10_000);
    expect(pollCalls).toHaveLength(1);

    // Tick 2 (20s, visible): fires poll 2 which stays in-flight
    await vi.advanceTimersByTimeAsync(10_000);
    expect(pollCalls).toHaveLength(2);
    expect(resolveInFlight).toBeDefined();

    // Tick 3 (30s, visible): poll 2 still in-flight -> MUST NOT stack poll 3
    await vi.advanceTimersByTimeAsync(10_000);
    expect(pollCalls).toHaveLength(2);

    // Resolve poll 2 cleanly
    const completePoll = resolveInFlight as (() => void) | undefined;
    if (completePoll) completePoll();
    await Promise.resolve();
    await Promise.resolve();

    // Tab becomes hidden -> ticks 40s, 50s, 60s MUST NOT fire polls
    hidden = true;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(pollCalls).toHaveLength(2);

    // Tab returns visible -> triggers immediate catch-up refresh
    hidden = false;
    const notifyVisible = visibilityListener as (() => void) | undefined;
    if (notifyVisible) notifyVisible();
    await Promise.resolve();
    expect(pollCalls).toHaveLength(3);

    // Cleanup removes timer and listener cleanly
    stopPolling();
    expect(visibilityListener).toBeUndefined();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(pollCalls).toHaveLength(3);
  });
});
