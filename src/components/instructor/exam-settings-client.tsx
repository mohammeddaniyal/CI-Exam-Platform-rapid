'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Exam, ExamAvailability, PausePolicy, ViolationPolicy } from '@/types/exam';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LocalTimestamp } from '@/components/instructor/session-status-badge';
import {
  ArrowLeft,
  Activity,
  Save,
  Clock,
  ShieldAlert,
  PauseCircle,
  PlayCircle,
  Lock,
  PlusCircle,
  XCircle,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

export interface SettingsOverviewSummary {
  totalRegistered: number;
  activeCount: number;
  pausedCount: number;
  suspendedCount: number;
}

export interface InitialExamSettingsPayload {
  exam: Exam;
  availability: ExamAvailability;
  overview: SettingsOverviewSummary;
  config?: {
    accessEnabled: boolean;
    pausePolicy: PausePolicy;
    heartbeatIntervalSeconds: number;
    staleThresholdSeconds: number;
    focusMode: {
      enabled: boolean;
      requireFullscreen: boolean;
      violationPolicy: ViolationPolicy;
      allowReentry: boolean;
      maxWarningsBeforeFlag: number;
    };
  };
}

function toDateTimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDateTimeLocalValue(value: string): string | null {
  if (!value.trim()) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function ExamSettingsClient({
  examId,
  initialData,
  initialError = null,
}: {
  examId: string;
  initialData: InitialExamSettingsPayload | null;
  initialError?: string | null;
}) {
  const router = useRouter();
  const initialExam = initialData?.exam ?? null;
  const initialFm = initialData?.config?.focusMode ?? initialExam?.focusMode;

  const [exam, setExam] = useState<Exam | null>(initialExam);
  const [availability, setAvailability] = useState<ExamAvailability | null>(
    initialData?.availability ?? null
  );
  const [overview, setOverview] = useState<SettingsOverviewSummary | null>(
    initialData?.overview ?? null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isActing, setIsActing] = useState(false);

  // Editable settings state pre-initialized directly from server props (zero initial fetch)
  const [title, setTitle] = useState(initialExam?.title || '');
  const [description, setDescription] = useState(initialExam?.description || '');
  const [instructions, setInstructions] = useState(initialExam?.instructions || '');
  const [durationMinutes, setDurationMinutes] = useState(initialExam?.durationMinutes || 60);
  const [passingPercentage, setPassingPercentage] = useState(initialExam?.passingPercentage ?? 60);
  const [accessEnabled, setAccessEnabled] = useState(
    initialData?.config?.accessEnabled ?? initialExam?.accessEnabled !== false
  );
  const [startsAtInput, setStartsAtInput] = useState(toDateTimeLocalValue(initialExam?.startsAt));
  const [endsAtInput, setEndsAtInput] = useState(toDateTimeLocalValue(initialExam?.endsAt));
  const [pausePolicy, setPausePolicy] = useState<PausePolicy>(
    initialData?.config?.pausePolicy ?? initialExam?.pausePolicy ?? 'freeze_timer'
  );
  const [heartbeatIntervalSeconds, setHeartbeatIntervalSeconds] = useState(
    initialData?.config?.heartbeatIntervalSeconds ?? initialExam?.heartbeatIntervalSeconds ?? 25
  );
  const [staleThresholdSeconds, setStaleThresholdSeconds] = useState(
    initialData?.config?.staleThresholdSeconds ?? initialExam?.staleThresholdSeconds ?? 65
  );

  const [focusEnabled, setFocusEnabled] = useState(initialFm?.enabled ?? true);
  const [requireFullscreen, setRequireFullscreen] = useState(initialFm?.requireFullscreen ?? true);
  const [violationPolicy, setViolationPolicy] = useState<ViolationPolicy>(
    initialFm?.violationPolicy ?? 'warn_and_flag'
  );
  const [allowReentry, setAllowReentry] = useState(initialFm?.allowReentry ?? true);
  const [maxWarningsBeforeFlag, setMaxWarningsBeforeFlag] = useState(
    initialFm?.maxWarningsBeforeFlag ?? 2
  );

  const [controlReason, setControlReason] = useState('');
  const [extendMinutes, setExtendMinutes] = useState(10);

  const applySettingsPayload = (data: InitialExamSettingsPayload) => {
    const loadedExam = data.exam;
    setExam(loadedExam);
    setAvailability(data.availability);
    setOverview(data.overview);

    setTitle(loadedExam.title || '');
    setDescription(loadedExam.description || '');
    setInstructions(loadedExam.instructions || '');
    setDurationMinutes(loadedExam.durationMinutes || 60);
    setPassingPercentage(loadedExam.passingPercentage ?? 60);
    setAccessEnabled(data.config?.accessEnabled ?? loadedExam.accessEnabled !== false);
    setStartsAtInput(toDateTimeLocalValue(loadedExam.startsAt));
    setEndsAtInput(toDateTimeLocalValue(loadedExam.endsAt));
    setPausePolicy(data.config?.pausePolicy ?? loadedExam.pausePolicy ?? 'freeze_timer');
    setHeartbeatIntervalSeconds(
      data.config?.heartbeatIntervalSeconds ?? loadedExam.heartbeatIntervalSeconds ?? 25
    );
    setStaleThresholdSeconds(
      data.config?.staleThresholdSeconds ?? loadedExam.staleThresholdSeconds ?? 65
    );

    const fm = data.config?.focusMode ?? loadedExam.focusMode;
    setFocusEnabled(fm?.enabled ?? true);
    setRequireFullscreen(fm?.requireFullscreen ?? true);
    setViolationPolicy(fm?.violationPolicy ?? 'warn_and_flag');
    setAllowReentry(fm?.allowReentry ?? true);
    setMaxWarningsBeforeFlag(fm?.maxWarningsBeforeFlag ?? 2);
  };

  const refreshSettings = async () => {
    const res = await fetch(`/api/exams/${examId}/settings`, { cache: 'no-store' });
    if (res.status === 401) {
      router.push(`/instructor/login?next=${encodeURIComponent(`/instructor/exams/${examId}/settings`)}`);
      return;
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to load examination settings.');
    }
    applySettingsPayload(data);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSaving(true);

    try {
      const res = await fetch(`/api/exams/${examId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_settings',
          settings: {
            title,
            description,
            instructions,
            durationMinutes: Number(durationMinutes),
            passingPercentage: Number(passingPercentage),
            accessEnabled,
            startsAt: fromDateTimeLocalValue(startsAtInput),
            endsAt: fromDateTimeLocalValue(endsAtInput),
            pausePolicy,
            heartbeatIntervalSeconds: Number(heartbeatIntervalSeconds),
            staleThresholdSeconds: Number(staleThresholdSeconds),
            focusMode: {
              enabled: focusEnabled,
              requireFullscreen,
              violationPolicy,
              allowReentry,
              maxWarningsBeforeFlag: Number(maxWarningsBeforeFlag),
            },
          },
        }),
      });
      if (res.status === 401) {
        router.push(`/instructor/login?next=${encodeURIComponent(`/instructor/exams/${examId}/settings`)}`);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save examination settings.');
      }
      await refreshSettings();
      setSuccessMessage('Examination configuration updated and saved.');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const runGlobalAction = async (
    payload: Record<string, unknown>,
    successMsg: string,
    confirmMsg?: string
  ) => {
    if (confirmMsg && !confirm(confirmMsg)) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsActing(true);

    try {
      const res = await fetch(`/api/exams/${examId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Global action failed.');
      }
      setControlReason('');
      await refreshSettings();
      setSuccessMessage(successMsg);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setIsActing(false);
    }
  };

  if (!exam) {
    return (
      <div className="py-16 text-center space-y-3">
        <p className="text-sm text-gray-600">{errorMessage || 'Examination not found.'}</p>
        <Link href="/instructor/exams">
          <Button variant="outline" size="sm">Back to Examinations</Button>
        </Link>
      </div>
    );
  }

  const hasAttempts = (overview?.totalRegistered ?? 0) > 0;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link href="/instructor/exams">
          <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-gray-600">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Examinations
          </Button>
        </Link>
        <div className="flex items-center gap-2">
          <Link href={`/instructor/exams/${examId}/monitor`}>
            <Button size="sm" className="gap-1.5 text-xs bg-[#005075] hover:bg-[#003b57] text-white">
              <Activity className="w-3.5 h-3.5" /> Open Live Monitor
            </Button>
          </Link>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-200">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">Configure Examination</h1>
            <Badge variant={exam.status === 'published' ? 'success' : exam.status === 'closed' ? 'error' : 'warning'}>
              {exam.status.toUpperCase()}
            </Badge>
            {exam.isPaused && <Badge variant="warning">PAUSED</Badge>}
            {exam.accessEnabled === false && <Badge variant="error">NEW ENTRY DISABLED</Badge>}
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {exam.title} &bull; {exam.totalMarks} Total Marks &bull; {overview?.totalRegistered ?? 0} Registered Candidates
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className={`p-4 rounded-xl border text-xs flex items-start gap-3 ${
        hasAttempts
          ? 'bg-amber-50/70 border-amber-200 text-amber-950'
          : 'bg-slate-50 border-slate-200 text-slate-700'
      }`}>
        <Lock className={`w-4 h-4 shrink-0 mt-0.5 ${hasAttempts ? 'text-amber-600' : 'text-slate-500'}`} />
        <div className="space-y-1">
          <div className="font-bold">
            {hasAttempts
              ? 'Structural Questions & Marks Locked During Live Attempts'
              : 'No Student Attempts Recorded Yet'}
          </div>
          <p className="leading-relaxed">
            {hasAttempts
              ? `${overview?.totalRegistered} candidate attempt(s) exist for this examination. Question text, options, marks, and sections are protected against mid-exam structural drift. Timing, availability, Focus Mode rules, and global controls remain editable.`
              : 'Availability timing, instructions, pause behavior, and Focus Mode policies configured here apply immediately before students begin.'}
          </p>
        </div>
      </div>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="bg-slate-50/80 border-b border-gray-100 py-3.5">
          <CardTitle className="text-base flex items-center gap-2 text-[#05192F]">
            <Clock className="w-4 h-4 text-[#FF5800]" /> Global Examination Controls
          </CardTitle>
          <CardDescription className="text-xs">
            Pause, resume, extend duration globally across active sessions, or permanently close this examination.
            {availability && !availability.available && (
              <span className="block mt-1 font-medium text-amber-700">
                Current entry status: {availability.reason}
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5 space-y-4">
          <div className="grid sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-gray-50 border border-gray-200">
              <span className="text-gray-500 block">Registered</span>
              <span className="text-lg font-bold text-gray-900">{overview?.totalRegistered ?? 0}</span>
            </div>
            <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
              <span className="text-emerald-700 block">Active Sessions</span>
              <span className="text-lg font-bold text-emerald-900">{overview?.activeCount ?? 0}</span>
            </div>
            <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200">
              <span className="text-amber-800 block">Paused / Suspended</span>
              <span className="text-lg font-bold text-amber-950">
                {(overview?.pausedCount ?? 0) + (overview?.suspendedCount ?? 0)}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-600 block">Paused Since</span>
              <span className="text-xs font-semibold text-slate-900 block mt-1">
                {exam.isPaused ? <LocalTimestamp iso={exam.pausedAt} /> : 'Running normally'}
              </span>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700 block">
                Audit Reason for Global Intervention
              </label>
              <input
                type="text"
                value={controlReason}
                onChange={(e) => setControlReason(e.target.value)}
                placeholder="e.g., Network announcement or scheduled 10-minute grace extension"
                className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#005075]/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700 block">
                Global Time Extension (Minutes)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={extendMinutes}
                  onChange={(e) => setExtendMinutes(Number(e.target.value))}
                  className="w-24 text-xs border border-gray-300 rounded-lg px-3 py-2 font-mono"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={isActing}
                  onClick={() =>
                    runGlobalAction(
                      {
                        action: 'extend_global_time',
                        additionalMinutes: extendMinutes,
                        reason: controlReason.trim() || `Instructor granted +${extendMinutes}m global extension`,
                      },
                      `Extended examination time globally by +${extendMinutes} minute(s).`
                    )
                  }
                  className="gap-1.5 text-xs bg-[#005075] hover:bg-[#003b57] text-white"
                >
                  <PlusCircle className="w-3.5 h-3.5" /> Extend Global Time
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
            {exam.status === 'draft' && (
              <Button
                type="button"
                size="sm"
                disabled={isActing}
                onClick={() => runGlobalAction({ action: 'publish' }, 'Examination published for students.')}
                className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Publish Examination
              </Button>
            )}

            {exam.isPaused ? (
              <Button
                type="button"
                size="sm"
                disabled={isActing}
                onClick={() =>
                  runGlobalAction(
                    {
                      action: 'resume',
                      reason: controlReason.trim() || 'Instructor resumed examination',
                    },
                    'Examination resumed globally.'
                  )
                }
                className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <PlayCircle className="w-3.5 h-3.5" /> Resume Examination Globally
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isActing || exam.status === 'closed'}
                onClick={() =>
                  runGlobalAction(
                    {
                      action: 'pause',
                      reason: controlReason.trim() || 'Instructor paused examination',
                    },
                    'Examination paused globally.'
                  )
                }
                className="gap-1.5 text-xs border-amber-300 text-amber-800 hover:bg-amber-50"
              >
                <PauseCircle className="w-3.5 h-3.5" /> Pause Examination Globally
              </Button>
            )}

            {exam.status !== 'closed' && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isActing}
                onClick={() =>
                  runGlobalAction(
                    {
                      action: 'close',
                      reason: controlReason.trim() || 'Examination closed by instructor',
                    },
                    'Examination closed and new student entry disabled.',
                    'Close this examination? New student entries will be blocked immediately.'
                  )
                }
                className="gap-1.5 text-xs border-red-200 text-red-700 hover:bg-red-50 ml-auto"
              >
                <XCircle className="w-3.5 h-3.5" /> Close Examination
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        <Card className="border-gray-200 shadow-sm">
          <CardHeader className="bg-gray-50/70 border-b border-gray-100 py-3.5">
            <CardTitle className="text-base">General, Schedule &amp; Timing</CardTitle>
            <CardDescription className="text-xs">
              Configure candidate instructions, base examination duration, and open availability window.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-700 block">Examination Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700 block">Duration (Minutes)</label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    required
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700 block">Pass Mark (%)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={passingPercentage}
                    onChange={(e) => setPassingPercentage(Number(e.target.value))}
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700 block">Short Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700 block">Student Instructions</label>
              <textarea
                rows={4}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2 leading-relaxed"
              />
            </div>

            <div className="grid md:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-gray-700">Availability Starts (Local Time)</label>
                  {startsAtInput && (
                    <button
                      type="button"
                      onClick={() => setStartsAtInput('')}
                      className="text-[11px] text-[#005075] hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="datetime-local"
                  value={startsAtInput}
                  onChange={(e) => setStartsAtInput(e.target.value)}
                  className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-gray-700">Availability Ends (Local Time)</label>
                  {endsAtInput && (
                    <button
                      type="button"
                      onClick={() => setEndsAtInput('')}
                      className="text-[11px] text-[#005075] hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="datetime-local"
                  value={endsAtInput}
                  onChange={(e) => setEndsAtInput(e.target.value)}
                  className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-gray-50 border border-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={accessEnabled}
                onChange={(e) => setAccessEnabled(e.target.checked)}
                className="mt-0.5 rounded border-gray-300 text-[#005075]"
              />
              <div className="text-xs">
                <span className="font-semibold text-gray-900 block">Allow New Student Entry</span>
                <span className="text-gray-500">
                  When unchecked, students cannot register for new attempts, while existing in-progress attempts remain manageable in Live Monitor.
                </span>
              </div>
            </label>
          </CardContent>
        </Card>

        <Card className="border-gray-200 shadow-sm">
          <CardHeader className="bg-gray-50/70 border-b border-gray-100 py-3.5">
            <CardTitle className="text-base">Pause &amp; Connection Monitoring Policy</CardTitle>
            <CardDescription className="text-xs">
              Control timer handling during pauses and stale heartbeat detection thresholds.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 grid md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700 block">Global Pause Timer Policy</label>
              <select
                value={pausePolicy}
                onChange={(e) => setPausePolicy(e.target.value as PausePolicy)}
                className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2 bg-white"
              >
                <option value="freeze_timer">Freeze timers &amp; shift deadlines on resume</option>
                <option value="keep_running">Block edits but keep timers running</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700 block">Heartbeat Interval (Seconds)</label>
              <input
                type="number"
                min={10}
                max={120}
                value={heartbeatIntervalSeconds}
                onChange={(e) => setHeartbeatIntervalSeconds(Number(e.target.value))}
                className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2 font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700 block">Disconnected Stale Threshold (Seconds)</label>
              <input
                type="number"
                min={20}
                max={300}
                value={staleThresholdSeconds}
                onChange={(e) => setStaleThresholdSeconds(Number(e.target.value))}
                className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2 font-mono"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-200 shadow-sm">
          <CardHeader className="bg-gray-50/70 border-b border-gray-100 py-3.5">
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#FF5800]" /> Focus Mode &amp; Violation Enforcement
            </CardTitle>
            <CardDescription className="text-xs">
              Configure fullscreen prompts, tab visibility monitoring, and violation action rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-gray-50 border border-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={focusEnabled}
                  onChange={(e) => setFocusEnabled(e.target.checked)}
                  className="mt-0.5 rounded border-gray-300 text-[#005075]"
                />
                <div className="text-xs">
                  <span className="font-semibold text-gray-900 block">Enable Focus Mode Monitoring</span>
                  <span className="text-gray-500">Tracks fullscreen exits and tab visibility changes during active attempts.</span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-gray-50 border border-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireFullscreen}
                  disabled={!focusEnabled}
                  onChange={(e) => setRequireFullscreen(e.target.checked)}
                  className="mt-0.5 rounded border-gray-300 text-[#005075]"
                />
                <div className="text-xs">
                  <span className="font-semibold text-gray-900 block">Require Browser Fullscreen</span>
                  <span className="text-gray-500">Prompts students to enter fullscreen before starting the workspace.</span>
                </div>
              </label>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-700 block">Violation Policy</label>
                <select
                  value={violationPolicy}
                  disabled={!focusEnabled}
                  onChange={(e) => setViolationPolicy(e.target.value as ViolationPolicy)}
                  className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2 bg-white"
                >
                  <option value="warn_and_flag">Warn candidate &amp; flag for instructor review</option>
                  <option value="auto_submit_on_second">Warn on 1st violation, auto-submit on 2nd</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-700 block">Flag Session After (Violations)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  disabled={!focusEnabled}
                  value={maxWarningsBeforeFlag}
                  onChange={(e) => setMaxWarningsBeforeFlag(Number(e.target.value))}
                  className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <label className="flex items-center gap-2.5 p-3 rounded-lg bg-gray-50 border border-gray-200 cursor-pointer self-end">
                <input
                  type="checkbox"
                  checked={allowReentry}
                  disabled={!focusEnabled}
                  onChange={(e) => setAllowReentry(e.target.checked)}
                  className="rounded border-gray-300 text-[#005075]"
                />
                <span className="text-xs font-medium text-gray-800">Allow Fullscreen Re-entry After Warning</span>
              </label>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Link href={`/instructor/exams/${examId}/monitor`}>
            <Button type="button" variant="outline" size="sm">Cancel</Button>
          </Link>
          <Button type="submit" disabled={isSaving} className="gap-2 bg-[#FF5800] hover:bg-[#e04d00] text-white">
            <Save className="w-4 h-4" /> {isSaving ? 'Saving Settings...' : 'Save Configuration'}
          </Button>
        </div>
      </form>
    </div>
  );
}
