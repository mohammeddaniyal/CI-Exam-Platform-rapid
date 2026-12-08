'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExamSessionListItem, StartSessionCredentialsResult } from '@/types/exam';
import type { AuthenticatedInstructorIdentity } from '@/lib/security/instructor-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  PlusCircle,
  Play,
  Lock,
  Copy,
  CheckCircle2,
  Users,
  Clock,
  KeyRound,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  UserCheck,
  ShieldAlert,
  Activity,
} from 'lucide-react';

interface AvailableExamSummary {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
  totalMarks: number;
}

interface KeyConfigStatus {
  hasSharedKey: boolean;
  configuredInstructors: Array<{
    id: string;
    displayName: string;
    envKeyName: string;
    configured: boolean;
  }>;
  allPersonalKeysConfigured: boolean;
}

export function InstructorSessionsClient({
  initialSessions,
  availableExams,
  initialExamId,
  currentInstructor,
  authMode,
  keyConfigStatus,
  allowDemoMode = false,
}: {
  initialSessions: ExamSessionListItem[];
  availableExams: AvailableExamSummary[];
  initialExamId?: string;
  currentInstructor: AuthenticatedInstructorIdentity | null;
  authMode: 'personal_key' | 'shared_key' | 'unauthenticated';
  keyConfigStatus: KeyConfigStatus;
  allowDemoMode?: boolean;
}) {
  const router = useRouter();
  const [sessions, setSessions] = useState<ExamSessionListItem[]>(initialSessions);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'draft' | 'closed'>('all');
  const [origin, setOrigin] = useState('');
  const [isCreatingDemo, setIsCreatingDemo] = useState(false);
  const [isResettingDemo, setIsResettingDemo] = useState(false);

  const defaultExam =
    availableExams.find((e) => e.id === initialExamId) ||
    availableExams.find((e) => e.id === 'exam-bba-ai-digital-skills') ||
    availableExams[0] ||
    null;

  const [selectedExamId, setSelectedExamId] = useState<string>(defaultExam?.id || '');
  const [sessionTitle, setSessionTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<number>(
    defaultExam?.durationMinutes || 75
  );
  const [isCreating, setIsCreating] = useState(false);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [revealedCreds, setRevealedCreds] = useState<StartSessionCredentialsResult | null>(null);
  const [copiedField, setCopiedField] = useState<'url' | 'code' | 'both' | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const handleExamChange = (nextExamId: string) => {
    setSelectedExamId(nextExamId);
    const chosen = availableExams.find((e) => e.id === nextExamId);
    if (chosen) {
      setDurationMinutes(chosen.durationMinutes);
    }
  };

  const refreshSessions = async () => {
    try {
      const res = await fetch('/api/instructor/sessions', { cache: 'no-store' });
      if (res.status === 401) {
        router.push('/instructor/login?next=%2Finstructor%2Fsessions');
        return;
      }
      const data = await res.json();
      if (res.ok && Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
    } catch {
      // Non-fatal refresh error
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedExamId) {
      setErrorMsg('Please select a published examination.');
      return;
    }

    setIsCreating(true);
    try {
      const res = await fetch('/api/instructor/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examId: selectedExamId,
          title: sessionTitle.trim() || undefined,
          durationMinutes: Number(durationMinutes),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create examination session.');
      }

      setSessionTitle('');
      await refreshSessions();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create session.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCreateDemoSession = async () => {
    setErrorMsg(null);
    setIsCreatingDemo(true);
    try {
      const res = await fetch('/api/instructor/sessions/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examId: selectedExamId || undefined,
          durationMinutes: Number(durationMinutes) || undefined,
          title: sessionTitle.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create development demo session.');
      }
      setRevealedCreds(data as StartSessionCredentialsResult);
      await refreshSessions();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create demo session.');
    } finally {
      setIsCreatingDemo(false);
    }
  };

  const handleResetDemoData = async () => {
    if (
      !confirm(
        'Clear all local development demo sessions and demo submissions? Real CI-Exam-Portal-V1 records are unaffected.'
      )
    ) {
      return;
    }
    setErrorMsg(null);
    setIsResettingDemo(true);
    try {
      const res = await fetch('/api/instructor/sessions/demo', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reset demo data.');
      }
      if (revealedCreds?.session.isDemo) {
        setRevealedCreds(null);
      }
      await refreshSessions();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to clear demo data.');
    } finally {
      setIsResettingDemo(false);
    }
  };

  const handleSessionAction = async (
    sessionId: string,
    action: 'start' | 'regenerate' | 'close'
  ) => {
    if (
      action === 'close' &&
      !confirm(
        'Close this examination session? New student registrations will be blocked immediately, while already started or submitted attempts and grading remain intact.'
      )
    ) {
      return;
    }
    if (
      action === 'regenerate' &&
      !confirm(
        'Generate a new invitation link and access code? The previous invitation link will immediately stop working for new students.'
      )
    ) {
      return;
    }

    setErrorMsg(null);
    setBusySessionId(sessionId);
    try {
      const res = await fetch(`/api/instructor/sessions/${sessionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to ${action} session.`);
      }

      if ((action === 'start' || action === 'regenerate') && data.invitationToken && data.accessCode) {
        setRevealedCreds(data as StartSessionCredentialsResult);
      }
      await refreshSessions();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : `Failed to ${action} session.`);
    } finally {
      setBusySessionId(null);
    }
  };

  const handleCopy = (value: string, type: 'url' | 'code' | 'both') => {
    navigator.clipboard.writeText(value);
    setCopiedField(type);
    setTimeout(() => setCopiedField(null), 2500);
  };

  const filteredSessions = sessions.filter((s) =>
    statusFilter === 'all' ? true : s.status === statusFilter
  );

  const fullInviteUrl = revealedCreds
    ? `${origin || ''}${revealedCreds.invitationPath}`
    : '';

  return (
    <div className="space-y-6">
      {/* Header + Instructor Identity Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-bold text-[#05192F]">Examination Sessions</h1>
          <p className="text-sm text-gray-500 mt-1">
            Create instructor-owned assessment sessions and issue private student invitation links &amp; access codes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {currentInstructor ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              <span>Signed in as {currentInstructor.displayName}</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              <span>Shared Workspace Key Mode</span>
            </div>
          )}
        </div>
      </div>

      {/* Personal Instructor Key Configuration Diagnostic Banner */}
      {(!currentInstructor || !keyConfigStatus.allPersonalKeysConfigured) && (
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-950 space-y-2">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">
                {authMode === 'shared_key'
                  ? 'Personal Instructor Account Required to Create or Manage Sessions'
                  : 'Instructor Personal Key Configuration Notice'}
              </p>
              <p className="text-amber-900 leading-relaxed">
                Sessions must belong to a verified instructor identity (<strong className="font-semibold">Mohammed Daniyal</strong> or <strong className="font-semibold">Sachin Sharma</strong>) resolved on the server.
                Configure distinct access keys in server environment variables and sign in with your personal key to create, start, or close sessions:
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {keyConfigStatus.configuredInstructors.map((inst) => (
                  <span
                    key={inst.id}
                    className={`px-2 py-0.5 rounded border text-[11px] font-mono ${
                      inst.configured
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-white border-amber-300 text-amber-900'
                    }`}
                  >
                    {inst.displayName}: {inst.envKeyName} ({inst.configured ? 'configured' : 'missing'})
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* One-time Invitation URL & Access Code Reveal Banner */}
      {revealedCreds && (
        <Card className="border-2 border-[#FF5800] bg-orange-50/40 shadow-md">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <Badge className="bg-[#FF5800] text-white">One-Time Session Credentials</Badge>
                  {revealedCreds.session.isDemo && (
                    <Badge variant="warning" className="bg-amber-100 text-amber-900 border-amber-300">
                      DEMO DATA — Local Sandbox Only
                    </Badge>
                  )}
                </div>
                <CardTitle className="text-lg text-[#05192F]">
                  Session Active: {revealedCreds.session.title || revealedCreds.session.examTitle}
                </CardTitle>
                <CardDescription className="text-xs text-gray-700 mt-1">
                  Share both the unique invitation URL and access code with students attending this sitting.
                  For security, only credential hashes are stored — this plaintext access code cannot be viewed again without regenerating.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs"
                onClick={() => setRevealedCreds(null)}
              >
                Dismiss
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid md:grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-white border border-gray-200 space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 block">
                  Student Invitation URL
                </span>
                <div className="flex items-center gap-2">
                  <code className="text-xs font-mono text-[#05192F] truncate flex-1 bg-slate-50 px-2 py-1.5 rounded border border-slate-200">
                    {fullInviteUrl}
                  </code>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1 text-xs shrink-0"
                    onClick={() => handleCopy(fullInviteUrl, 'url')}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedField === 'url' ? 'Copied' : 'Copy Link'}
                  </Button>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white border border-gray-200 space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 block">
                  Session Entry Access Code
                </span>
                <div className="flex items-center gap-2">
                  <code className="text-base font-mono font-extrabold tracking-widest text-[#FF5800] flex-1 bg-orange-50 px-3 py-1 rounded border border-orange-200 text-center">
                    {revealedCreds.accessCode}
                  </code>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1 text-xs shrink-0"
                    onClick={() => handleCopy(revealedCreds.accessCode, 'code')}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedField === 'code' ? 'Copied' : 'Copy Code'}
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-gray-600">
                Students open the link, enter this Session Access Code + Full Name + Enrollment Number, and receive their personal timer ({revealedCreds.session.durationMinutes} min).
              </span>
              <div className="flex items-center gap-2">
                <Link href={revealedCreds.invitationPath} target="_blank">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5 text-xs border-[#FF5800] text-[#FF5800] hover:bg-orange-50"
                  >
                    Open Invite Page <ExternalLink className="w-3.5 h-3.5" />
                  </Button>
                </Link>
                <Button
                  size="sm"
                  className="gap-1.5 text-xs bg-[#05192F] hover:bg-[#003452] text-white"
                  onClick={() =>
                    handleCopy(
                      `Examination: ${revealedCreds.session.examTitle}\nSession: ${revealedCreds.session.title || revealedCreds.session.id}\nInstructor: ${revealedCreds.session.instructorName}\nInvitation Link: ${fullInviteUrl}\nAccess Code: ${revealedCreds.accessCode}`,
                      'both'
                    )
                  }
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedField === 'both' ? 'Copied Invitation Details' : 'Copy Both'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Error Display */}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Create Session Panel */}
      <Card className="border-gray-200 shadow-xs">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base text-[#05192F]">Create New Examination Session</CardTitle>
            <CardDescription className="text-xs">
              Configure a sitting for a published examination paper without modifying the underlying paper.
            </CardDescription>
          </div>
          {allowDemoMode && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isCreatingDemo}
                onClick={handleCreateDemoSession}
                className="gap-1.5 text-xs border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100 font-semibold"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                {isCreatingDemo ? 'Creating Demo...' : 'Create Demo Session'}
              </Button>
              {sessions.some((s) => s.isDemo) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isResettingDemo}
                  onClick={handleResetDemoData}
                  className="text-xs text-amber-800 hover:bg-amber-50"
                >
                  {isResettingDemo ? 'Clearing...' : 'Reset Demo Data'}
                </Button>
              )}
            </div>
          )}
        </CardHeader>
        <CardContent>
          {availableExams.length === 0 ? (
            <p className="text-xs text-gray-500">
              No published examinations are available. Publish an examination first.
            </p>
          ) : (
            <form onSubmit={handleCreateSession} className="grid md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-5 space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 block">
                  Examination Paper
                </label>
                <select
                  value={selectedExamId}
                  onChange={(e) => handleExamChange(e.target.value)}
                  className="w-full h-10 px-3 text-sm rounded-lg border border-gray-300 bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#005075]"
                >
                  {availableExams.map((exam) => (
                    <option key={exam.id} value={exam.id}>
                      {exam.title} ({exam.totalMarks} marks, default {exam.durationMinutes}m)
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 block">
                  Batch / Session Label <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <Input
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  placeholder="e.g. BBA Batch A - Morning"
                  className="h-10 text-sm"
                />
              </div>

              <div className="md:col-span-2 space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 block">
                  Duration (min)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={480}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  required
                  className="h-10 text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <Button
                  type="submit"
                  disabled={isCreating || !currentInstructor}
                  className="w-full h-10 gap-1.5 text-xs bg-[#FF5800] hover:bg-[#e04d00] text-white font-semibold"
                >
                  <PlusCircle className="w-4 h-4" />
                  {isCreating ? 'Creating...' : 'Create Session'}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(['all', 'active', 'draft', 'closed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                statusFilter === tab
                  ? 'bg-[#05192F] text-white border-[#05192F]'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {tab === 'all' ? 'All Sessions' : tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={refreshSessions}
          className="gap-1.5 text-xs text-gray-600"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
      </div>

      {/* Sessions Grid */}
      {filteredSessions.length === 0 ? (
        <Card className="text-center py-12 border-gray-200">
          <CardContent className="space-y-2">
            <KeyRound className="w-10 h-10 text-gray-300 mx-auto" />
            <h3 className="text-sm font-semibold text-gray-900">No Examination Sessions Found</h3>
            <p className="text-xs text-gray-500">
              Create a session above, then start it to issue a unique invitation URL and access code.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {filteredSessions.map((session) => {
            const isOwner =
              Boolean(session.isDemo && allowDemoMode) ||
              (currentInstructor !== null && session.instructorId === currentInstructor.instructorId);
            const isBusy = busySessionId === session.id;

            return (
              <Card
                key={session.id}
                className={`flex flex-col justify-between ${
                  session.isDemo ? 'border-amber-300 bg-amber-50/20' : 'border-gray-200'
                }`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {session.isDemo && (
                          <Badge variant="warning" className="text-[10px] bg-amber-100 text-amber-900 border-amber-300">
                            DEMO DATA
                          </Badge>
                        )}
                      </div>
                      <CardTitle className="text-base text-[#05192F]">
                        {session.title || session.examTitle}
                      </CardTitle>
                      {session.title && (
                        <p className="text-xs text-gray-500 mt-0.5">{session.examTitle}</p>
                      )}
                    </div>
                    <Badge
                      variant={
                        session.status === 'active'
                          ? 'success'
                          : session.status === 'closed'
                          ? 'error'
                          : 'warning'
                      }
                    >
                      {session.status.toUpperCase()}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid grid-cols-3 gap-2 py-2.5 px-3 bg-gray-50 rounded-lg text-center text-xs">
                    <div>
                      <span className="text-gray-500 block mb-0.5">Instructor</span>
                      <span className="font-semibold text-gray-900 truncate block">
                        {session.instructorName}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 flex items-center justify-center gap-1 mb-0.5">
                        <Clock className="w-3 h-3" /> Duration
                      </span>
                      <span className="font-semibold text-gray-900">{session.durationMinutes}m</span>
                    </div>
                    <div>
                      <span className="text-gray-500 flex items-center justify-center gap-1 mb-0.5">
                        <Users className="w-3 h-3" /> Entries
                      </span>
                      <span className="font-semibold text-gray-900">
                        {session.submittedCount} / {session.submissionCount}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-gray-500 space-y-1">
                    <div>
                      Session ID: <code className="bg-gray-100 px-1 py-0.5 rounded">{session.id}</code>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      <span>Created: {new Date(session.createdAt).toLocaleString()}</span>
                      {session.startedAt && (
                        <span>Started: {new Date(session.startedAt).toLocaleString()}</span>
                      )}
                      {session.closedAt && (
                        <span>Closed: {new Date(session.closedAt).toLocaleString()}</span>
                      )}
                    </div>
                  </div>

                  {/* Session Action Bar */}
                  <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-2">
                    {isOwner ? (
                      <>
                        {session.status === 'draft' && (
                          <Button
                            size="sm"
                            disabled={isBusy}
                            onClick={() => handleSessionAction(session.id, 'start')}
                            className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <Play className="w-3.5 h-3.5" />
                            {isBusy ? 'Starting...' : 'Start Session'}
                          </Button>
                        )}
                        {session.status === 'active' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => handleSessionAction(session.id, 'regenerate')}
                            className="gap-1.5 text-xs border-[#005075] text-[#005075]"
                          >
                            <RefreshCw className="w-3.5 h-3.5" /> New Invite &amp; Code
                          </Button>
                        )}
                        {session.status !== 'closed' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => handleSessionAction(session.id, 'close')}
                            className="gap-1.5 text-xs border-red-300 text-red-700 hover:bg-red-50"
                          >
                            <Lock className="w-3.5 h-3.5" /> Close Session
                          </Button>
                        )}
                        <Link
                          href={`/instructor/exams/${session.examId}/monitor?sessionId=${encodeURIComponent(session.id)}`}
                          className="ml-auto"
                        >
                          <Button variant="outline" size="sm" className="gap-1 text-xs text-[#005075]">
                            <Activity className="w-3 h-3" /> Live Monitor
                          </Button>
                        </Link>
                        <Link href={`/instructor/sessions/${session.id}`}>
                          <Button variant="secondary" size="sm" className="gap-1 text-xs">
                            View Candidates <ExternalLink className="w-3 h-3" />
                          </Button>
                        </Link>
                      </>
                    ) : (
                      <div className="w-full flex items-center justify-between text-[11px] text-gray-500">
                        <span>Managed exclusively by {session.instructorName}</span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-gray-400" />
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
