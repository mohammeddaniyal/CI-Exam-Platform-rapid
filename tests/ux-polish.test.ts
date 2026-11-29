import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { SAMPLE_QUESTIONS } from '../src/data/sample-questions';
import {
  createAttemptCookieValue,
  STUDENT_ATTEMPT_COOKIE_NAME,
} from '../src/lib/security/student-attempt-auth';
import {
  attachExamNavigationGuards,
  detectExamNavigationShortcut,
  detectNavigationMouseButton,
  exitBrowserFullscreenSafely,
  NAVIGATION_WARNING_MESSAGE,
} from '../src/lib/session/exam-navigation-guard';
import { POST as postSessionApi } from '../src/app/api/submissions/[id]/session/route';

const ORIGINAL_ENV = { ...process.env };

async function createStrictExam() {
  const approved = SAMPLE_QUESTIONS.filter((q) => q.status === 'approved');
  const q1 = approved.find((q) => q.type === 'single-choice')!;
  const exam = await ExamRepository.createExam({
    title: `UX Polish Test Exam ${Date.now()}`,
    description: 'Focus & navigation audit test exam.',
    instructions: 'Follow rules.',
    durationMinutes: 45,
    passingPercentage: 60,
    status: 'draft',
    questionIds: [q1.id],
    focusMode: {
      enabled: true,
      requireFullscreen: true,
      violationPolicy: 'auto_submit_on_second',
      allowReentry: true,
      maxWarningsBeforeFlag: 2,
    },
  });
  return ExamRepository.publishExam(exam.id);
}

describe('Final UX Polish & Examination Experience Verification', () => {
  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    process.env.AUTH_SECRET = 'test-ux-polish-auth-secret-hmac-key-0123456789';
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  describe('Navigation Shortcut, Mouse Gesture & Fullscreen Guards', () => {
    it('detects Alt+Left/Right and Cmd+[/] navigation shortcuts without interfering with text editing', () => {
      const textAreaTarget = { tagName: 'TEXTAREA' } as unknown as EventTarget;
      const inputTarget = { tagName: 'INPUT' } as unknown as EventTarget;
      const bodyTarget = { tagName: 'DIV' } as unknown as EventTarget;

      // Browser history shortcuts detected
      expect(detectExamNavigationShortcut({ key: 'ArrowLeft', altKey: true, target: bodyTarget })).toEqual({
        matched: true,
        direction: 'back',
        shortcutLabel: 'Alt+ArrowLeft',
      });
      expect(detectExamNavigationShortcut({ key: 'ArrowRight', altKey: true, target: textAreaTarget })).toEqual({
        matched: true,
        direction: 'forward',
        shortcutLabel: 'Alt+ArrowRight',
      });
      expect(detectExamNavigationShortcut({ key: '[', metaKey: true, target: bodyTarget })).toEqual({
        matched: true,
        direction: 'back',
        shortcutLabel: 'Meta+[',
      });
      expect(detectExamNavigationShortcut({ key: ']', metaKey: true, target: inputTarget })).toEqual({
        matched: true,
        direction: 'forward',
        shortcutLabel: 'Meta+]',
      });

      // Normal typing and editor cursor shortcuts are NOT intercepted
      expect(detectExamNavigationShortcut({ key: 'ArrowLeft', target: textAreaTarget }).matched).toBe(false);
      expect(
        detectExamNavigationShortcut({ key: 'ArrowLeft', metaKey: true, target: textAreaTarget }).matched
      ).toBe(false);
      expect(
        detectExamNavigationShortcut({ key: 'ArrowRight', metaKey: true, target: inputTarget }).matched
      ).toBe(false);
      expect(detectExamNavigationShortcut({ key: 'Backspace', target: inputTarget }).matched).toBe(false);
      expect(detectExamNavigationShortcut({ key: 'ArrowLeft', metaKey: true, target: bodyTarget })).toEqual({
        matched: true,
        direction: 'back',
        shortcutLabel: 'Meta+ArrowLeft',
      });

      // Mouse Back (3) and Forward (4) detection; normal left/right clicks untouched
      expect(detectNavigationMouseButton(3)).toEqual({
        matched: true,
        direction: 'back',
        shortcutLabel: 'MouseBackButton',
      });
      expect(detectNavigationMouseButton(4)).toEqual({
        matched: true,
        direction: 'forward',
        shortcutLabel: 'MouseForwardButton',
      });
      expect(detectNavigationMouseButton(0).matched).toBe(false);
      expect(detectNavigationMouseButton(2).matched).toBe(false);

      expect(NAVIGATION_WARNING_MESSAGE).toBe(
        'Your examination is currently in progress. Please submit your examination before leaving this page.'
      );
    });

    it('safely exits fullscreen when called in SSR or when fullscreenElement is absent', async () => {
      await expect(exitBrowserFullscreenSafely()).resolves.toBe(false);
    });

    it('calls document.exitFullscreen only when fullscreenElement is active and tolerates rejections', async () => {
      const origDoc = (globalThis as { document?: unknown }).document;
      try {
        let exited = 0;
        (globalThis as { document?: unknown }).document = {
          fullscreenElement: {},
          exitFullscreen: async () => {
            exited += 1;
          },
        };
        await expect(exitBrowserFullscreenSafely()).resolves.toBe(true);
        expect(exited).toBe(1);

        // Handles browser rejection gracefully without throwing after submit
        (globalThis as { document?: unknown }).document = {
          fullscreenElement: {},
          exitFullscreen: async () => {
            throw new Error('Document not active');
          },
        };
        await expect(exitBrowserFullscreenSafely()).resolves.toBe(false);
      } finally {
        (globalThis as { document?: unknown }).document = origDoc;
      }
    });

    it('attaches popstate, shortcut, mouse, and beforeunload guards while active and tears down cleanly when terminal', () => {
      const listeners = new Map<string, Set<(ev: any) => void>>();
      const pushedStates: Array<{ data: unknown; url?: string | URL | null }> = [];
      let historyState: unknown = null;
      let active = true;
      let nowMs = 10_000;
      const attempts: Array<{ trigger: string; incidentId: string }> = [];

      const mockWindow = {
        history: {
          get state() {
            return historyState;
          },
          pushState(data: unknown, _unused: string, url?: string | URL | null) {
            historyState = data;
            pushedStates.push({ data, url });
          },
        },
        location: {
          pathname: '/exam/exam-html-css-foundations/take',
          search: '?sub=sub-nav-1',
          hash: '',
        },
        addEventListener(type: string, fn: (ev: any) => void) {
          if (!listeners.has(type)) listeners.set(type, new Set());
          listeners.get(type)!.add(fn);
        },
        removeEventListener(type: string, fn: (ev: any) => void) {
          listeners.get(type)?.delete(fn);
        },
      };

      const teardown = attachExamNavigationGuards({
        target: mockWindow,
        submissionId: 'sub-nav-1',
        isActive: () => active,
        onNavigationAttempt: (trigger, incidentId) => attempts.push({ trigger, incidentId }),
        nowFn: () => nowMs,
      });

      // Single sentinel pushed initially
      expect(pushedStates).toHaveLength(1);
      expect(pushedStates[0].url).toBe('/exam/exam-html-css-foundations/take?sub=sub-nav-1');

      // Popstate restores route and respects cooldown on immediate repeat
      for (const fn of listeners.get('popstate') || []) fn({});
      expect(pushedStates).toHaveLength(2);
      expect(attempts).toHaveLength(1);
      expect(attempts[0].trigger).toBe('browser_history');

      nowMs += 1000; // within 4s cooldown: restores history cleanly without duplicate alert spam
      for (const fn of listeners.get('popstate') || []) fn({});
      expect(attempts).toHaveLength(1);

      // Past cooldown: Alt+ArrowLeft calls preventDefault and warns
      nowMs += 5000;
      let prevented = false;
      let stopped = false;
      for (const fn of listeners.get('keydown') || []) {
        fn({
          key: 'ArrowLeft',
          altKey: true,
          target: { tagName: 'DIV' },
          preventDefault: () => {
            prevented = true;
          },
          stopPropagation: () => {
            stopped = true;
          },
        });
      }
      expect(prevented).toBe(true);
      expect(stopped).toBe(true);
      expect(attempts).toHaveLength(2);
      expect(attempts[1].trigger).toBe('Alt+ArrowLeft');

      // Ordinary text cursor movement in textarea is NOT blocked
      let editorPrevented = false;
      for (const fn of listeners.get('keydown') || []) {
        fn({
          key: 'ArrowLeft',
          metaKey: true,
          target: { tagName: 'TEXTAREA' },
          preventDefault: () => {
            editorPrevented = true;
          },
        });
      }
      expect(editorPrevented).toBe(false);

      // beforeunload prompts while active
      const unloadEvent = {
        defaultPrevented: false,
        returnValue: undefined as unknown,
        preventDefault() {
          this.defaultPrevented = true;
        },
      };
      for (const fn of listeners.get('beforeunload') || []) fn(unloadEvent);
      expect(unloadEvent.defaultPrevented).toBe(true);
      expect(unloadEvent.returnValue).toBe('');

      // Teardown (e.g. after submit / force-submit / expiry) removes all guards
      active = false;
      teardown();
      expect(listeners.get('popstate')?.size ?? 0).toBe(0);
      expect(listeners.get('keydown')?.size ?? 0).toBe(0);
      expect(listeners.get('mousedown')?.size ?? 0).toBe(0);
      expect(listeners.get('beforeunload')?.size ?? 0).toBe(0);
    });
  });

  describe('Session Navigation Attempt Telemetry (Distinguished from Violations)', () => {
    it('records navigation_attempt via existing session event infrastructure without incrementing violationCount or auto-submitting', async () => {
      const exam = await createStrictExam();
      const start = await ExamRepository.startSubmission(exam.id, {
        studentName: 'Nav Guard Student',
      });
      const attemptCookie = `${STUDENT_ATTEMPT_COOKIE_NAME}=${createAttemptCookieValue(
        start.id,
        start.attemptSecret!
      )}`;

      await ExamRepository.enterSession(start.id, {
        tabId: 'tab-nav-1',
        rulesAcknowledged: true,
        fullscreenActive: true,
      });

      // Send 3 repeated navigation_attempt events under auto_submit_on_second policy
      for (const trigger of ['browser_history', 'Alt+ArrowLeft', 'MouseBackButton']) {
        const res = await postSessionApi(
          new Request(`http://localhost:3000/api/submissions/${start.id}/session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
            body: JSON.stringify({
              action: 'navigation_attempt',
              tabId: 'tab-nav-1',
              trigger,
              incidentId: `nav-${trigger}`,
            }),
          }),
          { params: Promise.resolve({ id: start.id }) }
        );
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(data.countedViolation).toBe(false);
        expect(data.autoSubmitted).toBe(false);
        expect(data.session.sessionStatus).toBe('active');
        expect(data.session.violationCount).toBe(0);
        expect(data.session.flaggedForReview).toBe(false);
      }

      const events = await ExamRepository.listSessionEvents({ submissionId: start.id });
      const navEvents = events.filter((e) => e.type === 'navigation_attempt');
      expect(navEvents).toHaveLength(3);
      expect(navEvents.every((e) => e.countedAsViolation === false)).toBe(true);

      // Still rejects missing/wrong tab or unauthenticated callers
      const unauthNav = await postSessionApi(
        new Request(`http://localhost:3000/api/submissions/${start.id}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'navigation_attempt', tabId: 'tab-nav-1' }),
        }),
        { params: Promise.resolve({ id: start.id }) }
      );
      expect(unauthNav.status).toBe(401);

      const wrongTabNav = await postSessionApi(
        new Request(`http://localhost:3000/api/submissions/${start.id}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: attemptCookie },
          body: JSON.stringify({ action: 'navigation_attempt', tabId: 'tab-other' }),
        }),
        { params: Promise.resolve({ id: start.id }) }
      );
      expect(wrongTabNav.status).toBe(409);
    });
  });

  describe('Refined Public Homepage Positioning & Brand Integrity', () => {
    it('uses clear educational copy while preserving Code Impact branding, card destinations, and accuracy', () => {
      const homeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/page.tsx'), 'utf-8');

      // New approachable messaging present
      expect(homeSrc).toContain('Curriculum-Based Assessment');
      expect(homeSrc).toContain('Understand. Apply. Demonstrate.');
      expect(homeSrc).toContain('Check Your Result');
      expect(homeSrc).toContain('Curriculum-Based Questions');
      expect(homeSrc).toContain('Multiple Question Formats');
      expect(homeSrc).toContain('Structured Evaluation');

      // Preserved navigation targets
      expect(homeSrc).toContain('href="/exam/exam-html-css-foundations"');
      expect(homeSrc).toContain('href="/check-result"');
      expect(homeSrc).toContain('href="/instructor/submissions"');

      // Old implementation jargon & banned phrases removed
      expect(homeSrc).not.toContain('Curriculum Assessment Engine');
      expect(homeSrc).not.toContain('Precision Frontend Examination Platform');
      expect(homeSrc).not.toContain('Deterministic Evaluation');
      expect(homeSrc).not.toContain('Code Impact Academy');
    });
  });
});
