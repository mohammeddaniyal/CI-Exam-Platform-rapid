'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Key,
  Award,
  Clock,
  Download,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Home,
  FileText,
  Search,
  BookOpen,
  HelpCircle,
  ShieldCheck,
  RotateCcw
} from 'lucide-react';

interface PublishedResult {
  examTitle: string;
  studentName: string;
  studentReference: string;
  totalMarks: number;
  marksObtained: number;
  autoMarksObtained: number;
  manualMarksObtained: number;
  percentage: number;
  passed: boolean;
  publishedAt: string;
  resultVersion: number;
  overallFeedback?: string;
  sectionSummaries: Array<{
    sectionId: string;
    title: string;
    totalQuestions: number;
    attemptedCount?: number;
    unansweredCount?: number;
    correctCount?: number;
    incorrectCount?: number;
    partiallyCorrectCount?: number;
    marksAvailable: number;
    marksAwarded: number;
    percentage: number;
    isPractical?: boolean;
    isDescriptive?: boolean;
  }>;
  topicBreakdown: Array<{
    topic: string;
    domain: string;
    totalQuestions: number;
    marksAvailable: number;
    marksAwarded: number;
    percentage: number;
  }>;
  strengths: string[];
  revisionAreas: string[];
  practicalResults: Array<{
    questionId: string;
    topic: string;
    concept: string;
    marksAvailable: number;
    marksAwarded: number;
    criteria?: Array<{ criterionId: string; title?: string; description: string; maxMarks: number; marksAwarded: number }>;
    feedback?: string;
  }>;
  descriptiveResults?: Array<{
    questionId: string;
    topic: string;
    concept: string;
    marksAvailable: number;
    marksAwarded: number;
    criteria?: Array<{ criterionId: string; title?: string; description: string; maxMarks: number; marksAwarded: number }>;
    feedback?: string;
  }>;
}

export default function CheckResultPage() {
  const [studentReference, setStudentReference] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Verification results
  const [underEvaluation, setUnderEvaluation] = useState<{
    studentName: string;
    studentReference: string;
    examTitle: string;
    message: string;
  } | null>(null);

  const [publishedResult, setPublishedResult] = useState<{
    submissionId: string;
    examId: string;
    result: PublishedResult;
  } | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentReference.trim() || !accessCode.trim()) {
      setError('Please provide both your Student Reference Number and Private Access Code.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setUnderEvaluation(null);
    setPublishedResult(null);

    try {
      const res = await fetch('/api/results/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentReference: studentReference.trim(),
          accessCode: accessCode.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Unable to verify credentials. Please check your details and try again.');
      }

      if (data.status === 'under_evaluation') {
        setUnderEvaluation({
          studentName: data.studentName,
          studentReference: data.studentReference,
          examTitle: data.examTitle,
          message: data.message,
        });
      } else if (data.status === 'disqualified') {
        setError(
          data.message ||
            'This examination attempt was disqualified by the instructor and cannot be published.'
        );
      } else if (data.status === 'published') {
        setPublishedResult({
          submissionId: data.submissionId,
          examId: data.examId,
          result: data.result,
        });
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred during verification.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setUnderEvaluation(null);
    setPublishedResult(null);
    setError(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      {/* Top Header */}
      <header className="bg-[#0A1A2B] border-b border-[#18314E] text-white py-3.5 px-6">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link href="/">
            <CodeImpactLogo size="md" theme="dark" />
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button variant="ghost" size="sm" className="text-xs text-slate-200 hover:text-white hover:bg-white/10 gap-1.5">
                <Home className="w-3.5 h-3.5" /> Home
              </Button>
            </Link>
            <span className="text-xs font-semibold uppercase tracking-wider text-orange-300 bg-[#FF5800]/20 px-2.5 py-1 rounded-full border border-[#FF5800]/40">
              Result Portal
            </span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-10">
        {publishedResult ? (
          /* ========================================================= */
          /* PUBLISHED SCORECARD VIEW                                  */
          /* ========================================================= */
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 text-xs text-gray-600"
                onClick={handleReset}
              >
                <Search className="w-3.5 h-3.5" /> Check Another Result
              </Button>

              <a
                href={`/api/reports/${publishedResult.submissionId}?type=student`}
                download
              >
                <Button size="sm" className="gap-2 text-xs bg-[#FF5800] hover:bg-[#e04d00] text-white font-semibold shadow-xs">
                  <Download className="w-4 h-4" /> Download Official PDF Report
                </Button>
              </a>
            </div>

            {/* Score Overview Card */}
            <Card className="border-gray-200 shadow-md bg-white overflow-hidden">
              <CardHeader className="bg-gradient-to-r from-[#05192F] via-[#0a2744] to-[#05192F] text-white p-6 sm:p-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#FF5800]">
                      Official Examination Result
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
                      {publishedResult.result.studentName}
                    </h1>
                    <p className="text-blue-100/90 text-xs mt-1">
                      Examination: <strong className="text-white">{publishedResult.result.examTitle}</strong> &bull; Reference:{' '}
                      <span className="font-mono bg-white/10 px-2 py-0.5 rounded text-white font-semibold">
                        {publishedResult.result.studentReference}
                      </span>
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <Badge
                      variant={publishedResult.result.passed ? 'success' : 'error'}
                      className="text-xs px-2.5 py-1 uppercase tracking-wider font-bold"
                    >
                      {publishedResult.result.passed ? 'Passed Examination' : 'Needs Revision'}
                    </Badge>
                    <div className="text-[11px] text-blue-200 mt-1 font-mono">
                      Published: {publishedResult.result.publishedAt ? new Date(publishedResult.result.publishedAt).toLocaleDateString() : 'Official'}
                    </div>
                  </div>
                </div>
              </CardHeader>

              {/* Numerical Metrics Grid */}
              <CardContent className="p-6 sm:p-8 space-y-8">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 text-center">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 block">
                      Total Score
                    </span>
                    <div className="text-2xl sm:text-3xl font-black text-gray-900 mt-1">
                      {publishedResult.result.marksObtained}{' '}
                      <span className="text-xs font-normal text-gray-400">/ {publishedResult.result.totalMarks}</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-orange-200 bg-orange-50/40 text-center">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-orange-900 block">
                      Percentage
                    </span>
                    <div className="text-2xl sm:text-3xl font-black text-[#FF5800] mt-1">
                      {publishedResult.result.percentage}%
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 text-center">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 block">
                      Objective Auto-Score
                    </span>
                    <div className="text-xl sm:text-2xl font-bold text-gray-800 mt-1">
                      {publishedResult.result.autoMarksObtained} <span className="text-xs text-gray-400">pts</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 text-center">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 block">
                      {publishedResult.result.descriptiveResults &&
                      publishedResult.result.descriptiveResults.length > 0 &&
                      publishedResult.result.practicalResults.length === 0
                        ? 'Descriptive Rubric Score'
                        : 'Practical Rubric Score'}
                    </span>
                    <div className="text-xl sm:text-2xl font-bold text-[#005075] mt-1">
                      {publishedResult.result.manualMarksObtained} <span className="text-xs text-gray-400">pts</span>
                    </div>
                  </div>
                </div>

                {/* Overall Instructor Feedback */}
                {publishedResult.result.overallFeedback && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-950 space-y-1.5">
                    <div className="font-bold text-[#005075] uppercase tracking-wider text-[11px]">
                      Overall Instructor Feedback
                    </div>
                    <p className="leading-relaxed whitespace-pre-wrap">
                      {publishedResult.result.overallFeedback}
                    </p>
                  </div>
                )}

                {/* Manual Assessment Feedback Breakdown (Practical & Descriptive) */}
                {(() => {
                  const descItems = publishedResult.result.descriptiveResults || [];
                  const pracItems = publishedResult.result.practicalResults || [];
                  const manualItems = [
                    ...pracItems.map((item) => ({ ...item, kind: 'practical' as const })),
                    ...descItems.map((item) => ({ ...item, kind: 'descriptive' as const })),
                  ];
                  if (manualItems.length === 0) return null;
                  const heading =
                    pracItems.length > 0 && descItems.length === 0
                      ? `Practical Coding Evaluations (${pracItems.length})`
                      : descItems.length > 0 && pracItems.length === 0
                      ? `Descriptive Written Evaluations (${descItems.length})`
                      : `Manual Rubric Evaluations (${manualItems.length})`;

                  return (
                    <div className="space-y-4 pt-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-2">
                        <Award className="w-4 h-4 text-indigo-600" />
                        {heading}
                      </h3>

                      <div className="space-y-3">
                        {manualItems.map((pr, idx) => (
                          <div
                            key={pr.questionId}
                            className="p-4 rounded-xl border border-gray-200 bg-white space-y-3 shadow-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-gray-900">
                                {pr.kind === 'descriptive' ? `Report #${idx + 1}` : `Task #${idx + 1}`}: {pr.topic} &mdash; {pr.concept}
                              </span>
                              <Badge variant="default" className="bg-indigo-50 text-indigo-800 border-indigo-200">
                                {pr.marksAwarded} / {pr.marksAvailable} pts
                              </Badge>
                            </div>

                            {pr.criteria && pr.criteria.length > 0 && (
                              <div className="grid gap-1.5 pt-1">
                                {pr.criteria.map((c) => (
                                  <div
                                    key={c.criterionId}
                                    className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded bg-gray-50 border border-gray-100 gap-3"
                                  >
                                    <span className="text-gray-700 text-[11px]">
                                      {c.title ? (
                                        <>
                                          <strong className="text-gray-900">{c.title}:</strong> {c.description}
                                        </>
                                      ) : (
                                        c.description
                                      )}
                                    </span>
                                    <span className="font-semibold text-gray-900 text-[11px] shrink-0">
                                      {c.marksAwarded} / {c.maxMarks} pts
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {pr.feedback && (
                              <div className="text-xs bg-blue-50/60 p-3 rounded-lg border border-blue-100 text-blue-950">
                                <span className="font-bold block text-blue-900 text-[11px] mb-0.5">
                                  Instructor Feedback:
                                </span>
                                <p className="leading-relaxed">{pr.feedback}</p>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Section-Wise Breakdown Table */}
                {publishedResult.result.sectionSummaries.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#005075]" />
                      Section-Wise Performance ({publishedResult.result.sectionSummaries.length} Sections)
                    </h3>

                    <div className="border border-gray-200 rounded-xl overflow-hidden shadow-2xs">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-50/80 border-b border-gray-200 text-gray-500 font-bold uppercase tracking-wider text-[10px]">
                          <tr>
                            <th className="py-2.5 px-4">Section</th>
                            <th className="py-2.5 px-3 text-center">Questions</th>
                            <th className="py-2.5 px-3 text-center">Attempted</th>
                            <th className="py-2.5 px-3 text-center">Correct</th>
                            <th className="py-2.5 px-3 text-center">Incorrect</th>
                            <th className="py-2.5 px-4 text-right">Marks Obtained</th>
                            <th className="py-2.5 px-4 text-right">Percentage</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {publishedResult.result.sectionSummaries.map((sec) => (
                            <tr key={sec.sectionId} className="hover:bg-gray-50/50">
                              <td className="py-2.5 px-4 font-semibold text-gray-900">
                                <div className="flex items-center gap-2">
                                  <span>{sec.title}</span>
                                  {sec.isPractical && (
                                    <Badge variant="brand" className="text-[10px] px-1.5 py-0">Practical</Badge>
                                  )}
                                  {sec.isDescriptive && (
                                    <Badge variant="brand" className="text-[10px] px-1.5 py-0">Descriptive</Badge>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-center text-gray-600">{sec.totalQuestions}</td>
                              <td className="py-2.5 px-3 text-center text-gray-600">{sec.attemptedCount ?? (sec.totalQuestions - (sec.unansweredCount || 0))}</td>
                              <td className="py-2.5 px-3 text-center font-semibold text-emerald-600">{sec.correctCount ?? 0}</td>
                              <td className="py-2.5 px-3 text-center font-semibold text-red-600">{sec.incorrectCount ?? 0}</td>
                              <td className="py-2.5 px-4 text-right font-bold text-gray-900">
                                {sec.marksAwarded} <span className="text-gray-400 font-normal">/ {sec.marksAvailable}</span>
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold">
                                <span className={sec.percentage >= 80 ? 'text-emerald-700' : sec.percentage >= 50 ? 'text-[#005075]' : 'text-amber-700'}>
                                  {sec.percentage}%
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : underEvaluation ? (
          /* ========================================================= */
          /* UNDER EVALUATION NOTICE                                   */
          /* ========================================================= */
          <div className="max-w-xl mx-auto space-y-6">
            <Card className="border-amber-200 shadow-md bg-white overflow-hidden">
              <CardHeader className="bg-amber-500 text-white p-6 sm:p-8 text-center">
                <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-3">
                  <Clock className="w-7 h-7 text-white" />
                </div>
                <CardTitle className="text-2xl font-extrabold text-white">
                  Examination Under Evaluation
                </CardTitle>
                <CardDescription className="text-amber-100 text-xs mt-1">
                  Your answers have been securely received and are being assessed.
                </CardDescription>
              </CardHeader>

              <CardContent className="p-6 sm:p-8 space-y-5">
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Candidate Name:</span>
                    <span className="font-bold text-gray-900">{underEvaluation.studentName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Student Reference Number:</span>
                    <span className="font-mono font-bold text-blue-900 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      {underEvaluation.studentReference}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Examination:</span>
                    <span className="font-semibold text-gray-800">{underEvaluation.examTitle}</span>
                  </div>
                </div>

                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-950 space-y-1.5 leading-relaxed">
                  <strong className="block text-amber-900 text-sm font-bold">Assessment In Progress</strong>
                  <p>
                    Your objective questions have been scored. Any descriptive written responses or practical challenges in this examination require personal review and rubric grading by your instructor.
                  </p>
                  <p>
                    Please check back once your instructor has finalized and published the results. Keep your <strong>Private Access Code</strong> safe to view your marks.
                  </p>
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <Button
                    onClick={handleReset}
                    variant="outline"
                    className="w-full gap-2 text-sm"
                  >
                    <Search className="w-4 h-4" /> Check Another Reference
                  </Button>
                  <Link href="/" className="block w-full">
                    <Button variant="ghost" className="w-full text-xs text-gray-500">
                      Return to Home
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          /* ========================================================= */
          /* CREDENTIAL ENTRY VERIFICATION FORM                        */
          /* ========================================================= */
          <div className="max-w-md mx-auto space-y-6">
            <div className="text-center space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
                Check Your Examination Result
              </h1>
              <p className="text-xs sm:text-sm text-gray-500">
                Enter your Student Reference Number and Private Access Code to access your score.
              </p>
            </div>

            <Card className="border-gray-200 shadow-md bg-white">
              <CardContent className="p-6 sm:p-8 space-y-5">
                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg flex items-start gap-2 leading-relaxed">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleVerify} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                      Student Reference Number
                    </label>
                    <Input
                      placeholder="e.g. CI-2026-7KM9P"
                      required
                      value={studentReference}
                      onChange={(e) => setStudentReference(e.target.value)}
                      className="font-mono text-base uppercase"
                    />
                    <p className="text-[11px] text-gray-400 mt-1">
                      Provided on your credential card upon registration.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                      Private Access Code
                    </label>
                    <Input
                      type="text"
                      placeholder="e.g. 7K9P-X2MD"
                      required
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value)}
                      className="font-mono text-base uppercase"
                    />
                    <p className="text-[11px] text-gray-400 mt-1">
                      The confidential 8-character code saved before taking the exam.
                    </p>
                  </div>

                  <div className="pt-2">
                    <Button
                      type="submit"
                      size="lg"
                      className="w-full gap-2 text-base font-semibold bg-[#FF5800] hover:bg-[#e04d00] text-white shadow-sm"
                      isLoading={isLoading}
                    >
                      View Result <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                </form>

                <div className="pt-2 border-t border-gray-100 text-center">
                  <p className="text-[11px] text-gray-400">
                    Lost your Private Access Code? Contact your instructor to regenerate your code.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white py-4 text-center text-xs text-gray-400">
        Code Impact &copy; 2026. Secure Examination Evaluation &amp; Reporting.
      </footer>
    </div>
  );
}
