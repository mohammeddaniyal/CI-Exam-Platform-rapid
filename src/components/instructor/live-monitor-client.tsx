'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  ConnectionStatus,
  Exam,
  ExamAvailability,
  ExamSubmission,
  SessionEvent,
  SessionStatus,
} from '@/types/exam';
import type { MonitorBatchSessionSummary } from '@/lib/data/repository-types';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  LocalTimestamp,
  SessionStatusBadge,
  formatHeartbeatAge,
  formatRemainingCountdown,
} from '@/components/instructor/session-status-badge';
import { startVisibilityAwarePoller } from '@/lib/session/visibility-polling';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  History,
  Lock,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Unlock,
  Wifi,
  WifiOff,
} from 'lucide-react';

export interface MonitorSessionRow
  extends Omit<
    ExamSubmission,
    | 'accessCodeHash'
    | 'accessCodeSalt'
    | 'answers'
    | 'practicalGrades'
    | 'interventions'
    | 'instructorNotes'
  > {
  sessionId: string;
  examSessionId?: string;
  enrollmentNumber?: string;
  sessionStatus: SessionStatus;
  connectionStatus: ConnectionStatus;
  remainingSeconds: number;
  effectiveDeadlineAt: string;
  originalDeadlineAt: string;
  answeredCount: number;
}

function formatEvaluationStatusBadge(
  status: ExamSubmission['evaluationStatus']
): { label: string; className: string } {
  switch (status) {
    case 'published':
      return {
        label: 'Published',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'ready_to_publish':
      return {
        label: 'Ready to Publish',
        className: 'bg-sky-50 text-sky-700 border-sky-200',
      };
    case 'needs_manual_review':
    case 'pending_review':
    case 'under_review':
      return {
        label: 'Needs Review',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'auto_graded':
    case 'finalized':
      return {
        label: 'Evaluated',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'in_progress':
    default:
      return {
        label: 'In Progress',
        className: 'bg-slate-50 text-slate-700 border-slate-200',
      };
  }
}

export interface MonitorOverview {
  totalRegistered: number;
  startedCount: number;
  waitingCount: number;
  activeCount: number;
  pausedCount: number;
  disconnectedCount: number;
  suspendedCount: number;
  submittedCount: number;
  expiredCount: number;
  disqualifiedCount: number;
  withViolationsCount: number;
}

export interface MonitorPayload {
  exam: Exam;
  config: {
    accessEnabled: boolean;
    isPaused: boolean;
    pausePolicy: string;
    heartbeatIntervalSeconds: number;
    staleThresholdSeconds: number;
    focusMode: {
      enabled: boolean;
      requireFullscreen: boolean;
      violationPolicy: string;
    };
  };
  availability: ExamAvailability;
  overview: MonitorOverview;
  sessions: MonitorSessionRow[];
  recentEvents: SessionEvent[];
  examSessions?: MonitorBatchSessionSummary[];
  selectedSession?: MonitorBatchSessionSummary | null;
}

function describeEvent(ev: SessionEvent): string {
  const meta = ev.metadata || {};
  switch (ev.type) {
    case 'student_entered':
      return 'Entered examination instructions page';
    case 'rules_acknowledged':
      return 'Acknowledged Focus Mode rules';
    case 'exam_started':
      return 'Started examination attempt';
    case 'fullscreen_entered':
      return 'Entered fullscreen workspace';
    case 'fullscreen_exited':
      return 'Exited fullscreen mode';
    case 'tab_hidden':
      if (meta.trigger === 'window_blur') {
        return 'Window focus lost (switched away or minimized)';
      }
      if (meta.trigger === 'visibility_hidden') {
        return 'Switched browser tab / minimized window';
      }
      return 'Switched tab / hid examination window';
    case 'tab_visible':
      if (meta.trigger === 'window_focus') {
        return 'Window focus restored';
      }
      return 'Returned to examination window';
    case 'navigation_attempt':
      return `Blocked browser navigation attempt (${String(meta.trigger || 'history/shortcut')})`;
    case 'duplicate_tab_detected':
      return 'Attempted or reclaimed session from another tab';
    case 'connection_lost':
      return 'Connection marked disconnected (stale heartbeat)';
    case 'connection_restored':
      return 'Student heartbeat reconnected';
    case 'instructor_paused_exam':
      return `Instructor paused examination globally${meta.reason ? `: ${String(meta.reason)}` : ''}`;
    case 'instructor_resumed_exam':
      return `Instructor resumed examination globally${meta.reason ? `: ${String(meta.reason)}` : ''}`;
    case 'instructor_extended_time':
      return `Extended time +${meta.additionalMinutes ?? '?'}m${meta.reason ? ` (${String(meta.reason)})` : ''}`;
    case 'instructor_suspended_session':
      return `Suspended student session${meta.reason ? `: ${String(meta.reason)}` : ''}`;
    case 'instructor_resumed_session':
      return `Resumed student session${meta.reason ? `: ${String(meta.reason)}` : ''}`;
    case 'instructor_force_submitted':
      return `Force-submitted attempt${meta.reason ? `: ${String(meta.reason)}` : ''}`;
    case 'instructor_disqualified':
      return `Disqualified attempt${meta.reason ? `: ${String(meta.reason)}` : ''}`;
    case 'instructor_updated_exam_config':
      return 'Updated examination configuration';
    case 'instructor_added_note':
      return 'Added private instructor session note';
    case 'student_submitted':
      return 'Student submitted examination';
    case 'auto_submitted_violation':
      return 'Auto-submitted due to Focus Mode violation threshold';
    case 'exam_expired':
      return 'Timer elapsed — attempt finalized as expired';
    default:
      return ev.type;
  }
}

export function LiveMonitorClient({
  examId,
  initialData,
  initialFetchedAtMs,
  initialError = null,
  initialSessionId = '',
}: {
  examId: string;
  initialData: MonitorPayload | null;
  initialFetchedAtMs: number;
  initialError?: string | null;
  initialSessionId?: string;
}) {
  const router = useRouter();

  const [data, setData] = useState<MonitorPayload | null>(initialData);
  const [selectedSessionId, setSelectedSessionId] = useState<string>(initialSessionId);
  const [fetchedAtMs, setFetchedAtMs] = useState<number>(initialFetchedAtMs);
  const [nowMs, setNowMs] = useState<number>(initialFetchedAtMs);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [globalReason, setGlobalReason] = useState('');
  const [globalMinutes, setGlobalMinutes] = useState(10);
  const [isActing, setIsActing] = useState(false);
  const inFlightRefreshRef = React.useRef<Promise<void> | null>(null);

  const loadMonitorForSession = useCallback(
    (targetSessionId: string, manual = false) => {
      if (inFlightRefreshRef.current && !manual) {
        return inFlightRefreshRef.current;
      }

      if (manual) setIsRefreshing(true);

      const query = targetSessionId
        ? `?sessionId=${encodeURIComponent(targetSessionId)}`
        : '';

      const requestPromise = (async () => {
        try {
          const res = await fetch(`/api/exams/${examId}/monitor${query}`, {
            cache: 'no-store',
          });
          if (res.status === 401) {
            router.push(
              `/instructor/login?next=${encodeURIComponent(`/instructor/exams/${examId}/monitor${query}`)}`
            );
            return;
          }
          const payload = await res.json();
          if (!res.ok) {
            throw new Error(payload.error || 'Failed to load live monitor.');
          }
          const ts = Date.now();
          setData(payload);
          setFetchedAtMs(ts);
          setNowMs(ts);
          setErrorMessage(null);
        } catch (err: unknown) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to refresh live monitor.'
          );
        } finally {
          setIsRefreshing(false);
          inFlightRefreshRef.current = null;
        }
      })();

      inFlightRefreshRef.current = requestPromise;
      return requestPromise;
    },
    [examId, router]
  );

  const loadMonitor = useCallback(
    (manual = false) => loadMonitorForSession(selectedSessionId, manual),
    [loadMonitorForSession, selectedSessionId]
  );

  const handleBatchSessionChange = (nextSessionId: string) => {
    setSelectedSessionId(nextSessionId);
    const nextUrl = nextSessionId
      ? `/instructor/exams/${examId}/monitor?sessionId=${encodeURIComponent(nextSessionId)}`
      : `/instructor/exams/${examId}/monitor`;
    router.replace(nextUrl);
    void loadMonitorForSession(nextSessionId, true);
  };

  useEffect(() => {
    if (!autoRefresh) return;
    return startVisibilityAwarePoller({
      intervalMs: 10_000,
      onPoll: () => loadMonitor(false),
    });
  }, [autoRefresh, loadMonitor]);

  useEffect(() => {
    const tick = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  const runGlobalControl = async (
    body: Record<string, unknown>,
    successMsg: string
  ) => {
    setIsActing(true);
    setActionBanner(null);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/exams/${examId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || 'Failed to apply global examination control.');
      }
      setGlobalReason('');
      setActionBanner(successMsg);
      await loadMonitor(true);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setIsActing(false);
    }
  };

  const filteredSessions = useMemo(() => {
    if (!data?.sessions) return [];
    return data.sessions.filter((s) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        s.studentName.toLowerCase().includes(q) ||
        s.studentReference.toLowerCase().includes(q) ||
        s.sessionId.toLowerCase().includes(q) ||
        (s.enrollmentNumber ?? '').toLowerCase().includes(q) ||
        (s.studentId ?? '').toLowerCase().includes(q);
      if (!matchesQuery) return false;
      if (statusFilter === 'all') return true;
      if (statusFilter === 'violations') return (s.violationCount ?? 0) > 0;
      return s.sessionStatus === statusFilter;
    });
  }, [data?.sessions, searchQuery, statusFilter]);

  if (!data) {
    return (
      <div className="py-16 text-center space-y-3">
        <p className="text-sm text-gray-600">{errorMessage || 'Examination not found.'}</p>
        <Link href="/instructor/exams">
          <Button variant="outline" size="sm">Back to Examinations</Button>
        </Link>
      </div>
    );
  }

  const { exam, config, overview, recentEvents } = data;
  const elapsedSinceFetchSec = Math.max(0, Math.floor((nowMs - fetchedAtMs) / 1000));
  const examQuestionCount =
    exam.id === 'exam-bca-internship-final-v1'
      ? 44
      : exam.sections
      ? exam.sections.reduce((acc, sec) => acc + sec.questionIds.length, 0)
      : exam.questionIds?.length ?? 0;

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link href="/instructor/monitor">
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs px-2 h-7 text-gray-600">
                <ArrowLeft className="w-3.5 h-3.5" /> Monitor Hub
              </Button>
            </Link>
            {data.selectedSession && (
              <>
                <span className="text-xs text-gray-300">/</span>
                <Link
                  href={`/instructor/sessions/${data.selectedSession.id}`}
                  className="text-xs font-medium text-[#005075] hover:underline"
                >
                  {data.selectedSession.title || data.selectedSession.id}
                </Link>
              </>
            )}
            <span className="text-xs text-gray-300">/</span>
            <span className="text-xs font-medium text-gray-500">Live Session Monitor</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <h1 className="text-2xl font-bold text-gray-900">{exam.title}</h1>
            <Badge variant={exam.status === 'published' ? 'success' : exam.status === 'closed' ? 'error' : 'warning'}>
              {exam.status.toUpperCase()}
            </Badge>
            {config.isPaused && <Badge variant="warning">EXAM PAUSED</Badge>}
            {!config.accessEnabled && <Badge variant="error">NEW ENTRY CLOSED</Badge>}
          </div>
          <p className="text-xs text-gray-500">
            Duration: {exam.durationMinutes}m &bull; {examQuestionCount} Questions &bull; Heartbeat every{' '}
            {config.heartbeatIntervalSeconds}s (stale &gt; {config.staleThresholdSeconds}s) &bull; Last synced{' '}
            <LocalTimestamp iso={new Date(fetchedAtMs).toISOString()} />
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAutoRefresh((v) => !v)}
            className="gap-1.5 text-xs"
          >
            <Activity className={`w-3.5 h-3.5 ${autoRefresh ? 'text-emerald-600 animate-pulse' : 'text-gray-400'}`} />
            {autoRefresh ? 'Auto-Refresh: On (10s polling)' : 'Auto-Refresh: Off'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadMonitor(true)}
            disabled={isRefreshing}
            className="gap-1.5 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Link href={`/instructor/exams/${examId}/settings`}>
            <Button size="sm" variant="outline" className="gap-1.5 text-xs">
              <Settings className="w-3.5 h-3.5" /> Configure
            </Button>
          </Link>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {actionBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{actionBanner}</span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        <Card className="p-3 border-gray-200">
          <div className="text-[11px] text-gray-500 font-medium">Registered</div>
          <div className="text-xl font-bold text-gray-900 mt-0.5">{overview.totalRegistered}</div>
        </Card>
        <Card className="p-3 border-gray-200">
          <div className="text-[11px] text-gray-500 font-medium">Started</div>
          <div className="text-xl font-bold text-[#05192F] mt-0.5">{overview.startedCount}</div>
        </Card>
        <Card className="p-3 border-emerald-200 bg-emerald-50/40">
          <div className="text-[11px] text-emerald-800 font-medium">Active</div>
          <div className="text-xl font-bold text-emerald-700 mt-0.5">{overview.activeCount}</div>
        </Card>
        <Card className="p-3 border-rose-200 bg-rose-50/40">
          <div className="text-[11px] text-rose-800 font-medium">Disconnected</div>
          <div className="text-xl font-bold text-rose-700 mt-0.5">{overview.disconnectedCount}</div>
        </Card>
        <Card className="p-3 border-amber-200 bg-amber-50/40">
          <div className="text-[11px] text-amber-800 font-medium">Paused / Susp.</div>
          <div className="text-xl font-bold text-amber-800 mt-0.5">
            {overview.pausedCount + overview.suspendedCount}
          </div>
        </Card>
        <Card className="p-3 border-slate-200 bg-slate-50/60">
          <div className="text-[11px] text-slate-600 font-medium">Submitted</div>
          <div className="text-xl font-bold text-[#005075] mt-0.5">{overview.submittedCount}</div>
        </Card>
        <Card className="p-3 border-gray-200">
          <div className="text-[11px] text-gray-500 font-medium">Exp. / Disq.</div>
          <div className="text-xl font-bold text-gray-800 mt-0.5">
            {overview.expiredCount + overview.disqualifiedCount}
          </div>
        </Card>
        <Card className={`p-3 ${overview.withViolationsCount > 0 ? 'border-orange-300 bg-orange-50/60' : 'border-gray-200'}`}>
          <div className="text-[11px] text-orange-800 font-medium">With Violations</div>
          <div className="text-xl font-bold text-[#FF5800] mt-0.5">{overview.withViolationsCount}</div>
        </Card>
      </div>

      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {config.isPaused ? (
              <Button
                size="sm"
                disabled={isActing}
                onClick={() =>
                  runGlobalControl(
                    {
                      action: 'resume',
                      reason: globalReason.trim() || 'Resumed examination from Live Monitor',
                    },
                    'Examination resumed for all waiting, paused, and active sessions.'
                  )
                }
                className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <PlayCircle className="w-4 h-4" /> Resume Examination
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={isActing || exam.status === 'closed'}
                onClick={() =>
                  runGlobalControl(
                    {
                      action: 'pause',
                      reason: globalReason.trim() || 'Paused examination from Live Monitor',
                    },
                    'Examination paused globally. Active candidates see the Pause screen immediately.'
                  )
                }
                className="gap-1.5 text-xs border-amber-300 text-amber-800 hover:bg-amber-50"
              >
                <PauseCircle className="w-4 h-4" /> Pause Examination
              </Button>
            )}

            <Button
              size="sm"
              variant="outline"
              disabled={isActing || exam.status === 'closed'}
              onClick={() =>
                runGlobalControl(
                  {
                    action: 'update_settings',
                    settings: { accessEnabled: !config.accessEnabled },
                  },
                  config.accessEnabled
                    ? 'New student entry disabled. Existing active sessions continue unaffected.'
                    : 'New student entry enabled.'
                )
              }
              className="gap-1.5 text-xs"
            >
              {config.accessEnabled ? (
                <>
                  <Lock className="w-3.5 h-3.5 text-amber-700" /> Disable New Entry
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5 text-emerald-700" /> Enable New Entry
                </>
              )}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={globalReason}
              onChange={(e) => setGlobalReason(e.target.value)}
              placeholder="Optional reason for audit log..."
              className="text-xs border border-gray-300 rounded-lg px-2.5 py-1.5 w-52"
            />
            <input
              type="number"
              min={1}
              max={180}
              value={globalMinutes}
              onChange={(e) => setGlobalMinutes(Number(e.target.value))}
              className="w-16 text-xs border border-gray-300 rounded-lg px-2 py-1.5 font-mono"
            />
            <Button
              size="sm"
              disabled={isActing}
              onClick={() =>
                runGlobalControl(
                  {
                    action: 'extend_global_time',
                    additionalMinutes: globalMinutes,
                    reason: globalReason.trim() || `Global +${globalMinutes}m extension from Live Monitor`,
                  },
                  `Added +${globalMinutes} minute(s) to all non-terminal sessions.`
                )
              }
              className="gap-1.5 text-xs bg-[#005075] hover:bg-[#003b57] text-white"
            >
              <PlusCircle className="w-3.5 h-3.5" /> Extend Global Time
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {data.selectedSession && (
          <div className="rounded-xl border border-[#005075]/20 bg-[#005075]/[0.04] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs text-gray-700 space-y-0.5">
              <div className="font-semibold text-[#005075] flex flex-wrap items-center gap-2">
                <span>Batch Session: {data.selectedSession.title || data.selectedSession.id}</span>
                <span className="font-mono bg-white border border-[#005075]/20 px-1.5 py-0.5 rounded text-[11px]">
                  {data.selectedSession.id}
                </span>
                <Badge variant={data.selectedSession.status === 'active' ? 'success' : data.selectedSession.status === 'closed' ? 'error' : 'warning'}>
                  {data.selectedSession.status.toUpperCase()}
                </Badge>
                {data.selectedSession.isDemo && <Badge variant="warning">DEMO SESSION</Badge>}
              </div>
              <div className="text-gray-600">
                Instructor:{' '}
                <span className="font-medium text-gray-900">
                  {data.selectedSession.instructorName || data.selectedSession.instructorId}
                </span>{' '}
                &bull; {data.selectedSession.durationMinutes}m
              </div>
            </div>
            <Link href={`/instructor/sessions/${data.selectedSession.id}`}>
              <Button variant="outline" size="sm" className="text-xs h-8">
                Open Session Roster
              </Button>
            </Link>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by name, enrollment no., or CI reference..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#005075]/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data.examSessions && data.examSessions.length > 0 && (
              <select
                value={selectedSessionId}
                onChange={(e) => handleBatchSessionChange(e.target.value)}
                aria-label="Filter by batch exam session"
                className="text-xs border border-gray-200 rounded-lg px-3 py-1.5 bg-white text-gray-700 max-w-xs"
              >
                <option value="">All Batch Sessions ({data.examSessions.length})</option>
                {data.examSessions.map((bs) => (
                  <option key={bs.id} value={bs.id}>
                    {bs.title || bs.id} ({bs.instructorName || bs.instructorId} • {bs.status})
                  </option>
                ))}
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter sessions by status"
              className="text-xs border border-gray-200 rounded-lg px-3 py-1.5 bg-white text-gray-700"
            >
            <option value="all">All Session States ({data.sessions.length})</option>
            <option value="active">Active ({overview.activeCount})</option>
            <option value="disconnected">Disconnected ({overview.disconnectedCount})</option>
            <option value="waiting">Waiting ({overview.waitingCount})</option>
            <option value="paused">Paused ({overview.pausedCount})</option>
            <option value="suspended">Suspended ({overview.suspendedCount})</option>
            <option value="submitted">Submitted</option>
            <option value="force_submitted">Force-submitted</option>
            <option value="expired">Expired ({overview.expiredCount})</option>
            <option value="disqualified">Disqualified ({overview.disqualifiedCount})</option>
            <option value="violations">Flagged / Violations ({overview.withViolationsCount})</option>
          </select>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
          {filteredSessions.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-500">
              No matching student examination sessions found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Student &amp; Reference</th>
                    <th className="py-3 px-3">Session Status</th>
                    <th className="py-3 px-3 text-center">Progress</th>
                    <th className="py-3 px-3">Started &amp; Time Remaining</th>
                    <th className="py-3 px-3">Heartbeat</th>
                    <th className="py-3 px-3 text-center">Violations</th>
                    <th className="py-3 px-4 text-right">Session Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredSessions.map((session) => {
                    const shouldTickLocally =
                      (session.sessionStatus === 'active' || session.sessionStatus === 'disconnected' || session.sessionStatus === 'waiting') &&
                      !config.isPaused;
                    const displayRemaining = shouldTickLocally
                      ? Math.max(0, session.remainingSeconds - elapsedSinceFetchSec)
                      : session.remainingSeconds;
                    const isExtended =
                      session.effectiveDeadlineAt &&
                      session.originalDeadlineAt &&
                      session.effectiveDeadlineAt !== session.originalDeadlineAt;
                    const violations = session.violationCount ?? 0;

                    const evalBadge = formatEvaluationStatusBadge(session.evaluationStatus);

                    return (
                      <tr key={session.id} className="hover:bg-gray-50/75 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-gray-900 text-sm">{session.studentName}</div>
                          <div className="font-mono text-[11px] text-[#005075] font-medium">
                            {session.studentReference}
                            {session.enrollmentNumber ? (
                              <span className="text-gray-600 ml-2">• Reg: {session.enrollmentNumber}</span>
                            ) : null}
                          </div>
                          <div className="text-[10px] font-mono text-gray-400">{session.sessionId}</div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex flex-col items-start gap-1">
                            <SessionStatusBadge status={session.sessionStatus} />
                            {session.sessionStatus === 'waiting' && (
                              <span className="text-[10px] text-amber-700">
                                Rules checked-in — waiting to begin
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center text-[10px] font-medium px-1.5 py-0.5 rounded border ${evalBadge.className}`}
                            >
                              {evalBadge.label}
                            </span>
                            {session.flaggedForReview && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#FF5800] bg-orange-50 px-1.5 py-0.5 rounded border border-orange-200">
                                <ShieldAlert className="w-3 h-3" /> Flagged
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-center">
                          <span className="font-bold text-gray-900">{session.answeredCount}</span>
                          <span className="text-gray-400"> / {examQuestionCount}</span>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1 font-mono font-bold text-gray-900">
                            <Clock className="w-3.5 h-3.5 text-gray-400" />
                            {['submitted', 'force_submitted', 'expired', 'disqualified'].includes(session.sessionStatus)
                              ? '00:00'
                              : formatRemainingCountdown(displayRemaining)}
                            {session.sessionStatus === 'paused' && (
                              <span className="text-[10px] font-sans font-normal text-amber-700 ml-1">(frozen)</span>
                            )}
                          </div>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            Started: <LocalTimestamp iso={session.startedAt} />
                          </div>
                          {isExtended && (
                            <div className="text-[10px] text-[#005075] font-medium">
                              Extended deadline active
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            {session.connectionStatus === 'connected' ? (
                              <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <WifiOff className="w-3.5 h-3.5 text-rose-600" />
                            )}
                            <span
                              className={
                                session.connectionStatus === 'connected'
                                  ? 'text-emerald-700 font-medium'
                                  : 'text-rose-700 font-medium'
                              }
                            >
                              {session.connectionStatus === 'connected' ? 'Connected' : 'Disconnected'}
                            </span>
                          </div>
                          <div className="text-[11px] text-gray-400 mt-0.5">
                            Heartbeat: {formatHeartbeatAge(session.lastHeartbeatAt, nowMs)}
                          </div>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            Last activity: {session.lastActivityAt ? formatHeartbeatAge(session.lastActivityAt, nowMs) : '—'}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-center">
                          {violations > 0 ? (
                            <span className="inline-flex items-center justify-center min-w-6 px-2 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-900 border border-orange-300">
                              {violations}
                            </span>
                          ) : (
                            <span className="text-gray-400 font-mono">0</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <Link href={`/instructor/submissions/${session.id}`} prefetch={false}>
                            <Button size="sm" variant="outline" className="gap-1.5 text-xs h-8">
                              <Eye className="w-3.5 h-3.5 text-[#005075]" /> Open Session
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <Card className="border-gray-200 shadow-sm">
        <CardHeader className="bg-gray-50/70 border-b border-gray-100 py-3">
          <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <History className="w-4 h-4 text-[#005075]" />
            Recent Examination Activity History ({recentEvents.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Chronological server audit log of session entries, violations, connection changes, and interventions.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {recentEvents.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-500">
              No examination events logged yet.
            </div>
          ) : (
            <div className="divide-y divide-gray-100 max-h-80 overflow-y-auto">
              {recentEvents.map((ev) => (
                <div key={ev.id} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-gray-50/60">
                  <div className="flex items-start sm:items-center gap-2.5">
                    <Badge
                      variant={
                        ev.actor === 'instructor'
                          ? 'brand'
                          : ev.actor === 'system'
                          ? 'navy'
                          : ev.countedAsViolation
                          ? 'error'
                          : 'outline'
                      }
                      className="text-[10px] px-1.5 py-0 uppercase shrink-0"
                    >
                      {ev.actor}
                    </Badge>
                    <div>
                      <span className="font-medium text-gray-900">{describeEvent(ev)}</span>
                      {ev.studentReference && (
                        <span className="ml-2 font-mono text-[11px] text-[#005075]">
                          ({ev.studentReference})
                        </span>
                      )}
                      {ev.countedAsViolation && (
                        <span className="ml-2 text-[10px] font-bold text-orange-700 bg-orange-100 px-1.5 py-0.5 rounded">
                          Violation Counted
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-[11px] text-gray-400 font-mono shrink-0">
                    <LocalTimestamp iso={ev.timestamp} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
