'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ExamSessionListItem,
  StartSessionCredentialsResult,
  SubmissionListSummary,
} from '@/types/exam';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  ArrowLeft,
  Clock,
  Copy,
  Lock,
  Play,
  RefreshCw,
  Users,
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
  RotateCcw,
  Activity,
} from 'lucide-react';

export function InstructorSessionDetailClient({
  initialSession,
  initialSubmissions,
  errorMessage,
}: {
  initialSession: ExamSessionListItem | null;
  initialSubmissions: SubmissionListSummary[];
  errorMessage?: string | null;
}) {
  const router = useRouter();
  const [session, setSession] = useState<ExamSessionListItem | null>(initialSession);
  const [submissions, setSubmissions] = useState<SubmissionListSummary[]>(initialSubmissions);
  const [origin, setOrigin] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(errorMessage || null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [revealedCreds, setRevealedCreds] = useState<StartSessionCredentialsResult | null>(null);
  const [copiedField, setCopiedField] = useState<'url' | 'code' | 'both' | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  if (!session) {
    return (
      <Card className="max-w-xl mx-auto text-center py-10 border-gray-200">
        <CardContent className="space-y-3">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="text-lg font-bold text-[#05192F]">Session Unavailable</h2>
          <p className="text-xs text-gray-600">
            {actionError || 'Examination session could not be loaded or belongs to another instructor.'}
          </p>
          <Link href="/instructor/sessions">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Sessions
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const refreshDetail = async () => {
    const res = await fetch(`/api/instructor/sessions/${session.id}`, { cache: 'no-store' });
    if (res.status === 401) {
      router.push(`/instructor/login?next=${encodeURIComponent(`/instructor/sessions/${session.id}`)}`);
      return;
    }
    const data = await res.json();
    if (res.ok && data.session) {
      setSession(data.session);
      setSubmissions(data.submissions || []);
    }
  };

  const handleAction = async (action: 'start' | 'regenerate' | 'close') => {
    if (
      action === 'close' &&
      !confirm(
        'Close this session now? New student entries will be blocked while existing attempts and grading stay preserved.'
      )
    ) {
      return;
    }

    setActionError(null);
    setIsBusy(true);
    try {
      const res = await fetch(`/api/instructor/sessions/${session.id}`, {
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
      await refreshDetail();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Session action failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopy = (val: string, type: 'url' | 'code' | 'both') => {
    navigator.clipboard.writeText(val);
    setCopiedField(type);
    setTimeout(() => setCopiedField(null), 2500);
  };

  const handleVerifyStudent = async (
    studentProfileId: string,
    studentName: string,
    nextStatus: 'verified' | 'pending'
  ) => {
    setActionError(null);
    setActionNotice(null);
    setRowBusyId(studentProfileId);
    try {
      const res = await fetch(`/api/instructor/students/${studentProfileId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus, sessionId: session.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update student verification.');
      }
      setActionNotice(
        nextStatus === 'verified'
          ? `Student identity verified for ${studentName}.`
          : `Verification reset to pending for ${studentName}.`
      );
      await refreshDetail();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to update identity status.');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleAuthorizeRecovery = async (submissionId: string, studentName: string) => {
    setActionError(null);
    setActionNotice(null);
    setRowBusyId(submissionId);
    try {
      const res = await fetch(`/api/instructor/submissions/${submissionId}/recover`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to authorize recovery.');
      }
      setActionNotice(
        `Attempt recovery authorized for ${studentName}. They can re-enter with their enrollment number via this session invitation link & code on another browser or device.`
      );
      await refreshDetail();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to authorize attempt recovery.');
    } finally {
      setRowBusyId(null);
    }
  };

  const fullInviteUrl = revealedCreds
    ? `${origin || ''}${revealedCreds.invitationPath}`
    : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/instructor/sessions">
          <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-gray-600">
            <ArrowLeft className="w-3.5 h-3.5" /> All Sessions
          </Button>
        </Link>

        <div className="flex items-center gap-2">
          {session.status === 'draft' && (
            <Button
              size="sm"
              disabled={isBusy}
              onClick={() => handleAction('start')}
              className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Play className="w-3.5 h-3.5" /> Start Session
            </Button>
          )}
          {session.status === 'active' && (
            <Button
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => handleAction('regenerate')}
              className="gap-1.5 text-xs border-[#005075] text-[#005075]"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Regenerate Invite &amp; Code
            </Button>
          )}
          {session.status !== 'closed' && (
            <Button
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => handleAction('close')}
              className="gap-1.5 text-xs border-red-300 text-red-700 hover:bg-red-50"
            >
              <Lock className="w-3.5 h-3.5" /> Close Session
            </Button>
          )}
          <Link href={`/instructor/exams/${session.examId}/monitor?sessionId=${encodeURIComponent(session.id)}`}>
            <Button variant="outline" size="sm" className="gap-1.5 text-xs text-[#005075]">
              <Activity className="w-3.5 h-3.5" /> Live Monitor
            </Button>
          </Link>
          <Button variant="ghost" size="sm" onClick={refreshDetail} className="gap-1.5 text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {actionError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {revealedCreds && (
        <Card className="border-2 border-[#FF5800] bg-orange-50/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-[#05192F]">
              Invitation Credentials Generated (Shown Once)
            </CardTitle>
            <CardDescription className="text-xs">
              Copy and distribute these credentials to students for this sitting.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid md:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-white border border-gray-200 flex items-center gap-2">
              <code className="text-xs font-mono text-[#05192F] truncate flex-1">{fullInviteUrl}</code>
              <Button size="sm" variant="outline" className="text-xs gap-1" onClick={() => handleCopy(fullInviteUrl, 'url')}>
                <Copy className="w-3.5 h-3.5" /> {copiedField === 'url' ? 'Copied' : 'Copy Link'}
              </Button>
            </div>
            <div className="p-3 rounded-lg bg-white border border-gray-200 flex items-center gap-2">
              <code className="text-sm font-mono font-bold text-[#FF5800] flex-1 text-center">
                {revealedCreds.accessCode}
              </code>
              <Button size="sm" variant="outline" className="text-xs gap-1" onClick={() => handleCopy(revealedCreds.accessCode, 'code')}>
                <Copy className="w-3.5 h-3.5" /> {copiedField === 'code' ? 'Copied' : 'Copy Code'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className={session.isDemo ? 'border-amber-300 bg-amber-50/15' : 'border-gray-200'}>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              {session.isDemo && (
                <Badge variant="warning" className="mb-2 bg-amber-100 text-amber-900 border-amber-300">
                  DEMO DATA — Isolated Local Sandbox
                </Badge>
              )}
              <CardTitle className="text-xl text-[#05192F]">
                {session.title || session.examTitle}
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Paper: <strong className="text-gray-800">{session.examTitle}</strong> &bull; Session ID:{' '}
                <code className="bg-gray-100 px-1 py-0.5 rounded">{session.id}</code>
              </CardDescription>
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
        <CardContent className="grid sm:grid-cols-4 gap-4 text-xs bg-gray-50/70 p-4 rounded-b-lg border-t border-gray-100">
          <div>
            <span className="text-gray-500 block">Instructor</span>
            <span className="font-semibold text-gray-900">{session.instructorName}</span>
          </div>
          <div>
            <span className="text-gray-500 block">Session Duration</span>
            <span className="font-semibold text-gray-900 inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-gray-400" /> {session.durationMinutes} minutes
            </span>
          </div>
          <div>
            <span className="text-gray-500 block">Candidates Entered</span>
            <span className="font-semibold text-gray-900 inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-gray-400" /> {submissions.length} registered ({session.submittedCount} submitted)
            </span>
          </div>
          <div>
            <span className="text-gray-500 block">Started / Closed</span>
            <span className="font-semibold text-gray-900">
              {session.startedAt ? new Date(session.startedAt).toLocaleString() : 'Draft (not started)'}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card className="border-gray-200">
        <CardHeader>
          <CardTitle className="text-base text-[#05192F]">Participating Students &amp; Attempts</CardTitle>
          <CardDescription className="text-xs">
            Every student timer runs individually from their own entry timestamp. Verify student identity or authorize cross-device recovery for interrupted attempts.
          </CardDescription>
          {actionNotice && (
            <div className="mt-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
              {actionNotice}
            </div>
          )}
        </CardHeader>
        <CardContent>
          {submissions.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">
              No students have joined this session yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 text-gray-600 uppercase text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3">Student Name</th>
                    <th className="py-2.5 px-3">Enrollment No.</th>
                    <th className="py-2.5 px-3">Identity</th>
                    <th className="py-2.5 px-3">Student Ref</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Started</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {submissions.map((sub) => {
                    const canAuthorizeRecovery =
                      sub.status === 'in_progress' &&
                      !['submitted', 'force_submitted', 'expired', 'disqualified', 'suspended'].includes(
                        sub.sessionStatus || ''
                      );
                    const isVerified = sub.studentVerificationStatus === 'verified';
                    const isProfileBusy = Boolean(sub.studentProfileId && rowBusyId === sub.studentProfileId);
                    const isRecoveryBusy = rowBusyId === sub.id;

                    return (
                      <tr key={sub.id} className="hover:bg-gray-50/60">
                        <td className="py-2.5 px-3 font-semibold text-gray-900">{sub.studentName}</td>
                        <td className="py-2.5 px-3 font-mono text-gray-700">
                          {sub.enrollmentNumber || sub.studentId || '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          {sub.studentProfileId ? (
                            <div className="flex items-center gap-1.5">
                              <Badge variant={isVerified ? 'success' : 'warning'}>
                                {isVerified ? 'Verified' : 'Pending'}
                              </Badge>
                              <button
                                type="button"
                                disabled={isProfileBusy}
                                onClick={() =>
                                  void handleVerifyStudent(
                                    sub.studentProfileId!,
                                    sub.studentName,
                                    isVerified ? 'pending' : 'verified'
                                  )
                                }
                                className="text-[11px] font-semibold text-[#005075] hover:underline disabled:opacity-50"
                              >
                                {isVerified ? 'Reset' : 'Verify'}
                              </button>
                            </div>
                          ) : (
                            <span className="text-gray-400">Legacy</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-[#005075]">
                          {sub.studentReference}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <Badge variant={sub.evaluationStatus === 'published' ? 'success' : 'outline'}>
                              {sub.evaluationStatus || sub.sessionStatus || sub.status}
                            </Badge>
                            {sub.recoveryAuthorizedAt && (
                              <Badge variant="warning" className="text-[10px]">
                                Recovery Ready
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-gray-500">
                          {new Date(sub.startedAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {canAuthorizeRecovery && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isRecoveryBusy}
                                onClick={() => void handleAuthorizeRecovery(sub.id, sub.studentName)}
                                className="gap-1 text-xs h-7 border-amber-300 text-amber-800 hover:bg-amber-50"
                                title="Authorize candidate to re-enter this attempt from a restarted or replacement browser"
                              >
                                <RotateCcw className="w-3 h-3" />
                                {sub.recoveryAuthorizedAt ? 'Re-Authorize' : 'Authorize Recovery'}
                              </Button>
                            )}
                            <Link href={`/instructor/submissions/${sub.id}`}>
                              <Button size="sm" variant="outline" className="gap-1 text-xs h-7">
                                <ShieldCheck className="w-3 h-3 text-[#005075]" /> Review <ExternalLink className="w-3 h-3" />
                              </Button>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
