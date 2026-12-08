'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PublicSessionSummary } from '@/types/exam';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Check,
  Clock,
  Copy,
  Key,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

interface JoinedCredentials {
  submissionId: string;
  studentReference: string;
  resultAccessCode: string;
  studentName: string;
  enrollmentNumber: string;
  examTitle: string;
  examId: string;
}

export function StudentSessionJoinClient({
  invitationToken,
  initialSession,
}: {
  invitationToken: string;
  initialSession: PublicSessionSummary | null;
}) {
  const router = useRouter();
  const session = initialSession;

  const [accessCode, setAccessCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [enrollmentNumber, setEnrollmentNumber] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [credentials, setCredentials] = useState<JoinedCredentials | null>(null);
  const [copiedState, setCopiedState] = useState<'ref' | 'code' | 'both' | null>(null);
  const [hasConfirmedSave, setHasConfirmedSave] = useState(false);
  const [hasAcknowledgedRules, setHasAcknowledgedRules] = useState(false);
  const [isProceeding, setIsProceeding] = useState(false);

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem(`ci_join_cred_${invitationToken}`);
      if (cached) {
        const parsed = JSON.parse(cached) as Partial<JoinedCredentials>;
        if (parsed.submissionId && parsed.studentReference && parsed.resultAccessCode && parsed.examId) {
          setCredentials({
            submissionId: parsed.submissionId,
            studentReference: parsed.studentReference,
            resultAccessCode: parsed.resultAccessCode,
            studentName: parsed.studentName || '',
            enrollmentNumber: parsed.enrollmentNumber || '',
            examTitle: parsed.examTitle || session?.examTitle || '',
            examId: parsed.examId,
          });
        }
      }
    } catch {
      // Ignore sessionStorage failures
    }
  }, [invitationToken, session?.examTitle]);

  useEffect(() => {
    if (credentials?.submissionId && credentials.examId) {
      router.prefetch(`/exam/${credentials.examId}/take`);
    }
  }, [credentials?.submissionId, credentials?.examId, router]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;

    setError(null);
    if (!accessCode.trim()) {
      setError('Session access code is required.');
      return;
    }
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (enrollmentNumber.trim().length < 2) {
      setError('Please enter your valid enrollment / roll number.');
      return;
    }

    setIsJoining(true);
    try {
      let attemptKey = '';
      const normEnroll = enrollmentNumber.trim().toUpperCase();
      const attemptKeyStorage = `ci_join_key_${invitationToken}_${normEnroll}`;
      try {
        attemptKey = sessionStorage.getItem(attemptKeyStorage) || '';
        if (!attemptKey) {
          attemptKey =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? `att-${crypto.randomUUID()}`
              : `att-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
          sessionStorage.setItem(attemptKeyStorage, attemptKey);
        }
      } catch {
        attemptKey = `att-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      }

      const res = await fetch('/api/sessions/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invitationToken,
          accessCode: accessCode.trim(),
          fullName: fullName.trim(),
          enrollmentNumber: enrollmentNumber.trim(),
          clientAttemptKey: attemptKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not validate invitation credentials.');
      }

      if (data.isExistingAttempt) {
        router.push(`/exam/${data.session.examId}/take?sub=${data.submission.id}`);
        return;
      }

      const newCreds: JoinedCredentials = {
        submissionId: data.submission.id,
        studentReference: data.studentReference,
        resultAccessCode: data.resultAccessCode,
        studentName: fullName.trim(),
        enrollmentNumber: enrollmentNumber.trim(),
        examTitle: data.session.examTitle,
        examId: data.session.examId,
      };

      try {
        sessionStorage.setItem(`ci_join_cred_${invitationToken}`, JSON.stringify(newCreds));
      } catch {
        // Ignore sessionStorage errors
      }

      setCredentials(newCreds);
      setIsJoining(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to enter examination session.');
      setIsJoining(false);
    }
  };

  const handleCopy = (val: string, field: 'ref' | 'code' | 'both') => {
    navigator.clipboard.writeText(val);
    setCopiedState(field);
    setTimeout(() => setCopiedState(null), 2500);
  };

  const handleProceedToTake = async () => {
    if (!credentials || isProceeding) return;
    setIsProceeding(true);

    const focusEnabled = session?.focusMode?.enabled ?? true;
    const requireFs = focusEnabled && (session?.focusMode?.requireFullscreen ?? true);
    let fullscreenOk = false;

    if (requireFs && typeof document !== 'undefined' && document.documentElement?.requestFullscreen) {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
        fullscreenOk = Boolean(document.fullscreenElement);
      } catch {
        fullscreenOk = false;
        try {
          sessionStorage.setItem(`ci_fs_blocked_${credentials.submissionId}`, '1');
        } catch {
          // Ignore storage error
        }
      }
    }

    try {
      const tabKey = `ci_tab_${credentials.examId}_${credentials.submissionId}`;
      let tabId = sessionStorage.getItem(tabKey);
      if (!tabId) {
        tabId = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        sessionStorage.setItem(tabKey, tabId);
      }
      await fetch(`/api/submissions/${credentials.submissionId}/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'enter',
          tabId,
          rulesAcknowledged: true,
          fullscreenActive: fullscreenOk,
        }),
      });
      sessionStorage.removeItem(`ci_join_cred_${invitationToken}`);
      if (credentials.enrollmentNumber) {
        sessionStorage.removeItem(
          `ci_join_key_${invitationToken}_${credentials.enrollmentNumber.trim().toUpperCase()}`
        );
      }
    } catch {
      // /take retries enter idempotently
    }

    router.push(`/exam/${credentials.examId}/take?sub=${credentials.submissionId}`);
  };

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAFA]">
        <Card className="max-w-md w-full text-center py-8 border-gray-200">
          <CardContent className="space-y-4">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
            <h2 className="text-xl font-bold text-[#05192F]">Invitation Invalid or Inactive</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              This examination invitation link is invalid or is not currently active. Please request an active invitation link from your instructor.
            </p>
            <div className="pt-2">
              <Link href="/">
                <Button variant="outline" size="sm">Return to Portal Home</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (session.status === 'closed') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAFA]">
        <Card className="max-w-md w-full text-center py-8 border-gray-200">
          <CardContent className="space-y-4">
            <Lock className="w-12 h-12 text-amber-600 mx-auto" />
            <h2 className="text-xl font-bold text-[#05192F]">Examination Session Closed</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              <strong>{session.examTitle}</strong> ({session.sessionTitle || 'Session'}) has been closed by{' '}
              <strong>{session.instructorName}</strong> and is no longer accepting new entries.
            </p>
            <div className="pt-2 flex justify-center gap-2">
              <Link href="/">
                <Button variant="outline" size="sm">Portal Home</Button>
              </Link>
              <Link href="/check-result">
                <Button size="sm" className="bg-[#005075] hover:bg-[#003b57] text-white">
                  Check Result
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <header className="bg-[#0A1A2B] border-b border-[#18314E] text-white py-3.5 px-6">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
          <CodeImpactLogo size="md" theme="dark" />
          <div className="flex items-center gap-2">
            {session.isDemo && (
              <Badge variant="warning" className="bg-amber-400/20 text-amber-200 border-amber-300/40">
                DEMO SESSION
              </Badge>
            )}
            <Badge className="bg-emerald-500/20 text-emerald-200 border-emerald-400/40">
              Session Active &bull; Invitation Verified
            </Badge>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-10">
        {credentials ? (
          <Card className="border-2 border-[#005075] shadow-md bg-white overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-[#05192F] to-[#005075] text-white p-6">
              <Badge className="w-fit bg-emerald-500 text-white border-none mb-2">
                Registration Verified
              </Badge>
              <CardTitle className="text-xl font-extrabold text-white">
                Save Your Result Check Credentials
              </CardTitle>
              <CardDescription className="text-slate-200 text-xs mt-1 leading-relaxed">
                Your Session Entry Access Code was used for joining this assessment. Save the personal credentials below to check your result at <strong>/check-result</strong> once published — your Result Access Code will not be displayed again.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6 space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 block">
                    Student Reference Number
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-lg font-mono font-extrabold text-[#05192F]">
                      {credentials.studentReference}
                    </code>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => handleCopy(credentials.studentReference, 'ref')}
                    >
                      {copiedState === 'ref' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </Button>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-orange-200 bg-orange-50/70 space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FF5800] block">
                    Private Result Access Code
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-lg font-mono font-extrabold text-[#FF5800]">
                      {credentials.resultAccessCode}
                    </code>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => handleCopy(credentials.resultAccessCode, 'code')}
                    >
                      {copiedState === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </Button>
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  handleCopy(
                    `CODE IMPACT RESULT CREDENTIALS\nExamination: ${credentials.examTitle}\nCandidate: ${credentials.studentName} (${credentials.enrollmentNumber})\nStudent Reference: ${credentials.studentReference}\nPrivate Result Access Code: ${credentials.resultAccessCode}`,
                    'both'
                  )
                }
                className="w-full gap-1.5 text-xs"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedState === 'both' ? 'Copied Both Result Credentials' : 'Copy Both Credentials'}
              </Button>

              <div className="space-y-2.5 pt-2 border-t border-gray-100 text-xs">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasConfirmedSave}
                    onChange={(e) => setHasConfirmedSave(e.target.checked)}
                    className="mt-0.5 rounded border-gray-300"
                  />
                  <span className="text-gray-700">
                    I have safely saved my <strong>Student Reference Number</strong> and{' '}
                    <strong>Private Result Access Code</strong>.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasAcknowledgedRules}
                    onChange={(e) => setHasAcknowledgedRules(e.target.checked)}
                    className="mt-0.5 rounded border-gray-300"
                  />
                  <span className="text-gray-700">
                    I understand my individual <strong>{session.durationMinutes}-minute</strong> timer begins now and stays strictly enforced in Focus Mode.
                  </span>
                </label>
              </div>

              <Button
                type="button"
                disabled={!hasConfirmedSave || !hasAcknowledgedRules || isProceeding}
                onClick={handleProceedToTake}
                className="w-full h-11 gap-2 bg-[#FF5800] hover:bg-[#e04d00] text-white font-semibold"
              >
                {isProceeding ? 'Entering Examination...' : 'Begin Examination'}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid md:grid-cols-5 gap-6">
            <div className="md:col-span-3 space-y-5">
              <div className="space-y-2">
                {session.sessionTitle && (
                  <Badge variant="steel" className="text-xs">
                    {session.sessionTitle}
                  </Badge>
                )}
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#05192F] tracking-tight">
                  {session.examTitle}
                </h1>
                <p className="text-sm text-gray-600 leading-relaxed">{session.examDescription}</p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <Card className="p-3.5 text-center border-gray-200">
                  <Clock className="w-4 h-4 text-[#FF5800] mx-auto mb-1" />
                  <div className="text-base font-bold text-[#05192F]">{session.durationMinutes} min</div>
                  <div className="text-[11px] text-gray-500">Your Personal Timer</div>
                </Card>
                <Card className="p-3.5 text-center border-gray-200">
                  <Award className="w-4 h-4 text-[#005075] mx-auto mb-1" />
                  <div className="text-base font-bold text-[#05192F]">{session.totalMarks} marks</div>
                  <div className="text-[11px] text-gray-500">{session.questionCount} questions</div>
                </Card>
                <Card className="p-3.5 text-center border-gray-200">
                  <UserCheck className="w-4 h-4 text-emerald-600 mx-auto mb-1" />
                  <div className="text-sm font-bold text-[#05192F] truncate">{session.instructorName}</div>
                  <div className="text-[11px] text-gray-500">Session Instructor</div>
                </Card>
              </div>

              <Card className="p-4 border-gray-200 bg-slate-50/70 text-xs text-gray-700 space-y-1.5">
                <div className="font-semibold text-[#05192F] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#005075]" /> Invitation-Based Entry Rules
                </div>
                <ul className="list-disc pl-4 space-y-1">
                  <li>Enter the exact Session Access Code provided by your instructor.</li>
                  <li>Use your official full name and enrollment / roll number accurately.</li>
                  <li>Your individual timer starts only after your registration is verified.</li>
                </ul>
              </Card>
            </div>

            <Card className="md:col-span-2 border-gray-200 shadow-sm bg-white h-fit">
              <CardHeader className="pb-3">
                <div className="w-9 h-9 rounded-lg bg-orange-100 text-[#FF5800] flex items-center justify-center mb-1">
                  <Key className="w-4 h-4" />
                </div>
                <CardTitle className="text-lg text-[#05192F]">Session Check-In</CardTitle>
                <CardDescription className="text-xs">
                  Verify your session access code and student identity.
                </CardDescription>
              </CardHeader>

              <CardContent>
                <form onSubmit={handleJoin} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-700 block">
                      Session Access Code *
                    </label>
                    <Input
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value)}
                      placeholder="e.g. 7K9P-X2MD"
                      required
                      className="font-mono uppercase tracking-wider"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-700 block">
                      Full Name *
                    </label>
                    <Input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-700 block">
                      Enrollment / Roll Number *
                    </label>
                    <Input
                      value={enrollmentNumber}
                      onChange={(e) => setEnrollmentNumber(e.target.value)}
                      placeholder="e.g. BBA-2026-042"
                      required
                    />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={isJoining}
                    className="w-full gap-1.5 bg-[#FF5800] hover:bg-[#e04d00] text-white font-semibold"
                  >
                    {isJoining ? 'Validating...' : 'Continue to Examination'}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
