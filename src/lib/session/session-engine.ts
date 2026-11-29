import type {
  ConnectionStatus,
  Exam,
  ExamAvailability,
  ExamFocusModeConfig,
  ExamSubmission,
  PausePolicy,
  SessionStatus,
} from '@/types/exam';

export const DEFAULT_HEARTBEAT_INTERVAL_SECONDS = 25;
export const DEFAULT_STALE_THRESHOLD_SECONDS = 65;
export const VIOLATION_DEDUP_WINDOW_MS = 2500;
export const SAVE_GRACE_PERIOD_MS = 30_000;

export const DEFAULT_FOCUS_MODE_CONFIG: ExamFocusModeConfig = {
  enabled: true,
  requireFullscreen: true,
  violationPolicy: 'warn_and_flag',
  allowReentry: true,
  maxWarningsBeforeFlag: 2,
};

export const TERMINAL_SESSION_STATUSES: ReadonlySet<SessionStatus> = new Set([
  'submitted',
  'force_submitted',
  'expired',
  'disqualified',
]);

export const ALLOWED_SESSION_TRANSITIONS: Record<SessionStatus, ReadonlySet<SessionStatus>> = {
  waiting: new Set(['waiting', 'active', 'paused', 'suspended', 'submitted', 'force_submitted', 'expired', 'disqualified']),
  active: new Set(['active', 'paused', 'disconnected', 'suspended', 'submitted', 'force_submitted', 'expired', 'disqualified']),
  disconnected: new Set(['active', 'disconnected', 'paused', 'suspended', 'submitted', 'force_submitted', 'expired', 'disqualified']),
  paused: new Set(['active', 'paused', 'suspended', 'force_submitted', 'expired', 'disqualified']),
  suspended: new Set(['active', 'suspended', 'paused', 'force_submitted', 'disqualified']),
  submitted: new Set(),
  force_submitted: new Set(),
  expired: new Set(),
  disqualified: new Set(),
};

export function isTerminalSessionStatus(status: SessionStatus | undefined): boolean {
  return status !== undefined && TERMINAL_SESSION_STATUSES.has(status);
}

export function canTransitionSessionStatus(from: SessionStatus, to: SessionStatus): boolean {
  const allowed = ALLOWED_SESSION_TRANSITIONS[from];
  return allowed ? allowed.has(to) : false;
}

export function assertValidSessionTransition(
  from: SessionStatus,
  to: SessionStatus,
  actionDescription: string
): void {
  if (!canTransitionSessionStatus(from, to)) {
    throw new Error(
      `Invalid session transition (${from} -> ${to}) while attempting to ${actionDescription}.`
    );
  }
}

export interface NormalizedExamSessionConfig {
  accessEnabled: boolean;
  isPaused: boolean;
  pausedAt?: string;
  totalPausedMs: number;
  pausePolicy: PausePolicy;
  globalExtensionMinutes: number;
  heartbeatIntervalSeconds: number;
  staleThresholdSeconds: number;
  focusMode: ExamFocusModeConfig;
}

export function normalizeExamSessionConfig(exam: Exam): NormalizedExamSessionConfig {
  return {
    accessEnabled: exam.accessEnabled !== false,
    isPaused: Boolean(exam.isPaused),
    pausedAt: exam.pausedAt,
    totalPausedMs: exam.totalPausedMs ?? 0,
    pausePolicy: exam.pausePolicy ?? 'freeze_timer',
    globalExtensionMinutes: exam.globalExtensionMinutes ?? 0,
    heartbeatIntervalSeconds: Math.max(10, exam.heartbeatIntervalSeconds ?? DEFAULT_HEARTBEAT_INTERVAL_SECONDS),
    staleThresholdSeconds: Math.max(20, exam.staleThresholdSeconds ?? DEFAULT_STALE_THRESHOLD_SECONDS),
    focusMode: {
      enabled: exam.focusMode?.enabled ?? DEFAULT_FOCUS_MODE_CONFIG.enabled,
      requireFullscreen: exam.focusMode?.requireFullscreen ?? DEFAULT_FOCUS_MODE_CONFIG.requireFullscreen,
      violationPolicy: exam.focusMode?.violationPolicy ?? DEFAULT_FOCUS_MODE_CONFIG.violationPolicy,
      allowReentry: exam.focusMode?.allowReentry ?? DEFAULT_FOCUS_MODE_CONFIG.allowReentry,
      maxWarningsBeforeFlag: exam.focusMode?.maxWarningsBeforeFlag ?? DEFAULT_FOCUS_MODE_CONFIG.maxWarningsBeforeFlag,
    },
  };
}

export function checkExamAvailability(exam: Exam | undefined, nowMs = Date.now()): ExamAvailability {
  if (!exam || exam.status !== 'published') {
    return {
      available: false,
      code: 'unpublished',
      reason: 'Examination is not currently published.',
    };
  }

  const config = normalizeExamSessionConfig(exam);
  if (!config.accessEnabled) {
    return {
      available: false,
      code: 'disabled',
      reason: 'New student entry for this examination has been temporarily disabled by the instructor.',
    };
  }

  if (exam.startsAt) {
    const startMs = new Date(exam.startsAt).getTime();
    if (Number.isFinite(startMs) && nowMs < startMs) {
      return {
        available: false,
        code: 'not_started',
        reason: `This examination opens at ${new Date(startMs).toLocaleString()}.`,
      };
    }
  }

  if (exam.endsAt) {
    const endMs = new Date(exam.endsAt).getTime();
    if (Number.isFinite(endMs) && nowMs > endMs) {
      return {
        available: false,
        code: 'window_ended',
        reason: 'The availability window for this examination has closed.',
      };
    }
  }

  return { available: true };
}

export function resolveStoredSessionStatus(sub: ExamSubmission): SessionStatus {
  if (sub.sessionStatus) return sub.sessionStatus;
  if (sub.status === 'submitted' || sub.status === 'evaluated') {
    return 'submitted';
  }
  return sub.lastHeartbeatAt || Object.keys(sub.answers || {}).length > 0 ? 'active' : 'waiting';
}

export interface DerivedSessionSnapshot {
  sessionId: string;
  sessionStatus: SessionStatus;
  connectionStatus: ConnectionStatus;
  effectiveDeadlineAt: string;
  originalDeadlineAt: string;
  remainingSeconds: number;
  isStale: boolean;
  isExpired: boolean;
  examPaused: boolean;
  canEditAnswers: boolean;
  canSubmit: boolean;
  hasSubmitted: boolean;
}

export function computeDerivedSessionState(
  sub: ExamSubmission,
  exam: Exam | undefined,
  nowMs = Date.now()
): DerivedSessionSnapshot {
  const storedStatus = resolveStoredSessionStatus(sub);
  const originalDeadlineAt = sub.originalDeadlineAt || sub.deadlineAt;
  const effectiveDeadlineAt = sub.effectiveDeadlineAt || sub.deadlineAt;
  const effectiveDeadlineMs = new Date(effectiveDeadlineAt).getTime();
  const config = exam ? normalizeExamSessionConfig(exam) : undefined;
  const staleThresholdMs = (config?.staleThresholdSeconds ?? DEFAULT_STALE_THRESHOLD_SECONDS) * 1000;

  if (isTerminalSessionStatus(storedStatus)) {
    return {
      sessionId: sub.sessionId || `sess-${sub.id}`,
      sessionStatus: storedStatus,
      connectionStatus: 'disconnected',
      effectiveDeadlineAt,
      originalDeadlineAt,
      remainingSeconds: 0,
      isStale: false,
      isExpired: storedStatus === 'expired',
      examPaused: false,
      canEditAnswers: false,
      canSubmit: false,
      hasSubmitted: storedStatus === 'submitted' || storedStatus === 'force_submitted' || storedStatus === 'expired',
    };
  }

  // If globally paused by exam configuration and pause policy freezes timers
  const examPaused = Boolean(config?.isPaused);
  const pauseAnchorMs =
    examPaused && config?.pausedAt && config.pausePolicy === 'freeze_timer'
      ? new Date(config.pausedAt).getTime()
      : nowMs;

  const rawRemainingMs = effectiveDeadlineMs - pauseAnchorMs;
  const remainingSeconds = Math.max(0, Math.round(rawRemainingMs / 1000));

  const lastHbMs = sub.lastHeartbeatAt ? new Date(sub.lastHeartbeatAt).getTime() : undefined;
  const isStale =
    storedStatus === 'active' &&
    lastHbMs !== undefined &&
    nowMs - lastHbMs > staleThresholdMs;

  let effectiveStatus: SessionStatus = storedStatus;
  if (storedStatus === 'suspended') {
    effectiveStatus = 'suspended';
  } else if (examPaused) {
    effectiveStatus = 'paused';
  } else if (rawRemainingMs <= 0 && !examPaused) {
    effectiveStatus = 'expired';
  } else if (isStale) {
    effectiveStatus = 'disconnected';
  }

  const connectionStatus: ConnectionStatus =
    effectiveStatus === 'disconnected' || sub.connectionStatus === 'disconnected'
      ? 'disconnected'
      : 'connected';

  const isExpired = effectiveStatus === 'expired';
  const canEditAnswers =
    !examPaused &&
    effectiveStatus !== 'suspended' &&
    effectiveStatus !== 'paused' &&
    !isExpired;
  const canSubmit = !examPaused && effectiveStatus !== 'suspended';

  return {
    sessionId: sub.sessionId || `sess-${sub.id}`,
    sessionStatus: effectiveStatus,
    connectionStatus,
    effectiveDeadlineAt,
    originalDeadlineAt,
    remainingSeconds,
    isStale,
    isExpired,
    examPaused,
    canEditAnswers,
    canSubmit,
    hasSubmitted: false,
  };
}

export function formatSessionStatusLabel(status: SessionStatus): string {
  switch (status) {
    case 'waiting':
      return 'Waiting';
    case 'active':
      return 'Active';
    case 'paused':
      return 'Paused';
    case 'disconnected':
      return 'Disconnected';
    case 'suspended':
      return 'Suspended';
    case 'submitted':
      return 'Submitted';
    case 'force_submitted':
      return 'Force-submitted';
    case 'expired':
      return 'Expired';
    case 'disqualified':
      return 'Disqualified';
    default:
      return status;
  }
}
