'use client';

import React, { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { StudentExamSession } from '@/types/exam';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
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
  FileText
} from 'lucide-react';

interface GeneratedCredentials {
  submissionId: string;
  studentReference: string;
  accessCode: string;
  studentName: string;
  examTitle: string;
}

export default function StudentExamLandingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [session, setSession] = useState<StudentExamSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Student registration inputs
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [isStarting, setIsStarting] = useState(false);

  // Credential presentation state
  const [credentials, setCredentials] = useState<GeneratedCredentials | null>(null);
  const [copiedState, setCopiedState] = useState<'ref' | 'code' | 'both' | null>(null);
  const [hasConfirmedSave, setHasConfirmedSave] = useState(false);

  // 1. Load exam payload and check for tab-persisted credentials
  useEffect(() => {
    async function loadExam() {
      try {
        const res = await fetch(`/api/exams/${id}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load examination.');
        }
        setSession(data.session);

        // Check for active credential display surviving refresh in this browser tab
        try {
          const cached = sessionStorage.getItem(`ci_cred_${id}`);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed.submissionId && parsed.studentReference && parsed.accessCode) {
              setCredentials(parsed);
            }
          }
        } catch {
          // Ignore sessionStorage read errors
        }
      } catch (err: any) {
        setError(err.message || 'Error loading examination.');
      } finally {
        setIsLoading(false);
      }
    }
    loadExam();
  }, [id]);

  // 2. Register candidate & generate credentials
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setError('Student name is required to begin the examination.');
      return;
    }

    setIsStarting(true);
    setError(null);

    try {
      // Client-side attempt key for idempotent retry
      const attemptKey = `att-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examId: id,
          studentName: studentName.trim(),
          studentEmail: studentEmail.trim() || undefined,
          clientAttemptKey: attemptKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to initialize examination session.');
      }

      const creds: GeneratedCredentials = {
        submissionId: data.submission.id,
        studentReference: data.studentReference,
        accessCode: data.accessCode,
        studentName: data.submission.studentName,
        examTitle: session?.title || 'Code Impact Examination',
      };

      setCredentials(creds);
      try {
        sessionStorage.setItem(`ci_cred_${id}`, JSON.stringify(creds));
      } catch {
        // Ignore storage write issues
      }
    } catch (err: any) {
      setError(err.message || 'Could not register for examination.');
    } finally {
      setIsStarting(false);
    }
  };

  // 3. Copy credential helpers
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

  // 4. Proceed to actual examination taking interface
  const handleProceedToTake = () => {
    if (!credentials) return;
    try {
      sessionStorage.removeItem(`ci_cred_${id}`);
    } catch {
      // Ignore
    }
    router.push(`/exam/${id}/take?sub=${credentials.submissionId}`);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-gray-500 text-sm">
        Loading examination details...
      </div>
    );
  }

  if (error && !session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAFA]">
        <Card className="max-w-md w-full text-center py-8">
          <CardContent className="space-y-4">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
            <h2 className="text-xl font-bold text-gray-900">Examination Unavailable</h2>
            <p className="text-sm text-gray-600">{error}</p>
            <div className="pt-2">
              <Button onClick={() => window.location.reload()} variant="outline" size="sm">
                Try Again
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!session) return null;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      {/* Top Simple Brand Bar */}
      <header className="border-b border-gray-200 bg-white py-4 px-6">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <CodeImpactLogo size="md" />
          <span className="text-xs font-semibold uppercase tracking-wider text-[#FF5800] bg-orange-50 px-2.5 py-1 rounded-full border border-orange-200">
            Official Examination
          </span>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-10 flex flex-col justify-center">
        {credentials ? (
          /* ========================================================= */
          /* DEDICATED CREDENTIAL DISPLAY SCREEN                      */
          /* ========================================================= */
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
                Candidate: <strong className="text-white">{credentials.studentName}</strong> • {credentials.examTitle}
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6 sm:p-8 space-y-6">
              {/* Critical Notice Banner */}
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-950">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="font-bold text-amber-900 text-sm">Save These Credentials Immediately</span>
                  <p className="text-amber-900/90 leading-relaxed">
                    You will need both your <strong>Student Reference Number</strong> and your <strong>Private Access Code</strong> to check your final examination result after evaluation. For security, your Private Access Code cannot be recovered once you proceed.
                  </p>
                </div>
              </div>

              {/* Two Credential Display Cards */}
              <div className="grid sm:grid-cols-2 gap-4">
                {/* 1. Student Reference Number */}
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

                {/* 2. Private Access Code */}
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

              {/* Copy Both Shortcut */}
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

              {/* Confirmation Checkbox */}
              <div className="pt-2 border-t border-gray-200">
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
              </div>

              {/* Proceed Action */}
              <div className="pt-2">
                <Button
                  size="lg"
                  className="w-full gap-2 text-base font-semibold bg-[#FF5800] hover:bg-[#e04d00] text-white shadow-xs"
                  disabled={!hasConfirmedSave}
                  onClick={handleProceedToTake}
                >
                  Proceed to Examination <ArrowRight className="w-4 h-4" />
                </Button>
                {!hasConfirmedSave && (
                  <p className="text-[11px] text-center text-gray-400 mt-2">
                    Please check the confirmation box above to start the examination.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          /* ========================================================= */
          /* REGISTRATION SCREEN                                       */
          /* ========================================================= */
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

              {/* Exam Quick Specs */}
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
                  <span className="text-base font-bold text-gray-900">{session.questions.length}</span>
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
              {/* Instructions */}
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

              {/* Sections Overview */}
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
                          {sec.questionIds.length} {sec.questionIds.length === 1 ? 'Q' : 'Qs'}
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

              {/* Candidate Registration Form */}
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
                    Generate Credentials &amp; Begin <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </form>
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
