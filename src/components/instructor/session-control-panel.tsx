'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  ConnectionStatus,
  Exam,
  ExamSubmission,
  InstructorSessionNote,
  SessionEvent,
  SessionIntervention,
  SessionStatus,
} from '@/types/exam';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  LocalTimestamp,
  SessionStatusBadge,
  formatHeartbeatAge,
  formatRemainingCountdown,
} from '@/components/instructor/session-status-badge';
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  FileWarning,
  History,
  Lock,
  MessageSquarePlus,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';

export interface SessionSnapshotPayload {
  sessionId: string;
  sessionStatus: SessionStatus;
  connectionStatus: ConnectionStatus;
  effectiveDeadlineAt: string;
  originalDeadlineAt: string;
  remainingSeconds: number;
  isStale?: boolean;
  isExpired?: boolean;
  examPaused: boolean;
  canEditAnswers: boolean;
  canSubmit: boolean;
  hasSubmitted: boolean;
}

export interface SessionControlPanelPayload {
  submission: ExamSubmission;
  exam?: Exam;
  examId?: string;
  snapshot: SessionSnapshotPayload;
  events: SessionEvent[];
  interventions: SessionIntervention[];
  instructorNotes: InstructorSessionNote[];
}

function formatEventLabel(ev: SessionEvent): string {
  const meta = ev.metadata || {};
  switch (ev.type) {
    case 'student_entered':
      return 'Student loaded examination entry screen';
    case 'rules_acknowledged':
      return 'Student acknowledged Focus Mode rules';
    case 'exam_started':
      return 'Student started examination workspace';
    case 'fullscreen_entered':
      return 'Entered fullscreen mode';
    case 'fullscreen_exited':
      return 'Exited fullscreen mode';
    case 'tab_hidden':
      if (meta.trigger === 'window_blur') {
        return 'Window focus lost (switched application or minimized browser)';
      }
      if (meta.trigger === 'visibility_hidden') {
        return 'Switched browser tab / hid examination window';
      }
      return 'Switched away from exam tab / minimized window';
    case 'tab_visible':
      if (meta.trigger === 'window_focus') {
        return 'Window focus restored to examination';
      }
      return 'Returned to exam tab';
    case 'navigation_attempt':
      return `Attempted browser Back/Forward navigation during active exam (${String(meta.trigger || 'history')})`;
    case 'duplicate_tab_detected':
      return 'Session opened or reclaimed in another browser tab';
    case 'connection_lost':
      return 'Heartbeat exceeded stale threshold — marked disconnected';
    case 'connection_restored':
      return 'Student connection restored via heartbeat';
    case 'instructor_extended_time':
      return `Time extended by +${meta.additionalMinutes ?? '?'} min`;
    case 'instructor_paused_exam':
      return 'Examination paused globally';
    case 'instructor_resumed_exam':
      return 'Examination resumed globally';
    case 'instructor_suspended_session':
      return 'Session suspended individually by instructor';
    case 'instructor_resumed_session':
      return 'Session resumed individually by instructor';
    case 'instructor_force_submitted':
      return 'Attempt force-submitted by instructor';
    case 'instructor_disqualified':
      return 'Attempt disqualified by instructor';
    case 'instructor_added_note':
      return 'Instructor added private audit note';
    case 'student_submitted':
      return 'Student submitted attempt';
    case 'auto_submitted_violation':
      return 'Auto-submitted upon repeated Focus Mode violation';
    case 'exam_expired':
      return 'Attempt finalized as expired at deadline';
    default:
      return ev.type;
  }
}

export function SessionControlPanel({
  submissionId,
  initialPayload = null,
  initialFetchedAtMs,
  onSubmissionUpdated,
}: {
  submissionId: string;
  initialPayload?: SessionControlPanelPayload | null;
  initialFetchedAtMs?: number;
  onSubmissionUpdated?: (submission: ExamSubmission) => void;
}) {
  const seedTs = initialFetchedAtMs ?? Date.now();
  const [payload, setPayload] = useState<SessionControlPanelPayload | null>(initialPayload);
  const [fetchedAtMs, setFetchedAtMs] = useState<number>(seedTs);
  const [nowMs, setNowMs] = useState<number>(seedTs);
  const [isLoading, setIsLoading] = useState(!initialPayload);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [extendMinutes, setExtendMinutes] = useState(10);
  const [reason, setReason] = useState('');
  const [confirmForceSubmit, setConfirmForceSubmit] = useState(false);
  const [disqualifyReason, setDisqualifyReason] = useState('');
  const [confirmDisqualify, setConfirmDisqualify] = useState(false);
  const [noteText, setNoteText] = useState('');

  const loadControlData = useCallback(async () => {
    try {
      const res = await fetch(`/api/submissions/${submissionId}/control`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load live session telemetry.');
      }
      const ts = Date.now();
      setPayload(data);
      setFetchedAtMs(ts);
      setNowMs(ts);
      setErrorMsg(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load session control data.');
    } finally {
      setIsLoading(false);
    }
  }, [submissionId]);

  useEffect(() => {
    if (initialPayload) return;
    void loadControlData();
  }, [initialPayload, loadControlData]);

  const currentStatus = payload?.snapshot.sessionStatus;
  const isTerminalState = Boolean(
    currentStatus && ['submitted', 'force_submitted', 'expired', 'disqualified'].includes(currentStatus)
  );

  useEffect(() => {
    if (isTerminalState) return;
    const tick = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(tick);
  }, [isTerminalState]);

  const executeControlAction = async (
    body: Record<string, unknown>,
    messageOnSuccess: string,
    onDone?: () => void
  ) => {
    setIsBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Session control action failed.');
      }
      const ts = Date.now();
      setPayload((prev) =>
        prev
          ? {
              ...prev,
              submission: data.submission,
              snapshot: data.snapshot,
              events: data.events,
              interventions: data.interventions,
              instructorNotes: data.instructorNotes,
            }
          : prev
      );
      setFetchedAtMs(ts);
      setNowMs(ts);
      setSuccessMsg(messageOnSuccess);
      onSubmissionUpdated?.(data.submission);
      onDone?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Session intervention failed.');
    } finally {
      setIsBusy(false);
    }
  };

  if (isLoading) {
    return (
      <Card className="border-gray-200 shadow-sm">
        <CardContent className="p-6 text-xs text-gray-500">
          Loading live session lifecycle, violations, and instructor controls...
        </CardContent>
      </Card>
    );
  }

  if (!payload) {
    return null;
  }

  const { submission, exam, examId: payloadExamId, snapshot, events, interventions, instructorNotes } = payload;
  const resolvedExamId = payloadExamId || exam?.id || submission.examId;
  const elapsedSec = Math.max(0, Math.floor((nowMs - fetchedAtMs) / 1000));
  const shouldTick =
    (snapshot.sessionStatus === 'active' ||
      snapshot.sessionStatus === 'disconnected' ||
      snapshot.sessionStatus === 'waiting') &&
    !snapshot.examPaused;
  const displayRemaining = shouldTick
    ? Math.max(0, snapshot.remainingSeconds - elapsedSec)
    : snapshot.remainingSeconds;

  const isTerminal = ['submitted', 'force_submitted', 'expired', 'disqualified'].includes(
    snapshot.sessionStatus
  );
  const violations = submission.violationCount ?? 0;

  return (
    <div className="space-y-6">
      {/* Live Session State & Individual Interventions */}
      <Card className="border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/80 border-b border-gray-100 py-3.5 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold text-[#05192F] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#FF5800]" />
              <span>Live Session Lifecycle &amp; Instructor Controls</span>
              <SessionStatusBadge status={snapshot.sessionStatus} />
              {submission.flaggedForReview && (
                <Badge variant="brand" className="gap-1 text-[10px]">
                  <ShieldAlert className="w-3 h-3" /> Flagged
                </Badge>
              )}
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Session ID: <code className="font-mono text-gray-700">{snapshot.sessionId}</code> &bull; Violations:{' '}
              <strong className={violations > 0 ? 'text-[#FF5800]' : 'text-gray-800'}>{violations}</strong>
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Link href={`/instructor/exams/${resolvedExamId}/monitor`}>
              <Button size="sm" variant="outline" className="gap-1.5 text-xs">
                <Activity className="w-3.5 h-3.5 text-[#005075]" /> Live Monitor
              </Button>
            </Link>
            <Button
              size="sm"
              variant="outline"
              onClick={loadControlData}
              className="gap-1.5 text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Session Telemetry Grid */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-gray-50 border border-gray-200">
              <span className="text-gray-500 block">Time Remaining</span>
              <span className="font-mono font-bold text-base text-gray-900 mt-0.5 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#005075]" />
                {isTerminal ? '00:00' : formatRemainingCountdown(displayRemaining)}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 border border-gray-200">
              <span className="text-gray-500 block">Connection</span>
              <span className="font-semibold text-gray-900 mt-1 flex items-center gap-1.5">
                {snapshot.connectionStatus === 'connected' ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Connected</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-rose-600" />
                    <span className="text-rose-700">Disconnected</span>
                  </>
                )}
              </span>
              <span className="text-[10px] text-gray-400 block mt-0.5">
                {formatHeartbeatAge(submission.lastHeartbeatAt, nowMs)}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 border border-gray-200">
              <span className="text-gray-500 block">Started At</span>
              <span className="font-medium text-gray-900 block mt-1">
                <LocalTimestamp iso={submission.startedAt} />
              </span>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 border border-gray-200">
              <span className="text-gray-500 block">Original Deadline</span>
              <span className="font-medium text-gray-900 block mt-1">
                <LocalTimestamp iso={snapshot.originalDeadlineAt} />
              </span>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 border border-gray-200">
              <span className="text-gray-500 block">Effective Deadline</span>
              <span className="font-semibold text-[#005075] block mt-1">
                <LocalTimestamp iso={snapshot.effectiveDeadlineAt} />
              </span>
            </div>
          </div>

          {submission.suspensionReason && (
            <div className="p-3 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-900">
              <strong>Suspension Reason:</strong> {submission.suspensionReason}
            </div>
          )}

          {submission.forceSubmittedReason && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950">
              <strong>Force-Submit Record:</strong> {submission.forceSubmittedReason} (
              <LocalTimestamp iso={submission.forceSubmittedAt} />)
            </div>
          )}

          {snapshot.sessionStatus === 'disqualified' && (
            <div className="p-3.5 rounded-lg bg-red-50 border-2 border-red-200 text-xs text-red-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <Ban className="w-4 h-4 text-red-700" />
                Attempt Permanently Disqualified (<LocalTimestamp iso={submission.disqualifiedAt} />)
              </div>
              <p>
                <strong>Reason:</strong> {submission.disqualifiedReason || 'Academic integrity violation'}
              </p>
              <p className="text-red-700">
                Answers, timing, and event history remain preserved for institutional audit. Score publication and student portal access are blocked.
              </p>
            </div>
          )}

          {/* Individual Controls (only when attempt is not terminal) */}
          {!isTerminal && (
            <div className="pt-2 border-t border-gray-100 space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-700 block">
                    Intervention Reason (Logged in Audit History)
                  </label>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g., Network drop compensation or integrity pause"
                    className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-700 block">
                    Extend Individual Time (Minutes)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={extendMinutes}
                      onChange={(e) => setExtendMinutes(Number(e.target.value))}
                      className="w-20 text-xs border border-gray-300 rounded-lg px-2.5 py-2 font-mono"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy}
                      onClick={() =>
                        executeControlAction(
                          {
                            action: 'extend_time',
                            additionalMinutes: extendMinutes,
                            reason:
                              reason.trim() ||
                              `Individual +${extendMinutes}m extension granted by instructor`,
                          },
                          `Granted +${extendMinutes} minute(s) to ${submission.studentName}.`,
                          () => setReason('')
                        )
                      }
                      className="gap-1.5 text-xs bg-[#005075] hover:bg-[#003b57] text-white"
                    >
                      <PlusCircle className="w-3.5 h-3.5" /> +Extend Time
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {snapshot.sessionStatus === 'suspended' ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={isBusy}
                    onClick={() =>
                      executeControlAction(
                        {
                          action: 'resume',
                          reason: reason.trim() || 'Resumed suspended session',
                        },
                        'Student session resumed.',
                        () => setReason('')
                      )
                    }
                    className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <PlayCircle className="w-3.5 h-3.5" /> Resume Student Session
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => {
                      const suspReason = reason.trim();
                      if (!suspReason) {
                        setErrorMsg('Please enter a reason above before suspending this session.');
                        return;
                      }
                      executeControlAction(
                        { action: 'suspend', reason: suspReason },
                        'Student session suspended. Candidate cannot edit or submit until resumed.',
                        () => setReason('')
                      );
                    }}
                    className="gap-1.5 text-xs border-orange-300 text-orange-800 hover:bg-orange-50"
                  >
                    <PauseCircle className="w-3.5 h-3.5" /> Suspend Session
                  </Button>
                )}

                <div className="flex items-center gap-2 ml-auto bg-amber-50/70 px-3 py-1.5 rounded-lg border border-amber-200">
                  <label className="flex items-center gap-1.5 text-[11px] text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmForceSubmit}
                      onChange={(e) => setConfirmForceSubmit(e.target.checked)}
                    />
                    Confirm Force-Submit
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isBusy || !confirmForceSubmit}
                    onClick={() =>
                      executeControlAction(
                        {
                          action: 'force_submit',
                          confirm: true,
                          reason: reason.trim() || 'Force-submitted by instructor',
                        },
                        'Attempt force-submitted and transitioned cleanly to grading review.',
                        () => {
                          setConfirmForceSubmit(false);
                          setReason('');
                        }
                      )
                    }
                    className="gap-1.5 text-xs bg-amber-600 hover:bg-amber-700 text-white"
                  >
                    <Send className="w-3.5 h-3.5" /> Force-Submit
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* High-Severity Disqualification Danger Box (when not already disqualified) */}
          {snapshot.sessionStatus !== 'disqualified' && (
            <div className="p-4 rounded-xl border border-red-200 bg-red-50/50 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-red-900">
                <Ban className="w-4 h-4 text-red-700" />
                High-Severity Action: Disqualify Examination Attempt
              </div>
              <p className="text-[11px] text-red-800 leading-relaxed">
                Disqualification immediately ends the attempt, blocks answer updates and score publication, and marks this submission as disqualified while preserving complete audit logs.
              </p>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <input
                  type="text"
                  value={disqualifyReason}
                  onChange={(e) => setDisqualifyReason(e.target.value)}
                  placeholder="Mandatory reason for disqualification..."
                  className="flex-1 text-xs border border-red-300 bg-white rounded-lg px-3 py-1.5"
                />
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-red-950 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={confirmDisqualify}
                    onChange={(e) => setConfirmDisqualify(e.target.checked)}
                  />
                  I confirm irreversible disqualification
                </label>
                <Button
                  type="button"
                  size="sm"
                  disabled={isBusy || !confirmDisqualify || !disqualifyReason.trim()}
                  onClick={() => {
                    if (
                      !confirm(
                        `Permanently disqualify ${submission.studentName} (${submission.studentReference})?`
                      )
                    ) {
                      return;
                    }
                    executeControlAction(
                      {
                        action: 'disqualify',
                        confirm: true,
                        reason: disqualifyReason.trim(),
                      },
                      'Attempt marked as DISQUALIFIED and locked from publication.',
                      () => {
                        setConfirmDisqualify(false);
                        setDisqualifyReason('');
                      }
                    );
                  }}
                  className="gap-1.5 text-xs bg-red-700 hover:bg-red-800 text-white shrink-0"
                >
                  <Ban className="w-3.5 h-3.5" /> Disqualify Attempt
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Private Instructor Notes + Audit Trail */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Private Instructor Notes */}
        <Card className="border-gray-200 shadow-sm">
          <CardHeader className="bg-gray-50/80 border-b border-gray-100 py-3 px-5">
            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#005075]" />
              Private Instructor Notes ({instructorNotes.length})
            </CardTitle>
            <CardDescription className="text-[11px]">
              Strictly internal instructor records. Never exposed to student endpoints or student PDF reports.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add private observation note..."
                className="flex-1 text-xs border border-gray-300 rounded-lg px-3 py-1.5"
              />
              <Button
                type="button"
                size="sm"
                disabled={isBusy || !noteText.trim()}
                onClick={() =>
                  executeControlAction(
                    { action: 'add_note', note: noteText.trim() },
                    'Private note saved to session record.',
                    () => setNoteText('')
                  )
                }
                className="gap-1 text-xs bg-[#05192F] hover:bg-[#0a2a4d] text-white"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" /> Add Note
              </Button>
            </div>

            {instructorNotes.length === 0 ? (
              <p className="text-xs text-gray-400 italic py-2">No private notes recorded.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {instructorNotes.map((n) => (
                  <div key={n.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <div className="text-gray-800">{n.text}</div>
                    <div className="text-[10px] text-gray-400 font-mono mt-1">
                      <LocalTimestamp iso={n.createdAt} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Interventions & Violation Audit History */}
        <Card className="border-gray-200 shadow-sm">
          <CardHeader className="bg-gray-50/80 border-b border-gray-100 py-3 px-5">
            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <FileWarning className="w-4 h-4 text-[#FF5800]" />
              Interventions Log ({interventions.length})
            </CardTitle>
            <CardDescription className="text-[11px]">
              Timestamped record of time extensions, suspensions, force-submits, and disqualifications.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4">
            {interventions.length === 0 ? (
              <p className="text-xs text-gray-400 italic py-2">No instructor or system interventions recorded.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {[...interventions].reverse().map((intv) => (
                  <div key={intv.id} className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {intv.type.replace(/_/g, ' ')}
                      </Badge>
                      <span className="text-[10px] text-gray-400 font-mono">
                        <LocalTimestamp iso={intv.timestamp} />
                      </span>
                    </div>
                    <div className="text-gray-800 font-medium">{intv.reason}</div>
                    {intv.previousDeadline && intv.newDeadline && (
                      <div className="text-[11px] text-[#005075]">
                        Deadline: <LocalTimestamp iso={intv.previousDeadline} /> &rarr;{' '}
                        <LocalTimestamp iso={intv.newDeadline} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Full Chronological Session Timeline */}
      <Card className="border-gray-200 shadow-sm">
        <CardHeader className="bg-gray-50/80 border-b border-gray-100 py-3 px-6">
          <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <History className="w-4 h-4 text-[#005075]" />
            Session Activity &amp; Violation Timeline ({events.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {events.length === 0 ? (
            <div className="py-6 text-center text-xs text-gray-400">No session events recorded.</div>
          ) : (
            <div className="divide-y divide-gray-100 max-h-72 overflow-y-auto">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-gray-50/75"
                >
                  <div className="flex items-center gap-2">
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
                    <span className="font-medium text-gray-900">{formatEventLabel(ev)}</span>
                    {ev.countedAsViolation && (
                      <span className="text-[10px] font-bold bg-orange-100 text-orange-800 px-1.5 py-0.5 rounded border border-orange-200">
                        +1 Violation
                      </span>
                    )}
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
