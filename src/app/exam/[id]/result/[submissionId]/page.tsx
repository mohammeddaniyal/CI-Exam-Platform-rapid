'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { ExamSubmission } from '@/types/exam';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  CheckCircle2,
  Award,
  Clock,
  ArrowRight,
  Home,
  Download,
  AlertTriangle,
  Copy,
  Check,
  ShieldCheck,
  Lock
} from 'lucide-react';

export default function ExamResultPage({
  params,
}: {
  params: Promise<{ id: string; submissionId: string }>;
}) {
  const { id, submissionId } = use(params);
  const [submission, setSubmission] = useState<ExamSubmission | null>(null);
  const [exam, setExam] = useState<any>(null);
  const [report, setReport] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function fetchResultWithRetry(retries = 3, delay = 400) {
      for (let attempt = 1; attempt <= retries; attempt++) {
        try {
          const res = await fetch(`/api/submissions/${submissionId}`);
          if (res.ok) {
            const data = await res.json();
            if (data.submission && isMounted) {
              setSubmission(data.submission);
              if (data.exam) setExam(data.exam);
              if (data.report) setReport(data.report);
              setErrorMsg(null);
              setIsLoading(false);
              return;
            }
          } else if (res.status === 401 || res.status === 403) {
            const errData = await res.json().catch(() => null);
            if (isMounted) {
              setErrorMsg(
                errData?.error ||
                  'Verification required. Please enter your Student Reference Number and Private Access Code at the Result Portal.'
              );
              setIsLoading(false);
            }
            return;
          }
        } catch {
          // Retry on network glitch
        }

        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, delay));
        }
      }

      if (isMounted) {
        setErrorMsg('The examination submission could not be retrieved.');
        setIsLoading(false);
      }
    }

    fetchResultWithRetry();

    return () => {
      isMounted = false;
    };
  }, [submissionId]);

  function copyReference(ref: string) {
    navigator.clipboard.writeText(ref);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-gray-500 text-sm">
        Verifying examination status...
      </div>
    );
  }

  if (!submission) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAFA]">
        <Card className="max-w-md w-full text-center p-6 space-y-4">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="text-lg font-bold text-gray-900">Submission Notice</h2>
          <p className="text-sm text-gray-600">
            {errorMsg || 'We could not load your submission details.'}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link href="/check-result">
              <Button size="sm" className="bg-[#FF5800] hover:bg-[#e04d00] text-white">
                Verify at Result Portal
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.location.reload()}
            >
              Retry Loading
            </Button>
            <Link href="/">
              <Button variant="ghost" size="sm">Return Home</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const isPublished = submission.evaluationStatus === 'published';
  const isPassed = submission.passed !== undefined ? submission.passed : (submission.percentage || 0) >= 60;

  // 1. UNDER EVALUATION VIEW: If not yet officially published, display secure pending notice
  if (!isPublished) {
    return (
      <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
        <header className="bg-[#0A1A2B] border-b border-[#18314E] text-white py-3.5 px-6">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <CodeImpactLogo size="md" theme="dark" />
            <Badge variant="warning" className="bg-amber-400/20 text-amber-200 border-amber-300/40">
              Under Evaluation
            </Badge>
          </div>
        </header>

        <main className="flex-1 max-w-xl mx-auto w-full px-6 py-10 flex flex-col justify-center">
          <Card className="text-center overflow-hidden shadow-sm">
            <div className="p-8 pb-6 space-y-5">
              <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                <Clock className="w-8 h-8" />
              </div>

              <div>
                <h1 className="text-2xl font-extrabold text-gray-900">
                  Assessment Under Evaluation
                </h1>
                <p className="text-sm text-gray-600 mt-1">
                  Thank you, <strong className="text-gray-900">{submission.studentName}</strong>. Your examination has been securely recorded.
                </p>
              </div>

              {/* Student Reference Card */}
              {submission.studentReference && (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-left space-y-2">
                  <div className="text-xs uppercase font-bold tracking-wider text-gray-500">
                    Your Student Reference Number
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-lg font-bold text-gray-900 tracking-wider">
                      {submission.studentReference}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyReference(submission.studentReference!)}
                      className="gap-1.5 text-xs h-8"
                    >
                      {copiedRef ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedRef ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <p className="text-[11px] text-gray-500 pt-1 border-t border-gray-200">
                    Keep this reference along with your Private Access Code to check results once published.
                  </p>
                </div>
              )}

              {/* Evaluation Explanation Notice */}
              <div className="text-left bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-900 space-y-1.5">
                <div className="font-bold flex items-center gap-1.5 text-blue-950">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  Instructor Rubric Review in Progress
                </div>
                <p className="text-blue-800 leading-relaxed text-[11.5px]">
                  Written descriptive responses and practical challenges require rigorous manual rubric evaluation by your instructor. Official scores, section breakdowns, and performance reports are published only after all manual components have been evaluated.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 space-y-3">
                <Link href="/check-result" className="block w-full">
                  <Button className="w-full gap-2 bg-[#FF5800] hover:bg-[#e04d00] text-white font-medium shadow-sm">
                    Go to Result Access Portal <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link href="/" className="block w-full">
                  <Button variant="outline" className="w-full gap-1.5 text-xs text-gray-600">
                    <Home className="w-3.5 h-3.5" /> Return to Home
                  </Button>
                </Link>
              </div>
            </div>

            <CardFooter className="justify-center border-t border-gray-100 bg-gray-50/50 py-3 text-xs text-gray-400">
              Code Impact &bull; Rigorous Curriculum Assessment
            </CardFooter>
          </Card>
        </main>

        <footer className="border-t border-gray-200 bg-white py-4 text-center text-xs text-gray-400">
          Code Impact &copy; 2026.
        </footer>
      </div>
    );
  }

  // 2. PUBLISHED RESULT VIEW: Official, finalized results
  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <header className="bg-[#0A1A2B] border-b border-[#18314E] text-white py-3.5 px-6">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <CodeImpactLogo size="md" theme="dark" />
          <Badge variant="success" className="bg-emerald-500/20 text-emerald-200 border-emerald-400/40">
            Published & Verified
          </Badge>
        </div>
      </header>

      <main className="flex-1 max-w-xl mx-auto w-full px-6 py-10 flex flex-col justify-center">
        <Card className="text-center overflow-hidden shadow-sm">
          <div className="p-8 pb-6 space-y-4">
            <div className="w-16 h-16 rounded-full bg-green-100 text-green-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <h1 className="text-2xl font-extrabold text-gray-900">
                Official Examination Scorecard
              </h1>
              <p className="text-sm text-gray-600 mt-1">
                Candidate: <strong className="text-gray-900">{submission.studentName}</strong>
                {submission.studentReference && (
                  <span className="text-gray-400 font-mono text-xs ml-2">
                    ({submission.studentReference})
                  </span>
                )}
              </p>
            </div>

            {/* Scorecard Box */}
            <div className="my-6 p-6 bg-gray-50 rounded-2xl border border-gray-200 space-y-3">
              <div className="text-xs uppercase font-bold tracking-wider text-gray-500">
                Final Assessment Score
              </div>
              <div className="text-4xl font-extrabold text-gray-900 tracking-tight">
                {submission.marksObtained} <span className="text-xl text-gray-400 font-normal">/ {submission.totalMarks}</span>
              </div>
              <div className="flex items-center justify-center gap-2">
                <span className="text-base font-bold text-blue-600">
                  {submission.percentage}%
                </span>
                <span className="text-gray-300">&bull;</span>
                <Badge variant={isPassed ? 'success' : 'error'}>
                  {isPassed ? 'PASSED' : 'NEEDS REVISION'}
                </Badge>
              </div>

              {/* Sub-scores: auto vs manual */}
              <div className="pt-2 border-t border-gray-200 grid grid-cols-2 gap-2 text-xs text-gray-500">
                <div>
                  Objective Score: <strong className="text-gray-800">{submission.autoMarksObtained ?? submission.marksObtained} pts</strong>
                </div>
                <div>
                  {report?.summary?.descriptive &&
                  (report?.summary?.practical?.totalChallenges ?? 0) === 0
                    ? 'Descriptive Score:'
                    : 'Practical Score:'}{' '}
                  <strong className="text-gray-800">{submission.manualMarksObtained ?? 0} pts</strong>
                </div>
              </div>
            </div>

            {/* Overall Instructor Feedback */}
            {(submission.overallFeedback || report?.overallFeedback) && (
              <div className="text-left rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-950 space-y-1">
                <div className="font-bold text-[#005075] uppercase tracking-wider text-[11px]">
                  Overall Instructor Feedback
                </div>
                <p className="leading-relaxed whitespace-pre-wrap">
                  {submission.overallFeedback || report?.overallFeedback}
                </p>
              </div>
            )}

            {/* Dynamic Section Performance Breakdown */}
            {report?.sectionBreakdown && Object.keys(report.sectionBreakdown).length > 0 && (
              <div className="text-left bg-white p-4 rounded-xl border border-gray-200 text-xs space-y-3">
                <div className="font-bold text-gray-900 uppercase tracking-wider text-[11px] flex items-center justify-between">
                  <span>Section Performance Breakdown</span>
                  <span className="text-gray-400 font-normal">
                    {Object.keys(report.sectionBreakdown).length} Sections
                  </span>
                </div>
                <div className="space-y-2.5">
                  {Object.values(report.sectionBreakdown).map((sec: any) => (
                    <div key={sec.sectionId} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <div className="truncate pr-2">
                          <span className="font-medium text-gray-800">{sec.title}</span>
                          <span className="text-gray-400 ml-1.5 text-[10px]">({sec.questionsCount} Qs)</span>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="font-bold text-gray-900">{sec.marksObtained} / {sec.marksAvailable} pts</span>
                          <span className="text-gray-500 ml-1.5 text-[11px] font-semibold">({sec.percentage}%)</span>
                        </div>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-1.5 rounded-full transition-all duration-300 ${
                            sec.percentage >= 80
                              ? 'bg-emerald-500'
                              : sec.percentage >= 50
                              ? 'bg-[#005075]'
                              : 'bg-amber-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, sec.percentage))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Timing Stats */}
            <div className="grid grid-cols-2 gap-3 text-left bg-white p-4 rounded-xl border border-gray-100 text-xs text-gray-600">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-gray-400" />
                <span>Time Used: <strong>{Math.round((submission.timeUsedSeconds || 0) / 60)} mins</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-gray-400" />
                <span>Result: <strong className="text-green-700">Official & Verified</strong></span>
              </div>
            </div>

            {/* Download PDF Action Card */}
            <div className="pt-3 space-y-2">
              <a
                href={`/api/reports/${submissionId}?type=student`}
                download
                className="block w-full"
              >
                <Button className="w-full gap-2 bg-[#FF5800] hover:bg-[#e04d00] text-white font-medium shadow-sm">
                  <Download className="w-4 h-4" /> Download Official PDF Report
                </Button>
              </a>
              <p className="text-[11px] text-gray-400">
                Official Code Impact Performance Report &bull; Traced directly to curriculum syllabus.
              </p>
            </div>
          </div>

          <CardFooter className="justify-center border-t border-gray-100 bg-gray-50/50 py-3">
            <Link href="/">
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-gray-600">
                <Home className="w-3.5 h-3.5" /> Return to Home
              </Button>
            </Link>
          </CardFooter>
        </Card>
      </main>

      <footer className="border-t border-gray-200 bg-white py-4 text-center text-xs text-gray-400">
        Code Impact &copy; 2026.
      </footer>
    </div>
  );
}
