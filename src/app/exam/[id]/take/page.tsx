'use client';

import React, { useState, useEffect, useRef, use } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { StudentExamSession, SanitizedQuestion, ExamSubmission } from '@/types/exam';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { QuestionContent } from '@/components/content/question-content';
import { InlineContent } from '@/components/content/inline-content';
import { LiveCodePreview } from '@/components/exam/live-code-preview';
import { CCodeRunner } from '@/components/exam/c-code-runner';
import { resolvePracticalCode } from '@/lib/preview/build-preview-document';
import { formatTimeRemaining } from '@/lib/utils';
import {
  buildFocusIncidentId,
  shouldReportWindowBlur,
  type FocusTriggerKind,
} from '@/lib/session/focus-monitor';
import {
  attachExamNavigationGuards,
  exitBrowserFullscreenSafely,
  NAVIGATION_WARNING_MESSAGE,
} from '@/lib/session/exam-navigation-guard';
import {
  Clock,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Send,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  Layers,
  Copy,
  Home,
  ArrowRight,
  ShieldCheck,
  Maximize2,
  Minimize2,
  Wifi,
  WifiOff,
  PauseCircle,
  Ban,
  ShieldAlert
} from 'lucide-react';

interface LiveSessionState {
  sessionId: string;
  sessionStatus: string;
  connectionStatus: 'connected' | 'disconnected';
  effectiveDeadlineAt: string;
  originalDeadlineAt: string;
  remainingSeconds: number;
  violationCount: number;
  flaggedForReview: boolean;
  fullscreenActive: boolean;
  examPaused: boolean;
  pausePolicy: 'freeze_timer' | 'keep_running';
  heartbeatIntervalSeconds: number;
  focusMode: {
    enabled: boolean;
    requireFullscreen: boolean;
    violationPolicy: 'warn_and_flag' | 'auto_submit_on_second';
    allowReentry: boolean;
    maxWarningsBeforeFlag: number;
  };
  canEditAnswers: boolean;
  canSubmit: boolean;
  hasSubmitted: boolean;
  supersededByNewTab: boolean;
  sameActiveTab?: boolean;
  suspensionReason?: string;
  disqualifiedReason?: string;
  forceSubmittedReason?: string;
  autoSubmittedReason?: string;
}

function getOrCreateTabToken(examId: string, submissionId: string): string {
  const key = `ci_tab_${examId}_${submissionId}`;
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const generated = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }
}

function isAnswerPopulated(val: unknown): boolean {
  if (val === undefined || val === null || val === '') return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'object') {
    if ('html' in val || 'css' in val) {
      const code = val as { html?: unknown; css?: unknown };
      return (
        (typeof code.html === 'string' && code.html.trim().length > 0) ||
        (typeof code.css === 'string' && code.css.trim().length > 0)
      );
    }
    return Object.keys(val).length > 0;
  }
  return true;
}

export default function TakeExamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const submissionId = searchParams.get('sub');

  const [session, setSession] = useState<StudentExamSession | null>(null);
  const [submission, setSubmission] = useState<ExamSubmission | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  // State: student answers by questionId
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [reviews, setReviews] = useState<Record<string, boolean>>({});

  // Practical editor tab & explicit preview refresh counter
  const [practicalTab, setPracticalTab] = useState<'html' | 'css'>('html');
  const [previewRefreshCounter, setPreviewRefreshCounter] = useState<number>(0);

  // Debounced autosave timers/payloads so rapid typing in HTML/CSS preserves every edit
  const saveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingSavesRef = useRef<Record<string, { questionId: string; val: any; isReview: boolean }>>({});
  const [hasPendingUnsynced, setHasPendingUnsynced] = useState<boolean>(false);

  // Timer state in seconds remaining + authoritative live session state
  const [secondsRemaining, setSecondsRemaining] = useState<number>(1800);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [liveSession, setLiveSession] = useState<LiveSessionState | null>(null);
  const tabIdRef = useRef<string>('');
  const isTabHiddenRef = useRef<boolean>(false);
  const suppressFsEventRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const isTerminalSessionRef = useRef<boolean>(false);
  const isNavGuardActiveRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);

  // Focus mode & connectivity UX states
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const [requiresFullscreenEntry, setRequiresFullscreenEntry] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [navigationWarning, setNavigationWarning] = useState<string | null>(null);
  const [violationBanner, setViolationBanner] = useState<{
    message: string;
    count: number;
    severity: 'warning' | 'flagged';
  } | null>(null);

  // Confirmation and submission states
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submissionReceipt, setSubmissionReceipt] = useState<any>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isMobilePaletteOpen, setIsMobilePaletteOpen] = useState(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      isNavGuardActiveRef.current = false;
      // StrictMode-safe cleanup: only exit fullscreen on unmount when terminal or navigating away from /take
      const leavingTakeRoute =
        typeof window !== 'undefined' && !window.location.pathname.includes('/take');
      if (isTerminalSessionRef.current || leavingTakeRoute) {
        suppressFsEventRef.current = true;
        void exitBrowserFullscreenSafely();
      }
    };
  }, []);

  const completeTerminalCleanup = async () => {
    isTerminalSessionRef.current = true;
    isNavGuardActiveRef.current = false;
    suppressFsEventRef.current = true;
    if (isMountedRef.current) {
      setNavigationWarning(null);
    }
    await exitBrowserFullscreenSafely();
    if (isMountedRef.current) {
      setIsFullscreen(false);
      setRequiresFullscreenEntry(false);
    }
  };

  const syncFromLiveSnapshot = async (snapshot: LiveSessionState | null | undefined) => {
    if (!snapshot || !isMountedRef.current) return;
    setLiveSession(snapshot);
    setSecondsRemaining(snapshot.remainingSeconds);

    const isTerminal = Boolean(
      snapshot.hasSubmitted ||
      snapshot.sessionStatus === 'disqualified' ||
      snapshot.sessionStatus === 'submitted' ||
      snapshot.sessionStatus === 'force_submitted' ||
      snapshot.sessionStatus === 'expired'
    );

    if (isTerminal) {
      isTerminalSessionRef.current = true;
      isNavGuardActiveRef.current = false;
      suppressFsEventRef.current = true;

      if (snapshot.hasSubmitted) {
        try {
          const res = await fetch(
            `/api/submissions/${submissionId}?tabId=${encodeURIComponent(tabIdRef.current)}`,
            {
              headers: {
                'x-session-tab-id': tabIdRef.current,
              },
            }
          );
          if (res.ok && isMountedRef.current) {
            const data = await res.json();
            if (data.submission && isMountedRef.current) {
              setSubmission(data.submission);
              setSubmissionReceipt(data.submission);
            }
          }
        } catch {
          // Fallback minimal receipt using snapshot
        }
      }

      await completeTerminalCleanup();
      if (snapshot.hasSubmitted && isMountedRef.current) {
        setIsSubmitted(true);
      }
    }
  };

  // 1. Initial Load: Fetch exam session, existing submission, and register active tab session
  useEffect(() => {
    if (!submissionId) {
      router.push(`/exam/${id}`);
      return;
    }

    tabIdRef.current = getOrCreateTabToken(id, submissionId);
    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }
    if (typeof document !== 'undefined') {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }

    const controller = new AbortController();
    let cancelled = false;

    async function init() {
      try {
        const [examRes, subRes] = await Promise.all([
          fetch(`/api/exams/${id}?sub=${encodeURIComponent(submissionId ?? '')}`, { signal: controller.signal }),
          fetch(`/api/submissions/${submissionId}?tabId=${encodeURIComponent(tabIdRef.current)}`, {
            signal: controller.signal,
            headers: {
              'x-session-tab-id': tabIdRef.current,
            },
          }),
        ]);

        const examData = await examRes.json().catch(() => null);
        const subData = await subRes.json().catch(() => null);
        if (cancelled) return;

        if (!examRes.ok || !subRes.ok || !examData?.session || !subData?.submission) {
          throw new Error(
            (subData && typeof subData.error === 'string' && subData.error) ||
            'Failed to load active exam session.'
          );
        }

        const loadedExam = examData.session as StudentExamSession;
        const sub = subData.submission as ExamSubmission;
        setSession(loadedExam);
        setSubmission(sub);

        // If already submitted or expired, transition immediately
        if (
          sub.status === 'submitted' ||
          sub.status === 'evaluated' ||
          sub.sessionStatus === 'submitted' ||
          sub.sessionStatus === 'force_submitted' ||
          sub.sessionStatus === 'expired'
        ) {
          isTerminalSessionRef.current = true;
          isNavGuardActiveRef.current = false;
          suppressFsEventRef.current = true;
          setSubmissionReceipt(sub);
          if (subData.session) setLiveSession(subData.session);
          await completeTerminalCleanup();
          if (isMountedRef.current) setIsSubmitted(true);
          return;
        }

        // Hydrate saved answers
        const savedAnswers: Record<string, any> = {};
        const savedReviews: Record<string, boolean> = {};

        for (const [qId, a] of Object.entries(sub.answers || {})) {
          savedAnswers[qId] = a.value;
          if (a.markedForReview) {
            savedReviews[qId] = true;
          }
        }

        // Restore any unconfirmed local edits queued during an earlier offline drop
        let restoredOfflineEdits = false;
        try {
          const rawQueue = localStorage.getItem(`ci_unsynced_${submissionId}`);
          if (rawQueue) {
            const parsedQueue = JSON.parse(rawQueue) as Record<
              string,
              { val?: any; isReview?: boolean }
            >;
            for (const [qId, item] of Object.entries(parsedQueue || {})) {
              if (item && item.val !== undefined) {
                savedAnswers[qId] = item.val;
                if (typeof item.isReview === 'boolean') {
                  savedReviews[qId] = item.isReview;
                }
                pendingSavesRef.current[qId] = {
                  questionId: qId,
                  val: item.val,
                  isReview: Boolean(item.isReview),
                };
                restoredOfflineEdits = true;
              }
            }
          }
        } catch {
          // Ignore malformed localStorage cache
        }

        setAnswers(savedAnswers);
        setReviews(savedReviews);
        if (restoredOfflineEdits) {
          setHasPendingUnsynced(true);
          if (typeof navigator !== 'undefined' && navigator.onLine) {
            void flushPendingSaves();
          } else {
            setSaveStatus('error');
          }
        }

        if (sub.sessionStatus === 'disqualified') {
          isTerminalSessionRef.current = true;
          isNavGuardActiveRef.current = false;
          suppressFsEventRef.current = true;
          if (subData.session) setLiveSession(subData.session);
          await completeTerminalCleanup();
          return;
        }

        const initialSnap = subData.session as LiveSessionState | undefined;
        const currentFullscreen = Boolean(typeof document !== 'undefined' && document.fullscreenElement);

        let blockedFsNotice: string | null = null;
        try {
          const fsBlockedKey = `ci_fs_blocked_${submissionId}`;
          if (sessionStorage.getItem(fsBlockedKey) === '1') {
            sessionStorage.removeItem(fsBlockedKey);
            blockedFsNotice =
              'Your browser blocked automatic fullscreen activation. Click below to enter Fullscreen Focus Mode.';
          }
        } catch {
          // Ignore sessionStorage errors
        }

        if (initialSnap?.supersededByNewTab) {
          // Do not overwrite an active claimed tab on load; prompt candidate to explicitly reclaim if intended
          await syncFromLiveSnapshot(initialSnap);
          return;
        }

        const alreadyActiveOnSameTab = Boolean(
          initialSnap &&
          initialSnap.sameActiveTab &&
          !initialSnap.supersededByNewTab &&
          (initialSnap.sessionStatus === 'active' ||
            initialSnap.sessionStatus === 'paused' ||
            initialSnap.sessionStatus === 'suspended') &&
          Boolean(initialSnap.fullscreenActive) === currentFullscreen
        );

        if (alreadyActiveOnSameTab && initialSnap) {
          // Entry was already completed on the landing page for this same tab — skip redundant enter POST
          await syncFromLiveSnapshot(initialSnap);
          const fm = initialSnap.focusMode;
          if (
            fm?.enabled &&
            fm?.requireFullscreen &&
            !currentFullscreen &&
            !initialSnap.hasSubmitted &&
            initialSnap.sessionStatus !== 'disqualified'
          ) {
            if (blockedFsNotice) setFullscreenError(blockedFsNotice);
            setRequiresFullscreenEntry(true);
          }
          return;
        }

        // Register/rejoin live session cleanly via enter action (direct navigation, reconnect, or fullscreen sync)
        const enterRes = await fetch(`/api/submissions/${submissionId}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            action: 'enter',
            tabId: tabIdRef.current,
            rulesAcknowledged: Boolean(sub.rulesAcknowledgedAt),
            fullscreenActive: currentFullscreen,
          }),
        });
        const enterData = await enterRes.json();
        if (cancelled) return;
        if (enterRes.ok && enterData.session) {
          await syncFromLiveSnapshot(enterData.session);
          const fm = enterData.session.focusMode;
          if (
            fm?.enabled &&
            fm?.requireFullscreen &&
            typeof document !== 'undefined' &&
            !document.fullscreenElement &&
            !enterData.session.hasSubmitted &&
            enterData.session.sessionStatus !== 'disqualified'
          ) {
            if (blockedFsNotice) setFullscreenError(blockedFsNotice);
            setRequiresFullscreenEntry(true);
          }
        } else {
          // Fallback deadline sync
          const deadline = new Date(sub.effectiveDeadlineAt || sub.deadlineAt).getTime();
          setSecondsRemaining(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
        }
      } catch (err: unknown) {
        if ((err instanceof Error && err.name === 'AbortError') || cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : 'Error initializing examination.');
      }
    }

    void init();
    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, submissionId, router]);

  // Helper to manually refresh session state from server
  const refreshLiveSessionState = async (action: 'heartbeat' | 'claim_tab' = 'heartbeat') => {
    if (!submissionId || isSubmitted) return;
    try {
      const res = await fetch(`/api/submissions/${submissionId}/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-tab-id': tabIdRef.current,
        },
        body: JSON.stringify({ action, tabId: tabIdRef.current }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.session) {
        await syncFromLiveSnapshot(data.session);
      } else if (res.status === 409 && data?.session) {
        await syncFromLiveSnapshot(data.session);
      } else if (res.status === 401 && data?.error) {
        setErrorMsg(data.error);
      }
    } catch {
      // Transient failure; next heartbeat or online event recovers cleanly
    }
  };

  // Helper to enter browser fullscreen with graceful failure handling
  const requestBrowserFullscreen = async () => {
    if (isTerminalSessionRef.current) return false;
    setFullscreenError(null);
    if (typeof document === 'undefined' || !document.documentElement?.requestFullscreen) {
      setFullscreenError('Fullscreen API is unavailable in this browser environment.');
      return false;
    }
    try {
      suppressFsEventRef.current = true;
      await document.documentElement.requestFullscreen();
      if (!isMountedRef.current || isTerminalSessionRef.current) return false;
      setIsFullscreen(true);
      setRequiresFullscreenEntry(false);
      await fetch(`/api/submissions/${submissionId}/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-tab-id': tabIdRef.current,
        },
        body: JSON.stringify({
          action: 'enter',
          tabId: tabIdRef.current,
          rulesAcknowledged: true,
          fullscreenActive: true,
        }),
      }).then(async (r) => {
        if (r.ok && isMountedRef.current && !isTerminalSessionRef.current) {
          const d = await r.json();
          await syncFromLiveSnapshot(d.session);
        }
      });
      return true;
    } catch (err: any) {
      if (isMountedRef.current) {
        setFullscreenError(
          err?.message || 'Browser blocked fullscreen request. Click the button again or allow fullscreen permissions.'
        );
      }
      return false;
    } finally {
      setTimeout(() => {
        if (isMountedRef.current && !isTerminalSessionRef.current) {
          suppressFsEventRef.current = false;
        }
      }, 400);
    }
  };

  const continueWithoutFullscreen = async () => {
    setFullscreenError(null);
    setRequiresFullscreenEntry(false);
    setIsFullscreen(false);
    if (submissionId) {
      await fetch(`/api/submissions/${submissionId}/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'enter',
          tabId: tabIdRef.current,
          rulesAcknowledged: true,
          fullscreenActive: false,
        }),
      })
        .then(async (r) => {
          if (r.ok) {
            const d = await r.json();
            await syncFromLiveSnapshot(d.session);
          }
        })
        .catch(() => { });
    }
  };

  // 2. Countdown Timer Loop (freezes cleanly on global pause, suspend, or tab lock; anchored to server remainingSeconds)
  useEffect(() => {
    if (
      isSubmitted ||
      !liveSession ||
      liveSession.examPaused ||
      liveSession.sessionStatus === 'paused' ||
      liveSession.sessionStatus === 'suspended' ||
      liveSession.sessionStatus === 'disqualified' ||
      liveSession.supersededByNewTab ||
      requiresFullscreenEntry
    ) {
      return;
    }
    if (secondsRemaining <= 0) return;

    const interval = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          void handleAutoSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isSubmitted,
    liveSession?.examPaused,
    liveSession?.sessionStatus,
    liveSession?.supersededByNewTab,
    requiresFullscreenEntry,
    secondsRemaining > 0,
  ]);

  // 3. Periodic Server Heartbeat (every configured interval, e.g., 25s) + Online/Offline listeners
  useEffect(() => {
    if (
      !submissionId ||
      isSubmitted ||
      liveSession?.sessionStatus === 'disqualified' ||
      liveSession?.supersededByNewTab
    ) {
      return;
    }

    const intervalSec = Math.max(15, liveSession?.heartbeatIntervalSeconds ?? 25);
    const hbInterval = setInterval(() => {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        void refreshLiveSessionState('heartbeat');
      }
    }, intervalSec * 1000);

    const handleOnline = () => {
      setIsOnline(true);
      void refreshLiveSessionState('heartbeat');
      void flushPendingSaves();
    };
    const handleOffline = () => {
      setIsOnline(false);
      if (Object.keys(pendingSavesRef.current).length > 0) {
        setHasPendingUnsynced(true);
        setSaveStatus('error');
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearInterval(hbInterval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submissionId, isSubmitted, liveSession?.heartbeatIntervalSeconds, liveSession?.sessionStatus]);

  // 4. Focus Mode: Fullscreen + Page Visibility + Debounced Window Focus Loss Listeners
  useEffect(() => {
    if (!submissionId || isSubmitted || !liveSession?.focusMode?.enabled) return;

    let blurTimer: ReturnType<typeof setTimeout> | null = null;

    const sendFocusEvent = async (
      type: 'tab_hidden' | 'tab_visible' | 'fullscreen_exited' | 'fullscreen_entered',
      incidentId?: string,
      trigger?: FocusTriggerKind
    ) => {
      try {
        const res = await fetch(`/api/submissions/${submissionId}/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'violation',
            type,
            tabId: tabIdRef.current,
            incidentId,
            trigger,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        await syncFromLiveSnapshot(data.session);

        if (data.autoSubmitted) {
          setViolationBanner({
            message: 'Second focus violation detected. Your saved answers were automatically submitted under examination policy.',
            count: data.session?.violationCount ?? 2,
            severity: 'flagged',
          });
          return;
        }

        if (data.countedViolation) {
          const count = data.session?.violationCount ?? 1;
          const isStrict = liveSession.focusMode.violationPolicy === 'auto_submit_on_second';
          setViolationBanner({
            message:
              count === 1
                ? isStrict
                  ? 'Warning (1/2): Leaving fullscreen, switching tabs, or losing focus was recorded. A second violation will auto-submit your exam.'
                  : 'Warning #1: Leaving fullscreen, switching tabs, or losing focus was recorded for your examination log.'
                : `Violation #${count} recorded and flagged for instructor review.`,
            count,
            severity: count >= 2 ? 'flagged' : 'warning',
          });
        }
      } catch {
        // Offline disconnections are not counted as violations
      }
    };

    const clearBlurTimer = () => {
      if (blurTimer) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }
    };

    const handleVisibilityChange = () => {
      if (
        isTerminalSessionRef.current ||
        isSubmittingRef.current ||
        liveSession.examPaused ||
        liveSession.sessionStatus === 'paused' ||
        liveSession.sessionStatus === 'suspended' ||
        liveSession.sessionStatus === 'disqualified' ||
        liveSession.supersededByNewTab ||
        requiresFullscreenEntry
      ) {
        return;
      }

      clearBlurTimer();

      if (document.hidden) {
        if (!isTabHiddenRef.current) {
          isTabHiddenRef.current = true;
          void sendFocusEvent(
            'tab_hidden',
            buildFocusIncidentId('vis'),
            'visibility_hidden'
          );
        }
      } else if (isTabHiddenRef.current) {
        isTabHiddenRef.current = false;
        void sendFocusEvent('tab_visible', undefined, 'visibility_visible');
      }
    };

    const handleWindowBlur = () => {
      clearBlurTimer();
      // Debounce briefly so transient focus flickers (e.g. iframe click, fullscreen prompt)
      // or document.hidden handled by visibilitychange do not trigger false positives.
      blurTimer = setTimeout(() => {
        blurTimer = null;
        if (isTabHiddenRef.current) return;
        const shouldReport = shouldReportWindowBlur({
          isTerminal: isTerminalSessionRef.current,
          isPaused: Boolean(liveSession.examPaused || liveSession.sessionStatus === 'paused'),
          isSuspended: liveSession.sessionStatus === 'suspended',
          isDisqualified: liveSession.sessionStatus === 'disqualified',
          supersededByNewTab: Boolean(liveSession.supersededByNewTab),
          requiresFullscreenEntry,
          suppressFullscreenTransition: suppressFsEventRef.current,
          isSubmitting: isSubmittingRef.current,
          hasDocumentFocus: typeof document.hasFocus === 'function' ? document.hasFocus() : false,
          isDocumentHidden: document.hidden,
          activeElementTagName: document.activeElement?.tagName ?? null,
        });
        if (!shouldReport) return;

        isTabHiddenRef.current = true;
        void sendFocusEvent('tab_hidden', buildFocusIncidentId('blur'), 'window_blur');
      }, 250);
    };

    const handleWindowFocus = () => {
      clearBlurTimer();
      if (isTabHiddenRef.current && !document.hidden) {
        isTabHiddenRef.current = false;
        void sendFocusEvent('tab_visible', undefined, 'window_focus');
      }
    };

    const handleFullscreenChange = () => {
      const activeFs = Boolean(document.fullscreenElement);
      if (isMountedRef.current) {
        setIsFullscreen(activeFs);
      }

      if (
        suppressFsEventRef.current ||
        requiresFullscreenEntry ||
        isTerminalSessionRef.current ||
        isSubmittingRef.current
      ) {
        return;
      }
      if (
        liveSession.examPaused ||
        liveSession.sessionStatus === 'paused' ||
        liveSession.sessionStatus === 'suspended' ||
        liveSession.sessionStatus === 'disqualified' ||
        liveSession.supersededByNewTab
      ) {
        return;
      }

      if (!activeFs && liveSession.focusMode.requireFullscreen) {
        void sendFocusEvent('fullscreen_exited', buildFocusIncidentId('fs'), 'fullscreen_exit');
      } else if (activeFs) {
        void sendFocusEvent('fullscreen_entered', undefined, 'fullscreen_enter');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    return () => {
      clearBlurTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    submissionId,
    isSubmitted,
    requiresFullscreenEntry,
    liveSession?.focusMode?.enabled,
    liveSession?.focusMode?.requireFullscreen,
    liveSession?.focusMode?.violationPolicy,
    liveSession?.examPaused,
    liveSession?.sessionStatus,
    liveSession?.supersededByNewTab,
  ]);

  // 5. Application-Level Navigation Guard (Back/Forward History, Shortcuts & Unload Confirmation while Active)
  const isNavGuardActive = Boolean(
    submissionId &&
    session &&
    !isSubmitted &&
    submission?.status === 'in_progress' &&
    liveSession?.sessionStatus !== 'submitted' &&
    liveSession?.sessionStatus !== 'force_submitted' &&
    liveSession?.sessionStatus !== 'expired' &&
    liveSession?.sessionStatus !== 'disqualified'
  );
  isNavGuardActiveRef.current = isNavGuardActive && !isTerminalSessionRef.current;

  useEffect(() => {
    if (!submissionId || !isNavGuardActive || typeof window === 'undefined') {
      if (isMountedRef.current) {
        setNavigationWarning(null);
      }
      return;
    }

    return attachExamNavigationGuards({
      target: window,
      submissionId,
      isActive: () => isNavGuardActiveRef.current && !isTerminalSessionRef.current,
      onNavigationAttempt: (trigger, incidentId) => {
        if (isMountedRef.current) {
          setNavigationWarning(NAVIGATION_WARNING_MESSAGE);
        }

        if (!tabIdRef.current || isTerminalSessionRef.current || liveSession?.supersededByNewTab) {
          return;
        }

        void fetch(`/api/submissions/${submissionId}/session`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-session-tab-id': tabIdRef.current,
          },
          body: JSON.stringify({
            action: 'navigation_attempt',
            tabId: tabIdRef.current,
            trigger,
            incidentId,
          }),
        }).catch(() => {
          // Non-blocking audit log; active exam session remains unaffected
        });
      },
    });
  }, [submissionId, isNavGuardActive, liveSession?.supersededByNewTab]);

  // Current Question helper
  const currentQuestion: SanitizedQuestion | undefined = session?.questions[currentIndex];
  const currentPracticalCode =
    currentQuestion?.type === 'practical'
      ? resolvePracticalCode(currentQuestion, answers[currentQuestion.id])
      : { html: '', css: '' };

  // Reset editor tab when navigating to a different practical question without altering saved HTML/CSS
  useEffect(() => {
    if (currentQuestion && currentQuestion.type === 'practical') {
      setPracticalTab(currentQuestion.codeLanguage === 'css' ? 'css' : 'html');
    }
  }, [currentQuestion?.id, currentQuestion?.type, currentQuestion?.codeLanguage]);

  // Flush any debounced practical/text writes before unmount
  useEffect(() => {
    return () => {
      for (const timer of Object.values(saveTimersRef.current)) {
        clearTimeout(timer);
      }
    };
  }, []);

  const persistUnsyncedToLocalStorage = (
    subId: string,
    qId: string,
    val: any,
    isReview: boolean
  ) => {
    try {
      const storageKey = `ci_unsynced_${subId}`;
      const existingRaw = localStorage.getItem(storageKey);
      const parsed = existingRaw
        ? (JSON.parse(existingRaw) as Record<string, { val: any; isReview: boolean }>)
        : {};
      parsed[qId] = { val, isReview };
      localStorage.setItem(storageKey, JSON.stringify(parsed));
    } catch {
      // Ignore storage quota issues cleanly
    }
  };

  const removeUnsyncedFromLocalStorage = (subId: string, qId: string) => {
    try {
      const storageKey = `ci_unsynced_${subId}`;
      const existingRaw = localStorage.getItem(storageKey);
      if (!existingRaw) return;
      const parsed = JSON.parse(existingRaw) as Record<string, { val: any; isReview: boolean }>;
      delete parsed[qId];
      if (Object.keys(parsed).length === 0) {
        localStorage.removeItem(storageKey);
      } else {
        localStorage.setItem(storageKey, JSON.stringify(parsed));
      }
    } catch {
      // Ignore localStorage cleanup issues
    }
  };

  const persistAnswerToServer = async (questionId: string, val: any, isReview?: boolean) => {
    if (!submissionId) return;
    const isMarked = isReview !== undefined ? isReview : reviews[questionId] || false;
    pendingSavesRef.current[questionId] = { questionId, val, isReview: isMarked };
    persistUnsyncedToLocalStorage(submissionId, questionId, val, isMarked);
    setHasPendingUnsynced(true);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOnline(false);
      setSaveStatus('error');
      return;
    }

    setSaveStatus('saving');
    try {
      const res = await fetch(`/api/submissions/${submissionId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-session-tab-id': tabIdRef.current,
        },
        body: JSON.stringify({
          questionId,
          value: val,
          markedForReview: isMarked,
          tabId: tabIdRef.current,
        }),
      });

      if (res.ok) {
        const latestPending = pendingSavesRef.current[questionId];
        if (!latestPending || JSON.stringify(latestPending.val) === JSON.stringify(val)) {
          delete pendingSavesRef.current[questionId];
          removeUnsyncedFromLocalStorage(submissionId, questionId);
        }
        const stillPending = Object.keys(pendingSavesRef.current).length > 0;
        setHasPendingUnsynced(stillPending);
        setSaveStatus(stillPending ? 'saving' : 'saved');
      } else {
        setHasPendingUnsynced(true);
        setSaveStatus('error');
        const errData = await res.json().catch(() => null);
        if (errData?.error) {
          setErrorMsg(errData.error);
        }
        if (res.status === 409 || res.status === 403) {
          void refreshLiveSessionState('heartbeat');
        }
      }
    } catch {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOnline(false);
      }
      setHasPendingUnsynced(true);
      setSaveStatus('error');
    }
  };

  const flushPendingSaves = async () => {
    const entries = Object.values(pendingSavesRef.current);
    for (const timer of Object.values(saveTimersRef.current)) {
      clearTimeout(timer);
    }
    saveTimersRef.current = {};
    if (entries.length === 0) {
      setHasPendingUnsynced(false);
      return;
    }
    await Promise.all(
      entries.map((entry) => persistAnswerToServer(entry.questionId, entry.val, entry.isReview))
    );
  };

  // 3. Save Answer Handler (Respects pause, suspend, disqualify, and tab lock before saving)
  const saveAnswer = async (
    questionId: string,
    val: any,
    isReview?: boolean,
    options: { debounceMs?: number } = {}
  ) => {
    if (!submissionId) return;
    if (liveSession && !liveSession.canEditAnswers) {
      return;
    }

    setAnswers((prev) => ({ ...prev, [questionId]: val }));
    const isMarked = isReview !== undefined ? isReview : reviews[questionId] || false;

    const debounceMs = options.debounceMs ?? 0;
    if (debounceMs > 0) {
      if (saveTimersRef.current[questionId]) {
        clearTimeout(saveTimersRef.current[questionId]);
      }
      pendingSavesRef.current[questionId] = { questionId, val, isReview: isMarked };
      persistUnsyncedToLocalStorage(submissionId, questionId, val, isMarked);
      setHasPendingUnsynced(true);
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOnline(false);
        setSaveStatus('error');
      } else {
        setSaveStatus('saving');
      }
      saveTimersRef.current[questionId] = setTimeout(() => {
        delete saveTimersRef.current[questionId];
        void persistAnswerToServer(questionId, val, isMarked);
      }, debounceMs);
      return;
    }

    if (saveTimersRef.current[questionId]) {
      clearTimeout(saveTimersRef.current[questionId]);
      delete saveTimersRef.current[questionId];
    }
    await persistAnswerToServer(questionId, val, isMarked);
  };

  const toggleReview = (qId: string) => {
    const updated = !reviews[qId];
    setReviews({ ...reviews, [qId]: updated });
    saveAnswer(qId, answers[qId], updated);
  };

  // Multi-select toggle
  const toggleMultiSelectOption = (qId: string, optionId: string) => {
    const existing: string[] = Array.isArray(answers[qId]) ? answers[qId] : [];
    let updated: string[];
    if (existing.includes(optionId)) {
      updated = existing.filter((id) => id !== optionId);
    } else {
      updated = [...existing, optionId];
    }
    saveAnswer(qId, updated);
  };

  // Ordering question item swap handler
  const moveOrderingItem = (qId: string, index: number, direction: 'up' | 'down') => {
    const currentSeq: string[] = Array.isArray(answers[qId])
      ? answers[qId]
      : currentQuestion?.orderingItems?.map((i) => i.id) || [];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentSeq.length) return;

    const newSeq = [...currentSeq];
    const temp = newSeq[index];
    newSeq[index] = newSeq[targetIndex];
    newSeq[targetIndex] = temp;
    saveAnswer(qId, newSeq);
  };

  // Practical code change (functional updater prevents dropping sibling HTML/CSS tab edits)
  const handlePracticalChange = (type: 'html' | 'css', content: string) => {
    if (!currentQuestion) return;
    const base = resolvePracticalCode(currentQuestion, answers[currentQuestion.id]);
    const updated = { ...base, [type]: content };
    void saveAnswer(currentQuestion.id, updated, undefined, { debounceMs: 250 });
  };

  // Auto-submit when timer expires
  const handleAutoSubmit = async () => {
    await submitFinalExam();
  };

  // Final submission
  const submitFinalExam = async () => {
    if (!submissionId || isSubmitting || isTerminalSessionRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await flushPendingSaves();
      const res = await fetch(`/api/submissions/${submissionId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-tab-id': tabIdRef.current,
        },
        body: JSON.stringify({ tabId: tabIdRef.current }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit examination.');
      }

      // Only exit fullscreen and tear down navigation guards AFTER server accepts submission
      await completeTerminalCleanup();
      if (isMountedRef.current) {
        setSubmissionReceipt(data.submission || submission);
        setShowConfirmModal(false);
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        setIsSubmitted(true);
      }
    } catch (err: any) {
      if (isMountedRef.current) {
        setErrorMsg(err.message || 'Error submitting examination.');
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        setShowConfirmModal(false);
      }
    }
  };

  if (liveSession?.sessionStatus === 'disqualified') {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex flex-col">
        <header className="bg-[#0A1A2B] border-b border-[#18314E] text-white py-3.5 px-6">
          <div className="max-w-xl mx-auto flex items-center justify-between">
            <CodeImpactLogo size="sm" theme="dark" />
            <span className="text-xs font-semibold uppercase tracking-wider text-red-200 bg-red-500/20 px-2.5 py-1 rounded-full border border-red-400/40">
              Attempt Disqualified
            </span>
          </div>
        </header>
        <div className="flex-1 flex flex-col justify-center items-center p-4 sm:p-6">
        <Card className="max-w-xl w-full border-red-200 shadow-md bg-white overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-red-800 to-rose-900 text-white p-6 text-center">
            <div className="w-12 h-12 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-3">
              <Ban className="w-7 h-7 text-red-200" />
            </div>
            <CardTitle className="text-xl font-extrabold text-white">Examination Attempt Disqualified</CardTitle>
            <CardDescription className="text-red-100 text-xs mt-1">
              Your session was terminated by the examination administrator.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 space-y-4 text-xs text-gray-700">
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900">
              <strong className="block text-red-950 mb-1">Administrative Reason:</strong>
              <span>{liveSession.disqualifiedReason || 'Attempt terminated for rule violation.'}</span>
            </div>
            <p className="text-gray-500">
              Reference: <strong className="font-mono text-gray-800">{submission?.studentReference || 'Assigned Reference'}</strong>. Contact your instructor for clarification.
            </p>
            <Link href="/" className="block pt-2" onClick={() => void exitBrowserFullscreenSafely()}>
              <Button variant="outline" className="w-full gap-2 text-sm">
                <Home className="w-4 h-4" /> Return to Home
              </Button>
            </Link>
          </CardContent>
        </Card>
        </div>
      </div>
    );
  }

  if (isSubmitted && submissionReceipt) {
    const submissionOutcomeLabel =
      submissionReceipt.sessionStatus === 'force_submitted'
        ? 'Force-Submitted by Instructor'
        : submissionReceipt.sessionStatus === 'expired'
          ? 'Time Expired — Auto-Submitted'
          : submissionReceipt.autoSubmittedReason === 'violation_policy'
            ? 'Auto-Submitted (Focus Policy)'
            : 'Submission Confirmed';
    const isPending = Boolean(
      submissionReceipt.isPendingReview ||
      submissionReceipt.evaluationStatus === 'needs_manual_review' ||
      submissionReceipt.evaluationStatus === 'pending_review' ||
      submissionReceipt.evaluationStatus === 'under_review'
    );
    const candidateRef = submissionReceipt.studentReference || submissionReceipt.studentId || '';

    return (
      <div className="min-h-screen bg-[#FAFAFA] flex flex-col">
        <header className="bg-[#0A1A2B] border-b border-[#18314E] text-white py-3.5 px-6">
          <div className="max-w-xl mx-auto flex items-center justify-between">
            <CodeImpactLogo size="sm" theme="dark" />
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-200 bg-emerald-500/20 px-2.5 py-1 rounded-full border border-emerald-400/40">
              {submissionOutcomeLabel}
            </span>
          </div>
        </header>
        <div className="flex-1 flex flex-col justify-center items-center p-4 sm:p-6">

        <Card className="max-w-xl w-full border-gray-200 shadow-md bg-white overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-emerald-800 to-teal-900 text-white p-6 sm:p-8 text-center">
            <div className="w-12 h-12 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-300" />
            </div>
            <CardTitle className="text-2xl font-extrabold text-white">
              {submissionReceipt.sessionStatus === 'force_submitted'
                ? 'Examination Finalized by Instructor'
                : submissionReceipt.sessionStatus === 'expired'
                  ? 'Examination Time Elapsed'
                  : 'Examination Submitted Successfully'}
            </CardTitle>
            <CardDescription className="text-emerald-100 text-xs mt-1">
              {submissionReceipt.forceSubmittedReason
                ? `Saved answers finalized by instructor (${submissionReceipt.forceSubmittedReason}).`
                : 'Your examination answers have been securely recorded by the server.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6 sm:p-8 space-y-6">
            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500">Examination</span>
                <span className="font-bold text-gray-900">{session?.title || 'Examination'}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500">Candidate Name</span>
                <span className="font-bold text-gray-900">{submissionReceipt.studentName}</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-gray-200">
                <span className="text-gray-500">Student Reference Number</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-extrabold text-blue-900 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {candidateRef}
                  </span>
                  {candidateRef && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5 text-[11px]"
                      onClick={() => {
                        navigator.clipboard.writeText(candidateRef);
                        setCopiedRef(true);
                        setTimeout(() => setCopiedRef(false), 2000);
                      }}
                    >
                      {copiedRef ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5 text-gray-500" />}
                    </Button>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500">Submission Timestamp</span>
                <span className="text-gray-700 font-mono text-[11px]">
                  {submissionReceipt.submittedAt ? new Date(submissionReceipt.submittedAt).toLocaleString() : 'Just now'}
                </span>
              </div>
            </div>

            {isPending ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-2 text-xs text-amber-950">
                <div className="flex items-center gap-2 font-bold text-amber-900 text-sm">
                  <Clock className="w-4 h-4 text-amber-600" />
                  {session?.questions.some((q) => q.type === 'descriptive') &&
                  !session?.questions.some((q) => q.type === 'practical')
                    ? 'Instructor Evaluation Pending'
                    : 'Manual Assessment Pending'}
                </div>
                <p className="leading-relaxed text-amber-900/90">
                  {session?.questions.some((q) => q.type === 'descriptive') &&
                  !session?.questions.some((q) => q.type === 'practical')
                    ? 'Your objective questions have been recorded. Your written descriptive response requires personal review and rubric grading by your instructor.'
                    : 'Your objective questions have been recorded. Your practical or written responses require personal review and rubric evaluation by your instructor.'}
                </p>
                <p className="leading-relaxed text-amber-900/90">
                  Once your instructor finalizes and publishes the results, you can access your comprehensive scorecard at the <strong>Result Portal</strong> using your <strong>Student Reference Number</strong> and <strong>Private Access Code</strong>.
                </p>
              </div>
            ) : (
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 space-y-2 text-xs text-blue-950">
                <div className="flex items-center gap-2 font-bold text-blue-900 text-sm">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  Assessment Recorded
                </div>
                <p className="leading-relaxed text-blue-900/90">
                  Your examination has been completed. Once published by your instructor, you can access your result at the Result Portal.
                </p>
              </div>
            )}

            <div className="space-y-2.5 pt-2">
              <Link href="/check-result" className="block w-full" onClick={() => void exitBrowserFullscreenSafely()}>
                <Button className="w-full gap-2 text-sm font-semibold bg-[#FF5800] hover:bg-[#e04d00] text-white shadow-xs">
                  Go to Result Portal <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link href="/" className="block w-full" onClick={() => void exitBrowserFullscreenSafely()}>
                <Button variant="outline" className="w-full gap-2 text-sm">
                  <Home className="w-4 h-4" /> Return to Home
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
        </div>
      </div>
    );
  }

  if (!session || !currentQuestion) {
    if (errorMsg) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAFA]">
          <Card className="max-w-md w-full p-6 text-center space-y-4">
            <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
            <h2 className="text-lg font-bold text-gray-900">Unable to Open Examination Session</h2>
            <p className="text-sm text-gray-600">{errorMsg}</p>
            <div className="flex justify-center gap-3 pt-2">
              <Link href={`/exam/${id}`}>
                <Button size="sm" className="bg-[#FF5800] hover:bg-[#e04d00] text-white">
                  Return to Exam Entry
                </Button>
              </Link>
              <Link href="/">
                <Button variant="outline" size="sm">Home</Button>
              </Link>
            </div>
          </Card>
        </div>
      );
    }
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-gray-500 text-sm">
        Loading examination...
      </div>
    );
  }

  // Answer stats for navigation and modal
  const totalQuestions = session.questions.length;
  const answeredCount = Object.keys(answers).filter((qId) => isAnswerPopulated(answers[qId])).length;
  const unansweredCount = totalQuestions - answeredCount;
  const reviewCount = Object.values(reviews).filter(Boolean).length;
  const currentSection = session.sections?.find((s) => s.questionIds.includes(currentQuestion.id));

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      {/* Top Header Bar */}
      <header className="bg-[#0A1A2B] border-b border-[#18314E] text-white sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <CodeImpactLogo size="sm" theme="dark" />
            <div className="hidden md:block h-5 w-px bg-white/20 shrink-0" />
            <span className="hidden md:block text-sm font-semibold text-slate-100 truncate max-w-xs">
              {session.title}
            </span>
          </div>

          {/* Center: Countdown Timer */}
          <div
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-mono text-sm font-bold border transition-colors ${secondsRemaining < 300
              ? 'bg-red-500/20 text-red-100 border-red-400 animate-pulse'
              : 'bg-white/10 text-white border-white/15'
              }`}
          >
            <Clock className={`w-4 h-4 ${secondsRemaining < 300 ? 'text-red-300' : 'text-[#FF5800]'}`} />
            <span>{formatTimeRemaining(secondsRemaining)}</span>
          </div>

          {/* Right Action & Live Status Indicators */}
          <div className="flex items-center gap-2 sm:gap-3">
            {liveSession?.focusMode?.enabled && liveSession.focusMode.requireFullscreen && (
              <button
                type="button"
                onClick={() => void requestBrowserFullscreen()}
                title={isFullscreen ? 'Fullscreen Focus Active' : 'Click to enter Fullscreen Focus Mode'}
                className={`hidden md:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-colors ${isFullscreen
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                  : 'bg-amber-400/20 text-amber-100 border-amber-300/50 hover:bg-amber-400/30'
                  }`}
              >
                {isFullscreen ? <Maximize2 className="w-3 h-3" /> : <Minimize2 className="w-3 h-3" />}
                {isFullscreen ? 'Fullscreen Active' : 'Re-enter Fullscreen'}
              </button>
            )}

            <span
              className={`hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                !isOnline || saveStatus === 'error' || hasPendingUnsynced
                  ? 'bg-amber-400/20 text-amber-100 border-amber-300/50'
                  : 'bg-white/10 text-slate-100 border-white/15'
              }`}
            >
              {isOnline ? <Wifi className="w-3 h-3 text-emerald-400" /> : <WifiOff className="w-3 h-3 text-amber-300" />}
              {!isOnline
                ? hasPendingUnsynced
                  ? 'Offline (Unsynced)'
                  : 'Offline'
                : saveStatus === 'saving'
                ? 'Saving...'
                : saveStatus === 'error'
                ? 'Save Failed'
                : hasPendingUnsynced
                ? 'Sync Pending'
                : 'Synced'}
            </span>

            {isOnline && saveStatus === 'error' && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void flushPendingSaves()}
                className="h-7 px-2.5 text-[11px] bg-amber-400/20 border-amber-300/60 text-amber-100 hover:bg-amber-400/30"
              >
                Retry Save
              </Button>
            )}

            <Button
              size="sm"
              variant="destructive"
              disabled={Boolean(liveSession && !liveSession.canSubmit)}
              className="gap-1.5 font-semibold text-xs bg-[#FF5800] hover:bg-[#e04d00] border-none text-white"
              onClick={() => setShowConfirmModal(true)}
            >
              <Send className="w-3.5 h-3.5" /> Submit Exam
            </Button>
          </div>
        </div>
      </header>

      {/* Non-blocking Network / Navigation / Fullscreen / Focus Violation Banners */}
      {!isOnline && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-xs text-amber-950">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-medium">
              <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                You are currently offline. Your previously confirmed answers are safe on the server, and new typing stays queued in this browser until connectivity returns.
              </span>
            </div>
          </div>
        </div>
      )}

      {navigationWarning && (
        <div
          role="alert"
          data-testid="exam-navigation-warning"
          className="bg-amber-50 border-b border-amber-300 px-4 py-2.5 text-xs text-amber-950"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{navigationWarning}</span>
            </div>
            <button
              type="button"
              className="text-[11px] underline opacity-80 hover:opacity-100"
              onClick={() => setNavigationWarning(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {errorMsg && !showConfirmModal && (
        <div
          role="alert"
          data-testid="exam-submission-error"
          className="bg-red-50 border-b border-red-200 px-4 py-2.5 text-xs text-red-900"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <div className="flex items-center gap-3">
              {isOnline && (saveStatus === 'error' || hasPendingUnsynced) && (
                <button
                  type="button"
                  className="text-[11px] font-semibold underline text-red-800 hover:text-red-950"
                  onClick={() => void flushPendingSaves()}
                >
                  Retry Save
                </button>
              )}
              <button
                type="button"
                className="text-[11px] underline opacity-80 hover:opacity-100"
                onClick={() => setErrorMsg(null)}
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {violationBanner && (
        <div
          className={`border-b px-4 py-2.5 text-xs ${violationBanner.severity === 'flagged'
            ? 'bg-red-50 border-red-200 text-red-900'
            : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{violationBanner.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {liveSession?.focusMode?.requireFullscreen && !isFullscreen && (
                <Button size="sm" variant="outline" className="h-7 text-xs bg-white" onClick={() => void requestBrowserFullscreen()}>
                  Re-enter Fullscreen
                </Button>
              )}
              <button
                type="button"
                className="text-[11px] underline opacity-80 hover:opacity-100"
                onClick={() => setViolationBanner(null)}
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Blocking Overlays: Paused / Suspended / Duplicate Tab / Fullscreen Gate */}
      {(liveSession?.examPaused || liveSession?.sessionStatus === 'paused') && (
        <div className="fixed inset-0 z-40 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
          <Card className="max-w-md w-full bg-white shadow-2xl border-amber-200">
            <CardContent className="p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                <PauseCircle className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-gray-900">Examination Paused by Instructor</h2>
              <p className="text-xs text-gray-600 leading-relaxed">
                All student inputs are temporarily paused and your saved answers are preserved. Your countdown timer is frozen according to examination policy until resumed.
              </p>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void refreshLiveSessionState('heartbeat')}>
                <RefreshCw className="w-3.5 h-3.5" /> Check for Resume
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {liveSession?.sessionStatus === 'suspended' && (
        <div className="fixed inset-0 z-40 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
          <Card className="max-w-md w-full bg-white shadow-2xl border-red-200">
            <CardContent className="p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-700 flex items-center justify-center mx-auto">
                <Ban className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-gray-900">Session Temporarily Suspended</h2>
              <p className="text-xs text-gray-600 leading-relaxed">
                {liveSession.suspensionReason || 'Your session has been paused individually by the instructor. Your saved work remains safe.'}
              </p>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void refreshLiveSessionState('heartbeat')}>
                <RefreshCw className="w-3.5 h-3.5" /> Check Authorization Status
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {liveSession?.supersededByNewTab && !liveSession.examPaused && liveSession.sessionStatus !== 'suspended' && (
        <div className="fixed inset-0 z-40 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
          <Card className="max-w-md w-full bg-white shadow-2xl border-blue-200">
            <CardContent className="p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-blue-100 text-[#005075] flex items-center justify-center mx-auto">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-gray-900">Session Active in Another Tab</h2>
              <p className="text-xs text-gray-600 leading-relaxed">
                This examination attempt was opened in a newer browser tab. To prevent conflicting edits, controls in this tab are locked without penalty.
              </p>
              <Button
                size="sm"
                className="bg-[#005075] hover:bg-[#003d59] text-white"
                onClick={() => void refreshLiveSessionState('claim_tab')}
              >
                Continue Examination in This Tab
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {requiresFullscreenEntry &&
        !liveSession?.examPaused &&
        liveSession?.sessionStatus !== 'paused' &&
        liveSession?.sessionStatus !== 'suspended' &&
        !liveSession?.supersededByNewTab && (
          <div className="fixed inset-0 z-40 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
            <Card className="max-w-md w-full bg-white shadow-2xl border-slate-200">
              <CardContent className="p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-orange-100 text-[#FF5800] flex items-center justify-center mx-auto">
                  <Maximize2 className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-bold text-[#05192F]">Enter Fullscreen Focus Mode</h2>
                <p className="text-xs text-gray-600 leading-relaxed">
                  This examination requires Fullscreen Focus Mode. Fullscreen exits and tab switches are recorded, while your saved answers stay synced with the server.
                </p>
                {fullscreenError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg">
                    Fullscreen blocked by browser ({fullscreenError}). You can retry fullscreen or continue while tab-switch monitoring remains active.
                  </p>
                )}
                <Button
                  size="lg"
                  className="w-full bg-[#FF5800] hover:bg-[#e04d00] text-white gap-2"
                  onClick={() => void requestBrowserFullscreen()}
                >
                  <Maximize2 className="w-4 h-4" /> Enter Fullscreen &amp; Continue
                </Button>
                {fullscreenError && liveSession?.focusMode?.allowReentry !== false && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full text-xs text-slate-700"
                    onClick={() => void continueWithoutFullscreen()}
                  >
                    Continue Without Fullscreen (Focus Monitoring Active)
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>
        )}

      {/* Main Examination Workspace */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        {/* Left / Top: Question Navigation Palette */}
        <aside className="w-full lg:w-64 shrink-0 space-y-4">
          <Card className="p-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-600">
                Questions
              </span>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#005075]">
                  {answeredCount}/{totalQuestions}
                </span>
                <button
                  type="button"
                  onClick={() => setIsMobilePaletteOpen(!isMobilePaletteOpen)}
                  className="lg:hidden text-xs font-semibold px-2 py-1 rounded bg-slate-100 text-[#005075] hover:bg-slate-200 transition-colors"
                >
                  {isMobilePaletteOpen ? 'Hide' : 'Show All'}
                </button>
              </div>
            </div>

            <div className={`${isMobilePaletteOpen ? 'block' : 'hidden lg:block'}`}>
              {/* Section-grouped or flat grid of Question Buttons */}
              {session.sections && session.sections.length > 0 ? (
                <div className="space-y-4 pt-3 max-h-[calc(100vh-280px)] overflow-y-auto pr-1">
                  {session.sections.map((sec) => {
                    const secQuestions = sec.questionIds
                      .map((qId) => ({
                        q: session.questions.find((sq) => sq.id === qId),
                        idx: session.questions.findIndex((sq) => sq.id === qId),
                      }))
                      .filter((item): item is { q: SanitizedQuestion; idx: number } => item.q !== undefined);

                    if (secQuestions.length === 0) return null;

                    const isCurrentSection = sec.id === currentSection?.id;
                    const secAnsweredCount = secQuestions.filter(({ q }) => isAnswerPopulated(answers[q.id])).length;

                    return (
                      <div
                        key={sec.id}
                        className={`p-2.5 rounded-xl border transition-colors ${isCurrentSection
                          ? 'border-[#005075]/40 bg-[#005075]/5'
                          : 'border-gray-100 bg-gray-50/50'
                          }`}
                      >
                        <div className="flex items-center justify-between text-[11px] font-bold text-gray-700 pb-2">
                          <span className="truncate max-w-[130px]" title={sec.title}>
                            {sec.title}
                          </span>
                          <span className="text-gray-500 font-mono text-[10px]">
                            {secAnsweredCount}/{secQuestions.length}
                          </span>
                        </div>
                        {secQuestions.some(({ q }) => q.type === 'descriptive') ? (
                          <div className="space-y-1.5">
                            {secQuestions.map(({ q, idx }) => {
                              const isCurrent = idx === currentIndex;
                              const isAnswered = isAnswerPopulated(answers[q.id]);
                              const isReview = reviews[q.id];

                              let rowStyle =
                                'bg-white text-gray-700 border-gray-200 hover:border-gray-400';
                              if (isReview) {
                                rowStyle = 'bg-amber-50 text-amber-800 border-amber-300 font-semibold';
                              } else if (isAnswered) {
                                rowStyle = 'bg-green-50 text-green-800 border-green-300 font-semibold';
                              }

                              if (isCurrent) {
                                rowStyle +=
                                  ' ring-2 ring-[#FF5800] ring-offset-1 border-[#FF5800] font-bold text-[#05192F]';
                              }

                              return (
                                <button
                                  key={q.id}
                                  type="button"
                                  onClick={() => {
                                    setCurrentIndex(idx);
                                    setIsMobilePaletteOpen(false);
                                  }}
                                  className={`w-full px-2.5 py-2 rounded-lg border text-left text-[11px] flex items-center justify-between gap-2 transition-all relative ${rowStyle}`}
                                >
                                  <span className="truncate">
                                    Q{idx + 1} — {q.shortTitle || q.concept}
                                  </span>
                                  <span className="shrink-0 text-[10px] font-mono opacity-80">
                                    {q.marks}m
                                  </span>
                                  {isReview && (
                                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-500" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="grid grid-cols-4 gap-1.5">
                            {secQuestions.map(({ q, idx }) => {
                              const isCurrent = idx === currentIndex;
                              const isAnswered = isAnswerPopulated(answers[q.id]);
                              const isReview = reviews[q.id];

                              let btnStyle = 'bg-white text-gray-700 border-gray-200 hover:border-gray-400';
                              if (isReview) {
                                btnStyle = 'bg-amber-50 text-amber-700 border-amber-300 font-bold';
                              } else if (isAnswered) {
                                btnStyle = 'bg-green-50 text-green-700 border-green-300 font-semibold';
                              }

                              if (isCurrent) {
                                btnStyle += ' ring-2 ring-[#FF5800] ring-offset-1 border-[#FF5800] font-extrabold text-[#05192F]';
                              }

                              return (
                                <button
                                  key={q.id}
                                  onClick={() => {
                                    setCurrentIndex(idx);
                                    setIsMobilePaletteOpen(false);
                                  }}
                                  className={`h-8 rounded-lg border text-xs flex items-center justify-center transition-all relative ${btnStyle}`}
                                >
                                  {idx + 1}
                                  {isReview && (
                                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-500" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-4 gap-2 pt-3">
                  {session.questions.map((q, idx) => {
                    const isCurrent = idx === currentIndex;
                    const isAnswered =
                      answers[q.id] !== undefined &&
                      answers[q.id] !== null &&
                      answers[q.id] !== '' &&
                      (!Array.isArray(answers[q.id]) || answers[q.id].length > 0);
                    const isReview = reviews[q.id];

                    let btnStyle = 'bg-white text-gray-700 border-gray-200 hover:border-gray-400';
                    if (isReview) {
                      btnStyle = 'bg-amber-50 text-amber-700 border-amber-300 font-bold';
                    } else if (isAnswered) {
                      btnStyle = 'bg-green-50 text-green-700 border-green-300 font-semibold';
                    }

                    if (isCurrent) {
                      btnStyle += ' ring-2 ring-blue-600 ring-offset-1 border-blue-600 font-extrabold';
                    }

                    return (
                      <button
                        key={q.id}
                        onClick={() => {
                          setCurrentIndex(idx);
                          setIsMobilePaletteOpen(false);
                        }}
                        className={`h-9 rounded-lg border text-xs flex items-center justify-center transition-all relative ${btnStyle}`}
                      >
                        {idx + 1}
                        {isReview && (
                          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-500" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Legend */}
              <div className="grid grid-cols-2 gap-2 pt-4 mt-4 border-t border-gray-100 text-[11px] text-gray-500">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-green-100 border border-green-300" />
                  <span>Answered</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-white border border-gray-300" />
                  <span>Unanswered</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-100 border border-amber-300" />
                  <span>Review</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm border-2 border-blue-600" />
                  <span>Current</span>
                </div>
              </div>
            </div>
          </Card>
        </aside>

        {/* Center: Active Question Canvas */}
        <main className="flex-1 flex flex-col justify-between space-y-6">
          <Card className="flex-1 flex flex-col p-6 sm:p-8 space-y-6">
            {/* Section Banner */}
            {currentSection && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px] uppercase font-bold text-blue-700 bg-blue-50 border-blue-200">
                    Section {currentSection.order}
                  </Badge>
                  <span className="text-xs sm:text-sm font-bold text-gray-900">{currentSection.title}</span>
                </div>
                {currentSection.instructions && (
                  <span className="text-xs text-gray-500 italic truncate max-w-md">
                    {currentSection.instructions}
                  </span>
                )}
              </div>
            )}

            {/* Question Header & Meta */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold text-gray-900">
                  Question {currentIndex + 1} of {totalQuestions}
                </span>
                {currentQuestion.shortTitle && (
                  <Badge variant="outline" className="text-[10px] font-semibold bg-blue-50 text-[#005075] border-blue-200">
                    {currentQuestion.shortTitle}
                  </Badge>
                )}
                <Badge variant="outline" className="uppercase text-[10px]">
                  {currentQuestion.domain}
                </Badge>
                <Badge variant="default" className="text-[10px]">
                  {currentQuestion.type}
                </Badge>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded border border-blue-100">
                  {currentQuestion.marks} {currentQuestion.marks === 1 ? 'Mark' : 'Marks'}
                </span>
                <button
                  onClick={() => toggleReview(currentQuestion.id)}
                  className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded border transition-colors ${reviews[currentQuestion.id]
                    ? 'bg-amber-100 text-amber-800 border-amber-300 font-bold'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                    }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  {reviews[currentQuestion.id] ? 'Marked for Review' : 'Mark for Review'}
                </button>
              </div>
            </div>

            {/* Question Statement & Code Display */}
            <QuestionContent
              statement={currentQuestion.statement}
              codeSnippet={currentQuestion.type !== 'practical' ? currentQuestion.codeSnippet : undefined}
              codeLanguage={currentQuestion.codeLanguage}
            />

            {/* Question Interaction Area by Type */}
            <div className="pt-2">
              {/* Type 1: Single-Choice MCQ */}
              {currentQuestion.type === 'single-choice' && currentQuestion.options && (
                <div className="space-y-3">
                  {currentQuestion.options.map((opt, optIdx) => {
                    const isSelected = answers[currentQuestion.id] === opt.id;
                    const displayLabel = ['A', 'B', 'C', 'D', 'E', 'F'][optIdx] || opt.id;
                    return (
                      <label
                        key={opt.id}
                        onClick={() => saveAnswer(currentQuestion.id, opt.id)}
                        className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer select-none transition-all ${isSelected
                          ? 'border-blue-600 bg-blue-50/50 shadow-sm'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                          }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${isSelected ? 'border-blue-600 bg-blue-600' : 'border-gray-300 bg-white'
                            }`}
                        >
                          {isSelected && <span className="w-2 h-2 rounded-full bg-white" />}
                        </div>
                        <div className="text-sm font-medium text-gray-800 flex-1 leading-relaxed">
                          <span className="font-bold mr-2 text-gray-500">{displayLabel}.</span>
                          <InlineContent text={opt.text} />
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              {/* Type 2: Multi-Select MCQ */}
              {currentQuestion.type === 'multi-select' && currentQuestion.options && (
                <div className="space-y-3">
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 p-2.5 rounded-lg mb-3">
                    Select all that apply. All-or-nothing scoring applies: select all correct choices and no incorrect ones.
                  </p>
                  {currentQuestion.options.map((opt, optIdx) => {
                    const selectedList: string[] = Array.isArray(answers[currentQuestion.id])
                      ? answers[currentQuestion.id]
                      : [];
                    const isSelected = selectedList.includes(opt.id);
                    const displayLabel = ['A', 'B', 'C', 'D', 'E', 'F'][optIdx] || opt.id;

                    return (
                      <label
                        key={opt.id}
                        onClick={() => toggleMultiSelectOption(currentQuestion.id, opt.id)}
                        className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer select-none transition-all ${isSelected
                          ? 'border-blue-600 bg-blue-50/50 shadow-sm'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                          }`}
                      >
                        <div
                          className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 mt-0.5 ${isSelected
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-gray-300 bg-white'
                            }`}
                        >
                          {isSelected && <span className="text-xs font-bold">✓</span>}
                        </div>
                        <div className="text-sm font-medium text-gray-800 flex-1 leading-relaxed">
                          <span className="font-bold mr-2 text-gray-500">{displayLabel}.</span>
                          <InlineContent text={opt.text} />
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              {/* Type 3 & 4: Predict Output & Find Error (MCQ or Text) */}
              {(currentQuestion.type === 'predict-output' || currentQuestion.type === 'find-error') && (
                <div>
                  {currentQuestion.options ? (
                    <div className="space-y-3">
                      {currentQuestion.options.map((opt, optIdx) => {
                        const isSelected = answers[currentQuestion.id] === opt.id;
                        const displayLabel = ['A', 'B', 'C', 'D', 'E', 'F'][optIdx] || opt.id;
                        return (
                          <label
                            key={opt.id}
                            onClick={() => saveAnswer(currentQuestion.id, opt.id)}
                            className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer select-none transition-all ${isSelected
                              ? 'border-blue-600 bg-blue-50/50 shadow-sm'
                              : 'border-gray-200 bg-white hover:border-gray-300'
                              }`}
                          >
                            <div
                              className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${isSelected ? 'border-blue-600 bg-blue-600' : 'border-gray-300 bg-white'
                                }`}
                            >
                              {isSelected && <span className="w-2 h-2 rounded-full bg-white" />}
                            </div>
                            <div className="text-sm font-medium text-gray-800 flex-1 leading-relaxed">
                              <span className="font-bold mr-2 text-gray-500">{displayLabel}.</span>
                              <InlineContent text={opt.text} />
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-gray-600 uppercase">
                        Your Answer / Prediction:
                      </label>
                      <input
                        type="text"
                        className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Type your answer here..."
                        value={answers[currentQuestion.id] || ''}
                        onChange={(e) => saveAnswer(currentQuestion.id, e.target.value)}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Type 5: Code Completion */}
              {currentQuestion.type === 'code-completion' && (
                <div className="space-y-3">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Complete Code:
                  </label>
                  <input
                    type="text"
                    className="w-full px-4 py-3 bg-slate-900 text-slate-100 border border-slate-800 rounded-xl font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder={currentQuestion.starterCode || 'e.g. var(--brand-color)'}
                    value={answers[currentQuestion.id] || ''}
                    onChange={(e) => saveAnswer(currentQuestion.id, e.target.value)}
                  />
                  {currentQuestion.starterCode && (
                    <p className="text-xs text-gray-500">
                      Target pattern: <code className="bg-gray-100 text-blue-700 px-1.5 py-0.5 rounded font-mono text-[11px]">{currentQuestion.starterCode}</code>
                    </p>
                  )}
                </div>
              )}

              {/* Type 6: Matching Questions */}
              {currentQuestion.type === 'matching' && currentQuestion.matchingPairs && (
                <div className="space-y-4">
                  <p className="text-xs text-gray-500 mb-2">
                    Match each item on the left with the correct definition on the right.
                  </p>
                  <div className="space-y-3">
                    {currentQuestion.matchingPairs.map((pair) => {
                      const currentSelection = (answers[currentQuestion.id] || {})[pair.left] || '';

                      return (
                        <div
                          key={pair.id}
                          className="p-3.5 bg-white border border-gray-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <span className="font-mono text-sm font-bold text-blue-700 bg-blue-50 px-2 py-1 rounded sm:w-1/3">
                            <InlineContent text={pair.left} />
                          </span>
                          <div className="sm:w-2/3">
                            <select
                              value={currentSelection}
                              onChange={(e) => {
                                const prev = answers[currentQuestion.id] || {};
                                saveAnswer(currentQuestion.id, {
                                  ...prev,
                                  [pair.left]: e.target.value,
                                });
                              }}
                              className="w-full px-3 py-2 text-sm bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              <option value="">-- Choose matching definition --</option>
                              {currentQuestion.matchingPairs!.map((p) => (
                                <option key={p.id} value={p.right}>
                                  {p.right}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Type 7: Ordering Sequence Challenge */}
              {currentQuestion.type === 'ordering' && currentQuestion.orderingItems && (
                <div className="space-y-4">
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span>Arrange the items in the required sequence from top (first) to bottom (last).</span>
                    <span className="font-semibold text-blue-700">All-or-Nothing Scoring</span>
                  </div>
                  <div className="space-y-2">
                    {(() => {
                      const currentSeq: string[] = Array.isArray(answers[currentQuestion.id])
                        ? answers[currentQuestion.id]
                        : currentQuestion.orderingItems.map((i) => i.id);

                      const itemMap = new Map(currentQuestion.orderingItems.map((i) => [i.id, i.text]));

                      return currentSeq.map((itemId, idx) => {
                        const text = itemMap.get(itemId) || itemId;
                        return (
                          <div
                            key={itemId}
                            className="flex items-center gap-3 p-3.5 bg-white border border-gray-200 rounded-xl shadow-xs hover:border-gray-300 transition-all"
                          >
                            <span className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="flex-1 text-xs sm:text-sm text-gray-800 break-words">
                              <InlineContent text={text} />
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveOrderingItem(currentQuestion.id, idx, 'up')}
                                className="min-w-[36px] min-h-[36px] p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex items-center justify-center focus-visible:ring-2 focus-visible:ring-blue-500"
                                title="Move Up"
                                aria-label="Move Up"
                              >
                                <ArrowUp className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === currentSeq.length - 1}
                                onClick={() => moveOrderingItem(currentQuestion.id, idx, 'down')}
                                className="min-w-[36px] min-h-[36px] p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex items-center justify-center focus-visible:ring-2 focus-visible:ring-blue-500"
                                title="Move Down"
                                aria-label="Move Down"
                              >
                                <ArrowDown className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}

              {/* Type 8: Practical Coding Challenge (HTML/CSS with Sandboxed Preview or C Code Editor) */}
              {currentQuestion.type === 'practical' && (() => {
                const isCPractical =
                  currentQuestion.codeLanguage === 'c' || currentQuestion.domain === 'c';

                if (isCPractical) {
                  return (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#05192F] text-white font-mono">
                            main.c
                          </span>
                          <span className="text-xs text-gray-500">
                            C Programming Source Code
                          </span>
                        </div>
                        <span className="text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md">
                          Saved automatically &bull; Reviewed by instructor
                        </span>
                      </div>

                      <div className="grid md:grid-cols-3 gap-4">
                        <div className="md:col-span-2 flex flex-col border border-gray-300 rounded-xl overflow-hidden bg-gray-900">
                          <div className="px-3 py-1.5 bg-gray-800 text-[11px] font-mono text-gray-300 flex items-center justify-between">
                            <span>C Code Editor (main.c)</span>
                            <span className="text-gray-400">ISO C / stdio.h</span>
                          </div>
                          <textarea
                            aria-label="C Code Editor (main.c)"
                            spellCheck={false}
                            className="w-full h-72 p-3 bg-gray-900 text-gray-100 font-mono text-xs leading-relaxed focus:outline-none focus:ring-1 focus:ring-blue-400 resize-y"
                            value={currentPracticalCode.html}
                            onChange={(e) => handlePracticalChange('html', e.target.value)}
                            placeholder="Write your C program here (include #include <stdio.h> and int main())..."
                          />
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3 text-xs text-slate-700">
                          <div className="font-bold text-slate-900 text-sm">Submission Guidelines</div>
                          <p className="leading-relaxed">
                            Write your complete C program inside the editor. Your code is autosaved to your attempt automatically.
                          </p>
                          <p className="leading-relaxed text-slate-600">
                            Use the <strong>Run Code</strong> console below to compile and test your program (including <code className="font-mono">scanf</code> standard input) inside an isolated browser sandbox. Final grading remains manual by the instructor against the rubric criteria.
                          </p>
                          {currentQuestion.practicalCriteria && currentQuestion.practicalCriteria.length > 0 && (
                            <div className="pt-2 border-t border-slate-200 space-y-1.5">
                              <div className="font-semibold text-slate-800">Marking Criteria</div>
                              <ul className="space-y-1">
                                {currentQuestion.practicalCriteria.map((crit) => (
                                  <li key={crit.id} className="flex items-start justify-between gap-2 text-[11px]">
                                    <span className="text-slate-600">{crit.description}</span>
                                    <span className="font-mono font-semibold text-slate-800 shrink-0">
                                      {crit.marks}m
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>

                      <CCodeRunner
                        code={currentPracticalCode.html}
                        questionId={currentQuestion.id}
                      />
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    {/* Editor Tabs & Preview Refresh */}
                    <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPracticalTab('html')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${practicalTab === 'html'
                            ? 'bg-[#05192F] text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                        >
                          HTML
                        </button>
                        <button
                          type="button"
                          onClick={() => setPracticalTab('css')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${practicalTab === 'css'
                            ? 'bg-[#05192F] text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                        >
                          CSS
                        </button>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="gap-1.5 text-xs h-8"
                        onClick={() => setPreviewRefreshCounter((prev) => prev + 1)}
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Refresh Preview
                      </Button>
                    </div>

                    {/* Split Editor and Preview Grid */}
                    <div className="grid md:grid-cols-2 gap-4">
                      {/* Code Editor Panel */}
                      <div className="flex flex-col border border-gray-300 rounded-xl overflow-hidden bg-gray-900">
                        <div className="px-3 py-1.5 bg-gray-800 text-[11px] font-mono text-gray-300 flex items-center justify-between">
                          <span>{practicalTab.toUpperCase()} Editor</span>
                        </div>
                        <textarea
                          aria-label={`${practicalTab.toUpperCase()} Code Editor`}
                          spellCheck={false}
                          className="w-full h-64 p-3 bg-gray-900 text-gray-100 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-blue-400 resize-y"
                          value={practicalTab === 'html' ? currentPracticalCode.html : currentPracticalCode.css}
                          onChange={(e) => handlePracticalChange(practicalTab, e.target.value)}
                          placeholder={`Write your ${practicalTab.toUpperCase()} code here...`}
                        />
                      </div>

                      {/* Sandboxed Live Preview Panel */}
                      <LiveCodePreview
                        key={currentQuestion.id}
                        html={currentPracticalCode.html}
                        css={currentPracticalCode.css}
                        previewKey={currentQuestion.id}
                        refreshTrigger={previewRefreshCounter}
                        title="Code Preview"
                        headerLabel="Browser Preview (Isolated Sandbox)"
                        heightClassName="h-64"
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Type 9: Descriptive Written Response (Minimal Focused UX) */}
              {currentQuestion.type === 'descriptive' && (() => {
                const descriptiveText =
                  typeof answers[currentQuestion.id] === 'string'
                    ? (answers[currentQuestion.id] as string)
                    : '';
                const maxChars =
                  typeof currentQuestion.maxCharacters === 'number' &&
                  currentQuestion.maxCharacters > 0
                    ? currentQuestion.maxCharacters
                    : undefined;
                const isAtCharLimit = Boolean(maxChars && descriptiveText.length >= maxChars);
                const isExpandedQuestion = currentQuestion.marks >= 10;

                return (
                  <div className="space-y-4">
                    {currentQuestion.instructions && currentQuestion.instructions.length > 0 && (
                      <div className="rounded-xl bg-blue-50/70 border border-blue-200 px-4 py-3 space-y-1 text-xs text-blue-950">
                        <div className="font-bold text-blue-900 uppercase tracking-wider text-[11px]">
                          Answer Guidance
                        </div>
                        <ul className="list-disc list-inside space-y-1 text-blue-900/90 leading-relaxed">
                          {currentQuestion.instructions.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="space-y-2">
                      <label
                        htmlFor={`descriptive-${currentQuestion.id}`}
                        className="block text-xs font-bold text-gray-700 uppercase tracking-wider"
                      >
                        Your Written Response
                      </label>
                      <textarea
                        id={`descriptive-${currentQuestion.id}`}
                        aria-label="Descriptive Written Response"
                        rows={isExpandedQuestion ? 9 : 6}
                        maxLength={maxChars}
                        disabled={Boolean(liveSession && !liveSession.canEditAnswers)}
                        value={descriptiveText}
                        onChange={(e) => {
                          const rawVal = e.target.value;
                          const cappedVal =
                            maxChars && rawVal.length > maxChars
                              ? rawVal.slice(0, maxChars)
                              : rawVal;
                          void saveAnswer(currentQuestion.id, cappedVal, undefined, {
                            debounceMs: 300,
                          });
                        }}
                        placeholder={
                          currentQuestion.responsePlaceholder || 'Write your response here...'
                        }
                        className={`w-full ${
                          isExpandedQuestion ? 'min-h-[215px]' : 'min-h-[155px]'
                        } p-3.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-y disabled:bg-gray-100 disabled:cursor-not-allowed`}
                      />
                      {(currentQuestion.suggestedWords || isAtCharLimit) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
                          {currentQuestion.suggestedWords && (
                            <span>Suggested guide: around {currentQuestion.suggestedWords} words.</span>
                          )}
                          {isAtCharLimit && maxChars && (
                            <span role="status" className="text-amber-700 font-medium">
                              Maximum limit of {maxChars} characters reached.
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </Card>

          {/* Navigation Controls */}
          <div className="flex items-center justify-between pt-2">
            <Button
              variant="outline"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              className="gap-1.5 text-sm"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </Button>

            {currentIndex < totalQuestions - 1 ? (
              <Button
                onClick={() => setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
                className="gap-1.5 text-sm bg-[#FF5800] hover:bg-[#e04d00] text-white"
              >
                Next <ChevronRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                variant="destructive"
                onClick={() => setShowConfirmModal(true)}
                className="gap-1.5 text-sm font-semibold"
              >
                Review &amp; Submit <Send className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </main>
      </div>

      {/* Confirmation Dialog Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="max-w-md w-full shadow-2xl animate-in fade-in-50 zoom-in-95">
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">Submit Examination?</h3>
                  <p className="text-xs text-gray-500">Please review your submission summary.</p>
                </div>
              </div>

              {/* Summary Stats */}
              <div className="grid grid-cols-3 gap-2 py-3 px-3.5 bg-gray-50 rounded-lg text-center text-xs">
                <div>
                  <span className="text-gray-500 block">Answered</span>
                  <span className="text-base font-bold text-green-700">{answeredCount}</span>
                </div>
                <div>
                  <span className="text-gray-500 block">Unanswered</span>
                  <span className="text-base font-bold text-gray-800">{unansweredCount}</span>
                </div>
                <div>
                  <span className="text-gray-500 block">Marked Review</span>
                  <span className="text-base font-bold text-amber-700">{reviewCount}</span>
                </div>
              </div>

              {unansweredCount > 0 && (
                <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded border border-amber-200">
                  You still have {unansweredCount} unanswered {unansweredCount === 1 ? 'question' : 'questions'}. Are you sure you want to finalize your submission?
                </p>
              )}

              {errorMsg && (
                <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded border border-red-200">
                  {errorMsg}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setShowConfirmModal(false)}
                >
                  Return to Questions
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  isLoading={isSubmitting}
                  onClick={submitFinalExam}
                >
                  Yes, Submit Now
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
