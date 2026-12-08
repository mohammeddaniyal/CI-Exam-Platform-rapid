'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { StudentExamSummary } from '@/types/exam';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Clock,
  Award,
  BookOpen,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Key,
  Copy,
  Check,
  Lock,
  AlertTriangle,
} from 'lucide-react';

interface GeneratedCredentials {
  submissionId: string;
  studentReference: string;
  accessCode: string;
  studentName: string;
  examTitle: string;
}

export function StudentExamEntryClient({
  examId,
  initialSummary,
  invitationRequired = false,
  resumableSubmissionId,
}: {
  examId: string;
  initialSummary: StudentExamSummary | null;
  invitationRequired?: boolean;
  resumableSubmissionId?: string;
}) {
  const router = useRouter();
  const session = initialSummary;

  // Student registration inputs
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(
    initialSummary ? null : 'Examination not found or not currently active.'
  );

  // Credential presentation state
  const [credentials, setCredentials] = useState<GeneratedCredentials | null>(null);
  const [copiedState, setCopiedState] = useState<'ref' | 'code' | 'both' | null>(null);
  const [hasConfirmedSave, setHasConfirmedSave] = useState(false);
  const [hasAcknowledgedRules, setHasAcknowledgedRules] = useState(false);
  const [isProceeding, setIsProceeding] = useState(false);

  // Restore active credential display surviving refresh in this browser tab
  useEffect(() => {
    try {
      const cached = sessionStorage.getItem(`ci_cred_${examId}`);
      if (cached) {
        const parsed = JSON.parse(cached) as Partial<GeneratedCredentials>;
        if (parsed.submissionId && parsed.studentReference && parsed.accessCode) {
          setCredentials({
            submissionId: parsed.submissionId,
            studentReference: parsed.studentReference,
            accessCode: parsed.accessCode,
            studentName: parsed.studentName || '',
            examTitle: parsed.examTitle || session?.title || '',
          });
        }
      }
    } catch {
      // Ignore sessionStorage read errors
    }
  }, [examId, session?.title]);

  // Prefetch the exam workspace route once credentials are displayed so transition feels instant
  useEffect(() => {
    if (credentials?.submissionId) {
      router.prefetch(`/exam/${examId}/take`);
    }
  }, [credentials?.submissionId, examId, router]);

  // Register candidate & generate credentials
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setError('Student name is required to begin the examination.');
      return;
    }

    setIsStarting(true);
    setError(null);

    try {
      let attemptKey = '';
      try {
        attemptKey = sessionStorage.getItem(`ci_attempt_key_${examId}`) || '';
        if (!attemptKey) {
          attemptKey =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? `att-${crypto.randomUUID()}`
              : `att-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
          sessionStorage.setItem(`ci_attempt_key_${examId}`, attemptKey);
        }
      } catch {
        attemptKey = `att-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
      }

      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examId,
          studentName: studentName.trim(),
          studentEmail: studentEmail.trim() || undefined,
          clientAttemptKey: attemptKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start examination submission.');
      }

      if (data.isExistingAttempt) {
        router.push(`/exam/${examId}/take?sub=${data.submission.id}`);
        return;
      }

      const newCreds: GeneratedCredentials = {
        submissionId: data.submission.id,
        studentReference: data.studentReference,
        accessCode: data.accessCode,
        studentName: studentName.trim(),
        examTitle: session?.title || 'Code Impact Examination',
      };

      try {
        sessionStorage.setItem(`ci_cred_${examId}`, JSON.stringify(newCreds));
      } catch {
        // Fallback if sessionStorage unavailable
      }

      setCredentials(newCreds);
      setIsStarting(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to start examination.');
      setIsStarting(false);
    }
  };

  const handleCopy = (text: string, type: 'ref' | 'code' | 'both') => {
    navigator.clipboard.writeText(text);
    setCopiedState(type);
    setTimeout(() => setCopiedState(null), 2500);
  };

  const handleCopyBoth = () => {
    if (!credentials) return;
    const combined = [
      `CODE IMPACT EXAMINATION CREDENTIALS`,
      `---------------------------------`,
      `Examination: ${credentials.examTitle}`,
      `Candidate: ${credentials.studentName}`,
      `Student Reference: ${credentials.studentReference}`,
      `Private Access Code: ${credentials.accessCode}`,
      `---------------------------------`,
      `Save both credentials. You will need them to check your results at /check-result once published.`,
    ].join('\n');
    handleCopy(combined, 'both');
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
          // Ignore sessionStorage failures
        }
      }
    }

    try {
      const tabKey = `ci_tab_${examId}_${credentials.submissionId}`;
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
      sessionStorage.removeItem(`ci_cred_${examId}`);
    } catch {
      // Safe fallback; /take handles session enter idempotently
    }

    router.push(`/exam/${examId}/take?sub=${credentials.submissionId}`);
  };

  if (invitationRequired) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAFA]">
        <Card className="max-w-md w-full text-center py-8 border-gray-200">
          <CardContent className="space-y-4">
            <Lock className="w-12 h-12 text-[#FF5800] mx-auto" />
            <h2 className="text-xl font-bold text-[#05192F]">Examination Invitation Required</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              Direct access to examinations is disabled. Please open the unique invitation link and access code shared by your instructor to begin.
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

  if (resumableSubmissionId && session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAFA]">
        <Card className="max-w-md w-full text-center py-8 border-gray-200">
          <CardContent className="space-y-4">
            <ShieldCheck className="w-12 h-12 text-[#005075] mx-auto" />
            <h2 className="text-xl font-bold text-[#05192F]">Active Attempt Detected</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              You already have a verified session entry for <strong>{session.title}</strong>.
            </p>
            <div className="pt-2">
              <Link href={`/exam/${examId}/take?sub=${resumableSubmissionId}`}>
                <Button className="gap-2 bg-[#FF5800] hover:bg-[#e04d00] text-white text-xs font-semibold">
                  Resume Examination <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAFA]">
        <Card className="max-w-md w-full text-center py-8">
          <CardContent className="space-y-4">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
            <h2 className="text-xl font-bold text-gray-900">Examination Unavailable</h2>
            <p className="text-sm text-gray-600">
              {error || 'Examination not found or not currently active.'}
            </p>
            <div className="pt-2">
              <Button onClick={() => router.refresh()} variant="outline" size="sm">
                Try Again
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      {/* Top Simple Brand Bar */}
      <header className="bg-[#0A1A2B] border-b border-[#18314E] text-white py-3.5 px-6">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <CodeImpactLogo size="md" theme="dark" />
          <span className="text-xs font-semibold uppercase tracking-wider text-orange-300 bg-[#FF5800]/20 px-2.5 py-1 rounded-full border border-[#FF5800]/40">
            Official Examination
          </span>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-10 flex flex-col justify-center">
        {credentials ? (
          <Card className="border-gray-200 shadow-md overflow-hidden bg-white">
            <CardHeader className="bg-gradient-to-r from-[#05192F] via-[#0a2744] to-[#05192F] text-white p-6 sm:p-8">
              <div className="flex items-center gap-2.5 text-orange-200 text-xs font-bold uppercase tracking-wider">
                <Lock className="w-4 h-4 text-[#FF5800]" />
                Examination Attempt Initialized
              </div>
              <CardTitle className="text-2xl sm:text-3xl font-extrabold text-white mt-2">
                Your Examination Credentials
              </CardTitle>
              <CardDescription className="text-blue-100 text-sm mt-1.5 leading-relaxed">
                Candidate: <strong className="text-white">{credentials.studentName}</strong> &bull; {credentials.examTitle}
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6 sm:p-8 space-y-6">
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-950">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="font-bold text-amber-900 text-sm">Save These Credentials Immediately</span>
                  <p className="text-amber-900/90 leading-relaxed">
                    You will need both your <strong>Student Reference Number</strong> and your <strong>Private Access Code</strong> to check your final examination result after evaluation. For security, your Private Access Code cannot be recovered once you proceed.
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 flex flex-col justify-between space-y-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Student Reference Number
                    </span>
                    <div className="mt-1 font-mono text-xl font-extrabold text-gray-900 tracking-wider">
                      {credentials.studentReference}
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1">
                      Public attempt identifier. Appears on your audit reports.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full gap-1.5 text-xs font-medium"
                    onClick={() => handleCopy(credentials.studentReference, 'ref')}
                  >
                    {copiedState === 'ref' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-green-600" /> Copied Reference
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-gray-500" /> Copy Reference
                      </>
                    )}
                  </Button>
                </div>

                <div className="p-4 rounded-xl border-2 border-[#005075]/30 bg-[#005075]/5 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#005075]">
                        Private Access Code
                      </span>
                      <Badge variant="warning" className="text-[10px] px-1.5 py-0">Secret</Badge>
                    </div>
                    <div className="mt-1 font-mono text-xl font-extrabold text-[#005075] tracking-widest">
                      {credentials.accessCode}
                    </div>
                    <p className="text-[11px] text-[#005075]/80 mt-1">
                      Keep confidential. Authorizes access to your published result.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full gap-1.5 text-xs font-medium border-[#005075]/30 text-[#005075] hover:bg-[#005075]/10"
                    onClick={() => handleCopy(credentials.accessCode, 'code')}
                  >
                    {copiedState === 'code' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-green-600" /> Copied Access Code
                      </>
                    ) : (
                      <>
                        <Key className="w-3.5 h-3.5 text-[#005075]" /> Copy Access Code
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full gap-2 text-xs text-gray-700 bg-gray-100 hover:bg-gray-200"
                  onClick={handleCopyBoth}
                >
                  {copiedState === 'both' ? (
                    <>
                      <Check className="w-4 h-4 text-green-600" /> Copied Both Credentials to Clipboard
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-gray-500" /> Copy Both Credentials to Clipboard
                    </>
                  )}
                </Button>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs text-slate-800">
                <div className="flex items-center gap-2 font-bold text-[#05192F] text-sm">
                  <ShieldCheck className="w-4 h-4 text-[#005075]" />
                  Examination Focus Mode &amp; Conduct Rules
                </div>
                <ul className="list-disc list-inside space-y-1 text-slate-700 leading-relaxed">
                  {session.focusMode?.enabled && session.focusMode?.requireFullscreen && (
                    <li>
                      <strong>Browser Fullscreen:</strong> Fullscreen mode is required during this examination. Leaving fullscreen will be logged.
                    </li>
                  )}
                  <li>
                    <strong>Tab Switching Monitoring:</strong> Switching browser tabs or hiding the exam window is recorded for instructor review.
                  </li>
                  <li>
                    <strong>Violation Policy:</strong>{' '}
                    {session.focusMode?.violationPolicy === 'auto_submit_on_second'
                      ? 'First violation triggers a formal warning; a second violation automatically submits your saved answers.'
                      : 'First violation triggers a warning; additional violations flag your session for instructor review.'}
                  </li>
                  <li>
                    <strong>Connection Handling:</strong> Brief network disconnections are logged separately from violations and your autosaved answers remain protected.
                  </li>
                </ul>
              </div>

              <div className="pt-2 border-t border-gray-200 space-y-3">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    checked={hasConfirmedSave}
                    onChange={(e) => setHasConfirmedSave(e.target.checked)}
                  />
                  <span className="text-xs text-gray-700 leading-relaxed">
                    I confirm that I have safely copied or recorded my <strong>Student Reference Number</strong> and <strong>Private Access Code</strong>, and understand I will need both to access my results.
                  </span>
                </label>

                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-[#FF5800] focus:ring-[#FF5800]"
                    checked={hasAcknowledgedRules}
                    onChange={(e) => setHasAcknowledgedRules(e.target.checked)}
                  />
                  <span className="text-xs text-gray-700 leading-relaxed">
                    I acknowledge the <strong>Examination Focus Rules</strong> (fullscreen, tab-switch recording, and violation policy) and am ready to begin.
                  </span>
                </label>
              </div>

              <div className="pt-2">
                <Button
                  size="lg"
                  className="w-full gap-2 text-base font-semibold bg-[#FF5800] hover:bg-[#e04d00] text-white shadow-xs"
                  disabled={!hasConfirmedSave || !hasAcknowledgedRules || isProceeding}
                  isLoading={isProceeding}
                  onClick={handleProceedToTake}
                >
                  Start Examination in Focus Mode <ArrowRight className="w-4 h-4" />
                </Button>
                {(!hasConfirmedSave || !hasAcknowledgedRules) && (
                  <p className="text-[11px] text-center text-gray-400 mt-2">
                    Please confirm both checkboxes above before starting the examination.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-gray-200 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-gray-50/70 border-b border-gray-200 p-6 sm:p-8">
              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
                  {session.title}
                </h1>
                {session.description && (
                  <p className="text-sm text-gray-600 leading-relaxed">
                    {session.description}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3 pt-5 mt-4 border-t border-gray-200/80 text-center">
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                  <div className="flex items-center justify-center gap-1.5 text-xs text-gray-500 mb-0.5">
                    <Clock className="w-4 h-4 text-blue-600" /> Duration
                  </div>
                  <span className="text-base font-bold text-gray-900">{session.durationMinutes} mins</span>
                </div>
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                  <div className="flex items-center justify-center gap-1.5 text-xs text-gray-500 mb-0.5">
                    <BookOpen className="w-4 h-4 text-blue-600" /> Questions
                  </div>
                  <span className="text-base font-bold text-gray-900">{session.questionCount}</span>
                </div>
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                  <div className="flex items-center justify-center gap-1.5 text-xs text-gray-500 mb-0.5">
                    <Award className="w-4 h-4 text-blue-600" /> Total Marks
                  </div>
                  <span className="text-base font-bold text-gray-900">{session.totalMarks} pts</span>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 sm:p-8 space-y-6">
              <div className="rounded-lg bg-blue-50/50 border border-blue-100 p-4 text-xs text-blue-950 space-y-1.5">
                <h4 className="font-bold flex items-center gap-1.5 text-blue-900">
                  <ShieldCheck className="w-4 h-4 text-blue-600" /> Examination Instructions
                </h4>
                <p className="text-blue-900/80 leading-relaxed">
                  {session.instructions}
                </p>
                <ul className="list-disc list-inside text-blue-800/80 space-y-0.5 pt-1">
                  <li>The system generates unique credentials for your attempt upon registration.</li>
                  <li>Your countdown timer begins immediately upon clicking &quot;Proceed to Examination&quot;.</li>
                  <li>Answers are automatically saved as you write and select options.</li>
                  <li>You can mark questions for review and navigate freely between sections.</li>
                </ul>
              </div>

              {session.sections && session.sections.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Examination Sections ({session.sections.length})
                  </h4>
                  <div className="grid gap-2">
                    {session.sections.map((sec) => (
                      <div
                        key={sec.id}
                        className="p-3 rounded-lg border border-gray-200 bg-gray-50/60 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-bold text-gray-800">{sec.title}</span>
                          {sec.description && (
                            <p className="text-[11px] text-gray-500 mt-0.5">{sec.description}</p>
                          )}
                        </div>
                        <span className="font-semibold text-blue-700 shrink-0 ml-3 bg-white px-2 py-1 rounded border border-gray-200">
                          {sec.questionCount} {sec.questionCount === 1 ? 'Q' : 'Qs'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {!session.availability?.available ? (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 space-y-1.5 text-xs">
                  <div className="font-bold flex items-center gap-2 text-sm text-red-800">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    Examination Entry Currently Unavailable
                  </div>
                  <p>{session.availability?.reason || 'New student entries are currently disabled for this examination.'}</p>
                </div>
              ) : (
                <>
                  {session.isPaused && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                      <span>This examination is currently paused by the instructor. Your timer will remain paused once you register until resumed.</span>
                    </div>
                  )}

                  <form onSubmit={handleRegister} className="space-y-4 pt-2">
                    <div className="border-t border-gray-200 pt-4">
                      <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider text-xs">
                        Candidate Registration
                      </h3>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Enter your details to generate your examination reference and access code.
                      </p>
                    </div>

                    <Input
                      label="Full Name *"
                      placeholder="Enter your first and last name"
                      required
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                    />

                    <Input
                      label="Email Address (Optional)"
                      type="email"
                      placeholder="e.g. name@example.com"
                      value={studentEmail}
                      onChange={(e) => setStudentEmail(e.target.value)}
                    />

                    <div className="pt-2">
                      <Button type="submit" size="lg" className="w-full gap-2 text-base bg-[#FF5800] hover:bg-[#e04d00] text-white shadow-xs" isLoading={isStarting}>
                        Generate Credentials &amp; Review Rules <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </form>
                </>
              )}
            </CardContent>
          </Card>
        )}
      </main>

      <footer className="border-t border-gray-200 bg-white py-4 text-center text-xs text-gray-400">
        Code Impact &copy; 2026. Secure Assessment Environment.
      </footer>
    </div>
  );
}
