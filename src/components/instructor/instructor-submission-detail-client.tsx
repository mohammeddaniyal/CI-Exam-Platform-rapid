'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type {
  ExamSubmission,
  InstructorSubmissionAuditSummary,
  InstructorSubmissionExamMeta,
} from '@/types/exam';
import type { QuestionEvaluationResult } from '@/types/question';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { QuestionContent } from '@/components/content/question-content';
import {
  SessionControlPanel,
  type SessionControlPanelPayload,
} from '@/components/instructor/session-control-panel';
import { SessionStatusBadge } from '@/components/instructor/session-status-badge';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Save,
  Code2,
  Eye,
  EyeOff,
  Check,
  ChevronDown,
  ChevronUp,
  Key,
  Copy,
  Globe,
  RotateCcw,
  BookOpen,
  Layers,
} from 'lucide-react';

// Dynamically load heavy code viewer/beautifier and sandboxed preview iframe runtime ONLY on demand
const LazyCodeReviewViewer = dynamic(
  () => import('@/components/content/code-review-viewer').then((m) => m.CodeReviewViewer),
  {
    ssr: false,
    loading: () => (
      <div className="h-[360px] rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-gray-500">
        Loading code viewer...
      </div>
    ),
  }
);

const LazyLiveCodePreview = dynamic(
  () => import('@/components/exam/live-code-preview').then((m) => m.LiveCodePreview),
  {
    ssr: false,
    loading: () => (
      <div className="h-[325px] rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-center text-xs text-gray-500">
        Loading sandboxed preview...
      </div>
    ),
  }
);

function buildInitialRubrics(submission: ExamSubmission) {
  const initialScores: Record<string, Record<string, number>> = {};
  const initialFeedback: Record<string, string> = {};

  if (submission.practicalGrades) {
    for (const [qId, grade] of Object.entries(submission.practicalGrades)) {
      initialScores[qId] = grade.criteriaMarks || {};
      if (grade.feedback) {
        initialFeedback[qId] = grade.feedback;
      }
    }
  }

  return { initialScores, initialFeedback };
}

export function InstructorSubmissionDetailClient({
  submissionId,
  initialSubmission,
  initialExam,
  initialAuditSummary,
  initialControlPayload,
  initialFetchedAtMs,
}: {
  submissionId: string;
  initialSubmission: ExamSubmission | null;
  initialExam: InstructorSubmissionExamMeta | null;
  initialAuditSummary: InstructorSubmissionAuditSummary | null;
  initialControlPayload: SessionControlPanelPayload | null;
  initialFetchedAtMs: number;
}) {
  const [submission, setSubmission] = useState<ExamSubmission | null>(initialSubmission);
  const exam = initialExam;
  const [auditSummary, setAuditSummary] = useState<InstructorSubmissionAuditSummary | null>(
    initialAuditSummary
  );

  const initRubrics = initialSubmission
    ? buildInitialRubrics(initialSubmission)
    : { initialScores: {}, initialFeedback: {} };
  const [rubricScores, setRubricScores] = useState<Record<string, Record<string, number>>>(
    initRubrics.initialScores
  );
  const [instructorFeedback, setInstructorFeedback] = useState<Record<string, string>>(
    initRubrics.initialFeedback
  );
  const [overallFeedbackText, setOverallFeedbackText] = useState<string>(
    initialSubmission?.overallFeedback || ''
  );
  const [isSavingOverallFeedback, setIsSavingOverallFeedback] = useState(false);

  const [isSaving, setIsSaving] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isReopening, setIsReopening] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isVerifyingStudent, setIsVerifyingStudent] = useState(false);
  const [isAuthorizingRecovery, setIsAuthorizingRecovery] = useState(false);
  const [regeneratedCode, setRegeneratedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Lazy practical inspection & preview states (0 iframes & 0 beautifiers mounted on initial load)
  const [openCodeIds, setOpenCodeIds] = useState<Record<string, boolean>>({});
  const [openPreviewIds, setOpenPreviewIds] = useState<Record<string, boolean>>({});

  // Lazy objective audit state (loaded only when instructor expands Objective Questions Audit)
  const [showObjectiveDetails, setShowObjectiveDetails] = useState(false);
  const [objectiveQuestions, setObjectiveQuestions] = useState<QuestionEvaluationResult[] | null>(
    null
  );
  const [isLoadingObjectiveAudit, setIsLoadingObjectiveAudit] = useState(false);
  const [objectiveAuditError, setObjectiveAuditError] = useState<string | null>(null);

  if (!submission || !exam) {
    return (
      <div className="py-20 text-center space-y-4">
        <p className="text-sm text-gray-600">Candidate submission not found.</p>
        <Link href="/instructor/submissions">
          <Button variant="outline" size="sm">
            Back to Submissions
          </Button>
        </Link>
      </div>
    );
  }

  const practicalQuestions = auditSummary?.practicalQuestions || [];
  const descriptiveQuestions = auditSummary?.descriptiveQuestions || [];
  const manualQuestions = [...practicalQuestions, ...descriptiveQuestions];
  const objectiveCount = auditSummary?.objectiveQuestionCount ?? 0;
  const hasMissingInstructorPracticalGrades = manualQuestions.some(
    (q) => !submission.practicalGrades?.[q.questionId]
  );
  const isPublished = submission.evaluationStatus === 'published';
  const isReadyToPublish =
    !hasMissingInstructorPracticalGrades &&
    (submission.evaluationStatus === 'ready_to_publish' ||
      (manualQuestions.length === 0 && submission.evaluationStatus === 'auto_graded'));
  const isUnderReview = submission.evaluationStatus === 'under_review';
  const isPendingReview = Boolean(
    hasMissingInstructorPracticalGrades ||
      submission.isPendingReview ||
      submission.evaluationStatus === 'needs_manual_review' ||
      submission.evaluationStatus === 'pending_review'
  );

  const toggleObjectiveAudit = async () => {
    const nextOpen = !showObjectiveDetails;
    setShowObjectiveDetails(nextOpen);
    if (!nextOpen || objectiveQuestions !== null || isLoadingObjectiveAudit) {
      return;
    }

    setIsLoadingObjectiveAudit(true);
    setObjectiveAuditError(null);
    try {
      const res = await fetch(`/api/submissions/${submissionId}?objectiveOnly=1`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load objective audit.');
      }
      setObjectiveQuestions(data.objectiveQuestions || []);
    } catch (err: unknown) {
      setObjectiveAuditError(
        err instanceof Error ? err.message : 'Unable to load objective question breakdown.'
      );
    } finally {
      setIsLoadingObjectiveAudit(false);
    }
  };

  const toggleAllPracticals = (open: boolean) => {
    const nextState: Record<string, boolean> = {};
    for (const q of practicalQuestions) {
      nextState[q.questionId] = open;
    }
    setOpenCodeIds(nextState);
    setOpenPreviewIds(nextState);
  };

  const anyPracticalInspectOpen = practicalQuestions.some(
    (q) => openCodeIds[q.questionId] || openPreviewIds[q.questionId]
  );

  const handleScoreChange = (qId: string, criterionId: string, value: number, maxMarks: number) => {
    const validVal = Number.isNaN(value) ? 0 : Math.max(0, Math.min(maxMarks, value));
    setRubricScores((prev) => ({
      ...prev,
      [qId]: {
        ...(prev[qId] || {}),
        [criterionId]: validVal,
      },
    }));
  };

  const handleSaveGrade = async (qId: string) => {
    setIsSaving(qId);
    setSaveSuccess(null);
    try {
      const criteriaMarks = rubricScores[qId] || {};
      const feedback = instructorFeedback[qId] || '';

      const res = await fetch(`/api/submissions/${submissionId}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId: qId,
          criteriaMarks,
          feedback,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save practical grade');
      }

      setSubmission(data.submission);
      if (data.report) {
        const results = (data.report.questionResults || []) as QuestionEvaluationResult[];
        const nextPracticals = results.filter((q) => q.type === 'practical');
        const nextDescriptive = results.filter((q) => q.type === 'descriptive');
        setAuditSummary({
          sectionSummaries: data.report.sectionSummaries || [],
          practicalQuestions: nextPracticals,
          descriptiveQuestions: nextDescriptive,
          objectiveQuestionCount:
            results.length - nextPracticals.length - nextDescriptive.length,
        });
      }
      setSaveSuccess(qId);
      setTimeout(() => setSaveSuccess(null), 4000);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error saving practical grade');
    } finally {
      setIsSaving(null);
    }
  };

  const handleSaveOverallFeedback = async () => {
    setIsSavingOverallFeedback(true);
    setSaveSuccess(null);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_overall_feedback',
          overallFeedback: overallFeedbackText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save overall instructor feedback.');
      }
      setSubmission(data.submission);
      setOverallFeedbackText(data.submission?.overallFeedback || '');
      setSaveSuccess('__overall_feedback__');
      setTimeout(() => setSaveSuccess(null), 4000);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error saving overall instructor feedback');
    } finally {
      setIsSavingOverallFeedback(false);
    }
  };

  const handleFinalizeEvaluation = async () => {
    if (
      !confirm(
        'Are you sure you want to finalize this practical evaluation? Once finalized, the result will become ready for publication.'
      )
    ) {
      return;
    }

    setIsFinalizing(true);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'finalize' }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to finalize evaluation');
      }

      setSubmission(data.submission);
      alert('Examination evaluation finalized. Result is now READY TO PUBLISH.');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error finalizing evaluation');
    } finally {
      setIsFinalizing(false);
    }
  };

  const handlePublishResult = async () => {
    if (
      !confirm(
        'Are you sure you want to publish this result? Once published, the student will be able to access their final score at /check-result.'
      )
    ) {
      return;
    }

    setIsPublishing(true);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'publish' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to publish result.');
      }
      setSubmission(data.submission);
      alert('Examination result published successfully.');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error publishing result');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleReopenResult = async () => {
    const reason = prompt('Enter a reason for reopening this published result for correction:');
    if (reason === null) return;

    setIsReopening(true);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reopen', reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reopen result.');
      }
      setSubmission(data.submission);
      alert('Result reopened for correction. You may now modify rubric marks and re-finalize.');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error reopening result');
    } finally {
      setIsReopening(false);
    }
  };

  const handleRegenerateCode = async () => {
    if (
      !confirm(
        'Regenerate Private Access Code? This will immediately invalidate the student’s previous access code.'
      )
    ) {
      return;
    }

    setIsRegenerating(true);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'regenerate_access_code' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to regenerate access code.');
      }
      setSubmission(data.submission);
      setRegeneratedCode(data.newAccessCode);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error regenerating access code');
    } finally {
      setIsRegenerating(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      {regeneratedCode && (
        <div className="p-4 rounded-xl bg-amber-50 border-2 border-amber-300 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-bold text-sm text-amber-900">
              <Key className="w-4 h-4 text-amber-600" />
              New Private Access Code Generated
            </div>
            <p className="text-xs text-amber-800">
              Communicate this code directly to <strong>{submission.studentName}</strong>. For security, it cannot be displayed again.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono font-extrabold text-base bg-white px-3 py-1.5 rounded-lg border border-amber-300 text-amber-950">
              {regeneratedCode}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="text-xs gap-1 border-amber-300 bg-white"
              onClick={() => {
                navigator.clipboard.writeText(regeneratedCode);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 2000);
              }}
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5 text-gray-600" />}
              {copiedCode ? 'Copied' : 'Copy'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-xs text-amber-800 hover:bg-amber-100"
              onClick={() => setRegeneratedCode(null)}
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {/* Back button and breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href="/instructor/submissions">
            <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-gray-600">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Submissions
            </Button>
          </Link>
          <Link
            href={`/instructor/exams/${exam.id}/monitor${
              submission.examSessionId
                ? `?sessionId=${encodeURIComponent(submission.examSessionId)}`
                : ''
            }`}
          >
            <Button variant="outline" size="sm" className="gap-1.5 text-xs text-[#005075]">
              <Activity className="w-3.5 h-3.5" /> Live Monitor
            </Button>
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs text-amber-800 border-amber-200 hover:bg-amber-50"
            onClick={handleRegenerateCode}
            disabled={isRegenerating}
          >
            <Key className="w-3.5 h-3.5" /> {isRegenerating ? 'Generating...' : 'Regenerate Access Code'}
          </Button>

          {submission.studentProfileId && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs text-[#005075] border-blue-200 hover:bg-blue-50"
              disabled={isVerifyingStudent}
              onClick={async () => {
                if (!submission.studentProfileId) return;
                setIsVerifyingStudent(true);
                const nextStatus =
                  submission.studentVerificationStatus === 'verified' ? 'pending' : 'verified';
                try {
                  const res = await fetch(
                    `/api/instructor/students/${submission.studentProfileId}/verify`,
                    {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        status: nextStatus,
                        sessionId: submission.examSessionId,
                      }),
                    }
                  );
                  if (res.ok) {
                    setSubmission((prev) =>
                      prev ? { ...prev, studentVerificationStatus: nextStatus } : prev
                    );
                    setSaveSuccess(
                      nextStatus === 'verified'
                        ? 'Student identity verified.'
                        : 'Student verification reset to pending.'
                    );
                  } else {
                    const errData = await res.json().catch(() => null);
                    alert(errData?.error || 'Failed to update student identity verification.');
                  }
                } finally {
                  setIsVerifyingStudent(false);
                }
              }}
            >
              {isVerifyingStudent
                ? 'Updating...'
                : submission.studentVerificationStatus === 'verified'
                ? 'Reset Verification'
                : 'Verify Student Identity'}
            </Button>
          )}

          {submission.status === 'in_progress' &&
            !['submitted', 'force_submitted', 'expired', 'disqualified', 'suspended'].includes(
              submission.sessionStatus || ''
            ) && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs text-amber-800 border-amber-300 hover:bg-amber-50"
                disabled={isAuthorizingRecovery}
                onClick={async () => {
                  setIsAuthorizingRecovery(true);
                  try {
                    const res = await fetch(
                      `/api/instructor/submissions/${submission.id}/recover`,
                      { method: 'POST' }
                    );
                    const data = await res.json().catch(() => null);
                    if (res.ok && data?.submission) {
                      setSubmission(data.submission);
                      setSaveSuccess(
                        'Cross-device attempt recovery authorized. Candidate can rejoin using their session link and code.'
                      );
                    } else {
                      alert(data?.error || 'Failed to authorize attempt recovery.');
                    }
                  } finally {
                    setIsAuthorizingRecovery(false);
                  }
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {isAuthorizingRecovery
                  ? 'Authorizing...'
                  : submission.recoveryAuthorizedAt
                  ? 'Recovery Authorized'
                  : 'Authorize Recovery'}
              </Button>
            )}

          <a href={`/api/reports/${submissionId}?type=instructor`} download>
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <FileText className="w-3.5 h-3.5" /> Instructor Audit (PDF)
            </Button>
          </a>
          <a href={`/api/reports/${submissionId}?type=student`} download>
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <Download className="w-3.5 h-3.5" /> Student Report (PDF)
            </Button>
          </a>

          {submission.sessionStatus !== 'disqualified' &&
            !isPublished &&
            !isReadyToPublish &&
            (isPendingReview ||
              isUnderReview ||
              submission.evaluationStatus === 'finalized' ||
              (manualQuestions.length > 0 && submission.evaluationStatus === 'auto_graded')) && (
            <Button
              size="sm"
              onClick={handleFinalizeEvaluation}
              disabled={isFinalizing}
              className="gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Check className="w-3.5 h-3.5" /> {isFinalizing ? 'Finalizing...' : 'Finalize Assessment'}
            </Button>
          )}

          {submission.sessionStatus !== 'disqualified' && isReadyToPublish && (
            <Button
              size="sm"
              onClick={handlePublishResult}
              disabled={isPublishing}
              className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              <Globe className="w-3.5 h-3.5" /> {isPublishing ? 'Publishing...' : 'Publish Result'}
            </Button>
          )}

          {isPublished && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleReopenResult}
              disabled={isReopening}
              className="gap-1.5 text-xs text-gray-700 border-gray-300 hover:bg-gray-100"
            >
              <RotateCcw className="w-3.5 h-3.5" /> {isReopening ? 'Reopening...' : 'Reopen for Correction'}
            </Button>
          )}
        </div>
      </div>

      {/* Main Submission Summary (Rendered Immediately Before Optional Previews) */}
      <Card className="overflow-hidden border-gray-200 shadow-sm">
        <div className="p-6 bg-white border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold text-gray-900">{submission.studentName}</h1>
              {(submission.isDemo || submission.id.startsWith('demo-sub-')) && (
                <Badge variant="warning" className="bg-amber-100 text-amber-900 border-amber-300">
                  DEMO DATA (Local Sandbox)
                </Badge>
              )}
              {submission.sessionStatus && (
                <SessionStatusBadge status={submission.sessionStatus} />
              )}
              {submission.studentProfileId && (
                <Badge variant={submission.studentVerificationStatus === 'verified' ? 'success' : 'warning'}>
                  {submission.studentVerificationStatus === 'verified' ? 'Identity Verified' : 'Identity Pending'}
                </Badge>
              )}
              {submission.recoveryAuthorizedAt && (
                <Badge variant="warning">Recovery Authorized</Badge>
              )}
              {submission.sessionStatus === 'disqualified' || submission.status === 'in_progress' ? null : isPublished ? (
                <Badge variant="success">Published (v{submission.resultVersion || 1})</Badge>
              ) : isReadyToPublish ? (
                <Badge variant="default" className="bg-blue-600 text-white">Ready to Publish</Badge>
              ) : isUnderReview ? (
                <Badge variant="warning" className="bg-purple-100 text-purple-800 border-purple-200">Under Review</Badge>
              ) : isPendingReview ? (
                <Badge variant="warning">Pending Manual Review</Badge>
              ) : (
                <Badge variant="default">Evaluated</Badge>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Examination: <strong className="text-gray-800">{exam.title}</strong> &bull; Submission ID: <code className="bg-gray-100 px-1 py-0.5 rounded text-[11px]">{submission.id}</code>
              {submission.examSessionId && (
                <>
                  {' '}
                  &bull; Session: <code className="bg-gray-100 px-1 py-0.5 rounded text-[11px]">{submission.examSessionId}</code>
                </>
              )}
            </p>
          </div>

          <div className="text-right">
            <div className="text-2xl font-extrabold text-gray-900">
              {submission.marksObtained ?? 0} <span className="text-sm font-normal text-gray-400">/ {submission.totalMarks}</span>
            </div>
            <div className="text-xs font-semibold text-blue-600">
              {submission.percentage ?? 0}% &bull; {submission.passed ? 'PASSED' : 'NEEDS REVISION'}
            </div>
          </div>
        </div>

        <div className="p-6 bg-gray-50/50 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-gray-500 block">
              {submission.enrollmentNumber ? 'Enrollment / Roll No.' : 'Candidate Email'}
            </span>
            <span className="font-semibold text-gray-800">
              {submission.enrollmentNumber || submission.studentEmail || 'None provided'}
            </span>
          </div>
          <div>
            <span className="text-gray-500 block">Student Reference</span>
            <span className="font-mono font-bold text-blue-900 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 inline-block mt-0.5">
              {submission.studentReference || submission.studentId || 'None'}
            </span>
          </div>
          <div>
            <span className="text-gray-500 block">Auto-Scored (Objective)</span>
            <span className="font-semibold text-gray-800">{submission.autoMarksObtained ?? 0} pts</span>
          </div>
          <div>
            <span className="text-gray-500 block">
              {descriptiveQuestions.length > 0 && practicalQuestions.length === 0
                ? 'Manually Scored (Descriptive)'
                : 'Manually Scored (Practical)'}
            </span>
            <span className="font-semibold text-gray-800">{submission.manualMarksObtained ?? 0} pts</span>
          </div>
        </div>
      </Card>

      {/* Live Session Controls (Pre-hydrated via SSR, zero duplicate /control fetch on mount) */}
      <SessionControlPanel
        submissionId={submissionId}
        initialPayload={initialControlPayload}
        initialFetchedAtMs={initialFetchedAtMs}
        onSubmissionUpdated={(updatedSub) => setSubmission(updatedSub)}
      />

      {/* Section Performance Audit Summary */}
      {auditSummary?.sectionSummaries && auditSummary.sectionSummaries.length > 0 && (
        <Card className="overflow-hidden border-gray-200 shadow-sm">
          <CardHeader className="bg-gray-50 border-b border-gray-100 py-3.5 px-6">
            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#005075]" />
              <span>Section Performance Audit ({auditSummary.sectionSummaries.length} Sections)</span>
            </CardTitle>
            <CardDescription className="text-xs text-gray-500">
              Breakdown of student attempts, marks awarded, and accuracy across examination sections
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50/80 border-b border-gray-200 text-gray-500 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-2.5 px-5">Section</th>
                    <th className="py-2.5 px-3 text-center">Questions</th>
                    <th className="py-2.5 px-3 text-center">Attempted</th>
                    <th className="py-2.5 px-3 text-center">Correct</th>
                    <th className="py-2.5 px-3 text-center">Incorrect</th>
                    <th className="py-2.5 px-4 text-right">Marks Obtained</th>
                    <th className="py-2.5 px-5 text-right">Percentage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {auditSummary.sectionSummaries.map((sec) => (
                    <tr key={sec.sectionId} className="hover:bg-gray-50/60 transition-colors">
                      <td className="py-2.5 px-5 font-semibold text-gray-900">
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
                      <td className="py-2.5 px-3 text-center text-gray-600">{sec.totalQuestions || sec.questionsCount}</td>
                      <td className="py-2.5 px-3 text-center text-gray-600">{sec.attemptedCount ?? (sec.totalQuestions - (sec.unansweredCount || 0))}</td>
                      <td className="py-2.5 px-3 text-center font-semibold text-emerald-600">{sec.correctCount ?? 0}</td>
                      <td className="py-2.5 px-3 text-center font-semibold text-red-600">{sec.incorrectCount ?? 0}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-gray-900">
                        {sec.marksObtained} <span className="text-gray-400 font-normal">/ {sec.marksAvailable}</span>
                      </td>
                      <td className="py-2.5 px-5 text-right font-bold">
                        <span className={sec.percentage >= 80 ? 'text-emerald-700' : sec.percentage >= 50 ? 'text-[#005075]' : 'text-amber-700'}>
                          {sec.percentage}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Manual Evaluation Section: Practical Coding Tasks & Descriptive Written Responses */}
      {manualQuestions.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Code2 className="w-5 h-5 text-blue-600" />
                {practicalQuestions.length > 0 && descriptiveQuestions.length === 0
                  ? `Practical Coding Tasks (${practicalQuestions.length})`
                  : descriptiveQuestions.length > 0 && practicalQuestions.length === 0
                  ? `Descriptive Written Assessment (${descriptiveQuestions.length})`
                  : `Manual Rubric Assessments (${manualQuestions.length})`}
              </h2>
              <span className="text-xs text-gray-500">
                {descriptiveQuestions.length > 0 && practicalQuestions.length === 0
                  ? 'Review written responses and score each criterion against the grading rubric.'
                  : 'Score student submissions against predefined rubrics.'}
              </span>
            </div>
            {practicalQuestions.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => toggleAllPracticals(!anyPracticalInspectOpen)}
                className="gap-1.5 text-xs self-start sm:self-auto"
              >
                {anyPracticalInspectOpen ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" /> Collapse All Code &amp; Previews
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-[#005075]" /> Load All Code &amp; Previews
                  </>
                )}
              </Button>
            )}
          </div>

          {manualQuestions.map((q, idx) => {
            const isDescriptive = q.type === 'descriptive';
            const descriptiveResponse =
              isDescriptive && typeof q.studentAnswer === 'string' ? q.studentAnswer : '';
            const descriptiveWordCount = descriptiveResponse.trim()
              ? descriptiveResponse.trim().split(/\s+/).length
              : 0;
            const studentCode =
              !isDescriptive && q.studentAnswer && typeof q.studentAnswer === 'object' && !Array.isArray(q.studentAnswer)
                ? (q.studentAnswer as { html?: string; css?: string })
                : { html: '', css: '' };
            const htmlLen = (studentCode.html || '').length;
            const cssLen = (studentCode.css || '').length;
            const isCodeOpen = Boolean(openCodeIds[q.questionId]);
            const isPreviewOpen = Boolean(openPreviewIds[q.questionId]);

            const instructorGrade = submission.practicalGrades?.[q.questionId];
            const qRubric = rubricScores[q.questionId] || {};
            const qFeedback =
              instructorFeedback[q.questionId] ??
              (instructorGrade?.feedback || '');
            const criteria = q.criterionResults || [];
            // Never fall back to student-derived evaluation marks unless an instructor PracticalGradeRecord exists
            const currentTotalAwarded = criteria.reduce(
              (sum, c) =>
                sum +
                (qRubric[c.criterionId] ??
                  (instructorGrade ? instructorGrade.criteriaMarks?.[c.criterionId] ?? 0 : 0)),
              0
            );

            return (
              <Card key={q.questionId} className="border-gray-200 overflow-hidden shadow-sm">
                <CardHeader className="bg-gray-50 border-b border-gray-200 py-3 px-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-sm font-bold text-gray-900">
                        {isDescriptive ? `Descriptive Report #${idx + 1}` : `Task #${idx + 1}`}: {q.topic} &mdash; {q.concept}
                      </CardTitle>
                      <CardDescription className="text-xs text-gray-500 mt-0.5">
                        Question ID: {q.questionId} &bull; Maximum Marks: {q.marksAvailable} pts
                      </CardDescription>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-gray-700">
                        Marks Awarded: {currentTotalAwarded} / {q.marksAvailable} pts
                      </span>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-6 space-y-5">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                      Problem Statement
                    </h3>
                    <div className="text-xs text-gray-800 bg-gray-50 p-3.5 rounded-lg border border-gray-200 font-medium">
                      <QuestionContent statement={q.statement || q.explanation} />
                    </div>
                  </div>

                  {isDescriptive ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                          Candidate Written Response
                        </h3>
                        <span className="text-[11px] font-mono text-gray-500">
                          {descriptiveWordCount} {descriptiveWordCount === 1 ? 'word' : 'words'} &bull; {descriptiveResponse.length} chars
                        </span>
                      </div>
                      {descriptiveResponse.trim().length > 0 ? (
                        <div className="p-4 rounded-xl border border-slate-200 bg-white text-sm text-gray-900 leading-relaxed whitespace-pre-wrap max-h-[420px] overflow-y-auto">
                          {descriptiveResponse}
                        </div>
                      ) : (
                        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/60 text-xs text-amber-900 italic">
                          No written response submitted by candidate.
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Lazy Code & Live Preview On-Demand Toolbar */}
                      {(() => {
                        const isCPractical = q.domain === 'c';
                        return (
                          <>
                            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="text-xs text-slate-700 flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-slate-900">Submitted Practical Workspace:</span>
                                {isCPractical ? (
                                  <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-slate-200">
                                    main.c: {htmlLen} chars
                                  </span>
                                ) : (
                                  <>
                                    <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-slate-200">
                                      HTML: {htmlLen} chars
                                    </span>
                                    <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-slate-200">
                                      CSS: {cssLen} chars
                                    </span>
                                  </>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={isCodeOpen ? 'secondary' : 'outline'}
                                  onClick={() =>
                                    setOpenCodeIds((prev) => ({
                                      ...prev,
                                      [q.questionId]: !prev[q.questionId],
                                    }))
                                  }
                                  className="gap-1.5 text-xs"
                                >
                                  <Code2 className="w-3.5 h-3.5 text-[#FF5800]" />
                                  {isCodeOpen
                                    ? 'Hide Code'
                                    : isCPractical
                                    ? 'Inspect C Source Code'
                                    : 'Inspect Source Code'}
                                </Button>

                                {!isCPractical && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={isPreviewOpen ? 'secondary' : 'outline'}
                                    onClick={() =>
                                      setOpenPreviewIds((prev) => ({
                                        ...prev,
                                        [q.questionId]: !prev[q.questionId],
                                      }))
                                    }
                                    className="gap-1.5 text-xs border-[#005075]/30 text-[#005075]"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    {isPreviewOpen ? 'Close Live Preview' : 'Load Live Preview'}
                                  </Button>
                                )}

                                {!isCPractical && (!isCodeOpen || !isPreviewOpen) && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      setOpenCodeIds((prev) => ({ ...prev, [q.questionId]: true }));
                                      setOpenPreviewIds((prev) => ({ ...prev, [q.questionId]: true }));
                                    }}
                                    className="text-xs text-[#005075]"
                                  >
                                    Open Side-by-Side
                                  </Button>
                                )}
                              </div>
                            </div>

                            {(isCodeOpen || (!isCPractical && isPreviewOpen)) && (
                              <div
                                className={`grid grid-cols-1 ${
                                  isCodeOpen && !isCPractical && isPreviewOpen ? 'lg:grid-cols-2' : ''
                                } gap-5`}
                              >
                                {isCodeOpen && (
                                  <div>
                                    <div className="text-xs font-semibold text-gray-700 mb-1.5 flex items-center justify-between">
                                      <span className="flex items-center gap-1.5 font-bold text-gray-900">
                                        <Code2 className="w-4 h-4 text-[#FF5800]" />
                                        <span>
                                          {isCPractical ? 'Submitted C Source Code (main.c)' : 'Submitted Source Code'}
                                        </span>
                                      </span>
                                      <span className="text-[11px] text-gray-400">Preserves original syntax &amp; linebreaks</span>
                                    </div>
                                    <LazyCodeReviewViewer
                                      html={studentCode.html || ''}
                                      css={studentCode.css || ''}
                                      language={isCPractical ? 'c' : 'html-css'}
                                      className="h-[360px]"
                                    />
                                  </div>
                                )}

                                {!isCPractical && isPreviewOpen && (
                                  <div>
                                    <div className="text-xs font-semibold text-gray-700 mb-1.5 flex items-center justify-between">
                                      <span className="flex items-center gap-1.5 font-bold text-gray-900">
                                        <Eye className="w-4 h-4 text-[#005075]" />
                                        <span>Live Sandboxed Preview</span>
                                      </span>
                                      <span className="text-[11px] text-gray-400">Isolated &bull; Safe execution</span>
                                    </div>
                                    <LazyLiveCodePreview
                                      html={studentCode.html || ''}
                                      css={studentCode.css || ''}
                                      previewKey={q.questionId}
                                      title={`Preview for ${q.questionId}`}
                                      headerLabel="Sandboxed Submission Output"
                                      emptyHtmlMessage="No HTML submitted."
                                      heightClassName="h-[325px]"
                                      debounceMs={0}
                                      className="border-gray-200 shadow-xs"
                                    />
                                  </div>
                                )}
                              </div>
                            )}

                            {typeof q.correctAnswer === 'string' && q.correctAnswer.trim().length > 0 && (
                              <details className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs">
                                <summary className="cursor-pointer font-semibold text-slate-800 select-none">
                                  Examiner Reference Solution &amp; Notes
                                </summary>
                                <div className="mt-2 space-y-2">
                                  {q.explanation && (
                                    <p className="text-slate-600 text-[11px]">{q.explanation}</p>
                                  )}
                                  <pre className="p-3 rounded-md bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                                    {q.correctAnswer}
                                  </pre>
                                </div>
                              </details>
                            )}
                          </>
                        );
                      })()}
                    </>
                  )}

                  {/* Evaluation Rubric Criteria */}
                  <div className="pt-4 border-t border-gray-200 space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center justify-between">
                      <span>Evaluation Rubric Criteria</span>
                      <span className="text-blue-600 normal-case">
                        Total Criteria Sum: {currentTotalAwarded} / {q.marksAvailable} pts
                      </span>
                    </h3>

                    <div className="space-y-2">
                      {criteria.map((crit) => {
                        const score =
                          qRubric[crit.criterionId] ??
                          (instructorGrade ? instructorGrade.criteriaMarks?.[crit.criterionId] ?? 0 : 0);

                        return (
                          <div
                            key={crit.criterionId}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border border-gray-200 bg-gray-50/50"
                          >
                            <div className="flex-1">
                              {crit.title ? (
                                <>
                                  <span className="text-xs font-bold text-gray-900 block">
                                    {crit.title}
                                  </span>
                                  <span className="text-xs text-gray-600 block mt-0.5">
                                    {crit.description}
                                  </span>
                                </>
                              ) : (
                                <span className="text-xs font-semibold text-gray-800 block">
                                  {crit.description}
                                </span>
                              )}
                              <span className="text-[11px] text-gray-500 mt-0.5 block">
                                Maximum: {crit.maxMarks} points
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <label htmlFor={`score-${crit.criterionId}`} className="text-xs text-gray-600">
                                Points Awarded:
                              </label>
                              <input
                                id={`score-${crit.criterionId}`}
                                type="number"
                                min={0}
                                max={crit.maxMarks}
                                step={0.5}
                                value={score}
                                onChange={(e) =>
                                  handleScoreChange(
                                    q.questionId,
                                    crit.criterionId,
                                    parseFloat(e.target.value),
                                    crit.maxMarks
                                  )
                                }
                                className="w-20 px-2 py-1 text-xs border border-gray-300 rounded font-semibold text-right outline-none focus:border-blue-500"
                              />
                              <span className="text-xs text-gray-400">/ {crit.maxMarks}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-2">
                      <label htmlFor={`feedback-${q.questionId}`} className="block text-xs font-semibold text-gray-700 mb-1">
                        Instructor Feedback for Student
                      </label>
                      <textarea
                        id={`feedback-${q.questionId}`}
                        rows={2}
                        placeholder={
                          isDescriptive
                            ? 'Add constructive feedback on clarity, business examples, and rubric coverage...'
                            : "Add constructive feedback on the student's code structure, semantic HTML, or styling..."
                        }
                        value={qFeedback}
                        onChange={(e) =>
                          setInstructorFeedback((prev) => ({
                            ...prev,
                            [q.questionId]: e.target.value,
                          }))
                        }
                        className="w-full text-xs p-2.5 border border-gray-200 rounded-lg outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <div>
                        {saveSuccess === q.questionId && (
                          <span className="text-xs font-semibold text-green-600 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> {isDescriptive ? 'Descriptive grade saved successfully!' : 'Practical grade saved successfully!'}
                          </span>
                        )}
                      </div>

                      <Button
                        size="sm"
                        onClick={() => handleSaveGrade(q.questionId)}
                        disabled={isSaving === q.questionId}
                        className="gap-1.5 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {isSaving === q.questionId
                          ? 'Saving Grade...'
                          : isDescriptive
                          ? 'Save Descriptive Grade'
                          : 'Save Practical Grade'}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Overall Instructor Feedback (Independent of Marks & Publication Status) */}
      {submission.status !== 'in_progress' && (
        <Card className="border-blue-200/80 shadow-sm overflow-hidden">
          <CardHeader className="bg-blue-50/70 border-b border-blue-100 py-3.5 px-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-bold text-[#05192F]">
                  Overall Instructor Feedback
                </CardTitle>
                <CardDescription className="text-xs text-slate-600 mt-0.5">
                  Shown to the candidate on their report card and downloadable PDF. Saving feedback never alters marks, grades, or publication status.
                </CardDescription>
              </div>
              {submission.overallFeedbackUpdatedAt && (
                <span className="text-[11px] font-mono text-slate-500 shrink-0">
                  Last saved: {new Date(submission.overallFeedbackUpdatedAt).toLocaleString()}
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-3">
            <textarea
              id="overall-instructor-feedback"
              rows={3}
              maxLength={5000}
              value={overallFeedbackText}
              onChange={(e) => setOverallFeedbackText(e.target.value)}
              placeholder="Write overall guidance on the student's performance, strengths, and recommended next steps..."
              className="w-full text-xs p-3 border border-slate-200 rounded-lg outline-none focus:border-[#005075] bg-white text-slate-900"
            />
            <div className="flex items-center justify-between gap-3">
              <div>
                {saveSuccess === '__overall_feedback__' && (
                  <span className="text-xs font-semibold text-green-600 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Overall instructor feedback saved!
                  </span>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveOverallFeedback}
                disabled={isSavingOverallFeedback}
                className="gap-1.5 text-xs bg-[#005075] hover:bg-[#003b57] text-white"
              >
                <Save className="w-3.5 h-3.5" />
                {isSavingOverallFeedback ? 'Saving Feedback...' : 'Save Overall Feedback'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Objective Questions Audit (Collapsible & Loaded Lazily On Demand) */}
      <Card className="border-gray-200 overflow-hidden shadow-sm">
        <CardHeader
          onClick={toggleObjectiveAudit}
          className="bg-gray-50 border-b border-gray-200 py-3.5 px-6 cursor-pointer hover:bg-gray-100 transition-colors"
        >
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <span>Objective Questions Audit ({objectiveCount} Questions)</span>
              </CardTitle>
              <CardDescription className="text-xs text-gray-500 mt-0.5">
                Automatically scored via deterministic engine: {submission.autoMarksObtained ?? 0} pts awarded
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" type="button" className="p-1 h-7">
              {showObjectiveDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </Button>
          </div>
        </CardHeader>

        {showObjectiveDetails && (
          <CardContent className="p-6 space-y-6">
            {isLoadingObjectiveAudit ? (
              <div className="py-6 text-center text-xs text-gray-500">
                Loading objective question breakdown...
              </div>
            ) : objectiveAuditError ? (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {objectiveAuditError}
              </div>
            ) : !objectiveQuestions || objectiveQuestions.length === 0 ? (
              <div className="py-4 text-center text-xs text-gray-500">
                No objective questions found for this submission.
              </div>
            ) : auditSummary?.sectionSummaries &&
              auditSummary.sectionSummaries.filter((s) => !s.isPractical && !s.isDescriptive).length > 0 ? (
              auditSummary.sectionSummaries
                .filter((s) => !s.isPractical && !s.isDescriptive)
                .map((sec) => {
                  const secExam = exam.sections?.find((s) => s.id === sec.sectionId);
                  const secQuestions = objectiveQuestions.filter((q) =>
                    secExam?.questionIds.includes(q.questionId)
                  );

                  return (
                    <div key={sec.sectionId} className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                      <div className="bg-gray-50/90 px-4 py-3 border-b border-gray-200 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-gray-900 text-xs flex items-center gap-2">
                            <BookOpen className="w-3.5 h-3.5 text-[#005075]" />
                            <span>{sec.title}</span>
                          </div>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            {secQuestions.length} Questions &bull; {sec.marksObtained} / {sec.marksAvailable} pts awarded
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-gray-500">
                            Accuracy: <strong className="text-gray-800">{sec.percentage}%</strong>
                          </span>
                          <Badge variant={sec.percentage >= 80 ? 'success' : sec.percentage >= 50 ? 'default' : 'warning'}>
                            {sec.correctCount} / {sec.totalQuestions} Correct
                          </Badge>
                        </div>
                      </div>

                      <div className="p-4 divide-y divide-gray-100 space-y-3">
                        {secQuestions.map((q, qIdx) => {
                          const studentAnswerStr =
                            typeof q.studentAnswer === 'object' && q.studentAnswer !== null
                              ? JSON.stringify(q.studentAnswer)
                              : String(q.studentAnswer ?? 'None (Unanswered)');

                          const correctAnswerStr =
                            typeof q.correctAnswer === 'object' && q.correctAnswer !== null
                              ? JSON.stringify(q.correctAnswer)
                              : String(q.correctAnswer);

                          return (
                            <div key={q.questionId} className="pt-3 first:pt-0 space-y-2 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-gray-900">
                                  Item #{qIdx + 1}: [{q.domain.toUpperCase()}] {q.topic} &mdash; {q.concept}
                                  <span className="text-gray-400 font-mono text-[10px] ml-2 font-normal">({q.questionId})</span>
                                </span>
                                <Badge variant={q.isCorrect ? 'success' : q.isPartiallyCorrect ? 'warning' : 'error'}>
                                  {q.marksAwarded} / {q.marksAvailable} pts
                                </Badge>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 bg-gray-50 p-2.5 rounded-lg border border-gray-200">
                                <div>
                                  <span className="text-[11px] font-semibold text-gray-500 block">Candidate Answer:</span>
                                  <span className={q.isCorrect ? 'text-emerald-700 font-mono font-medium' : 'text-red-700 font-mono font-medium'}>
                                    {studentAnswerStr}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[11px] font-semibold text-gray-500 block">Canonical Expected:</span>
                                  <span className="text-gray-900 font-mono font-medium">
                                    {correctAnswerStr}
                                  </span>
                                </div>
                              </div>

                              <div className="text-[11px] text-gray-600 bg-gray-50/80 p-2.5 rounded border border-gray-200">
                                <strong className="text-gray-700 block mb-1">Curriculum Rule &amp; Explanation:</strong>
                                <QuestionContent statement={q.explanation} className="text-xs text-gray-700" />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
            ) : (
              objectiveQuestions.map((q, idx) => {
                const studentAnswerStr =
                  typeof q.studentAnswer === 'object' && q.studentAnswer !== null
                    ? JSON.stringify(q.studentAnswer)
                    : String(q.studentAnswer ?? 'None (Unanswered)');

                const correctAnswerStr =
                  typeof q.correctAnswer === 'object' && q.correctAnswer !== null
                    ? JSON.stringify(q.correctAnswer)
                    : String(q.correctAnswer);

                return (
                  <div key={q.questionId} className="py-4 first:pt-0 last:pb-0 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-gray-900">
                        Q{idx + 1}. [{q.domain.toUpperCase()}] {q.topic} &mdash; {q.concept}
                      </span>
                      <Badge variant={q.isCorrect ? 'success' : q.isPartiallyCorrect ? 'warning' : 'error'}>
                        {q.marksAwarded} / {q.marksAvailable} pts
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 bg-gray-50 p-2.5 rounded-lg border border-gray-200">
                      <div>
                        <span className="text-[11px] font-semibold text-gray-500 block">Candidate Answer:</span>
                        <span className={q.isCorrect ? 'text-green-700 font-mono font-medium' : 'text-red-700 font-mono font-medium'}>
                          {studentAnswerStr}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] font-semibold text-gray-500 block">Expected Answer:</span>
                        <span className="text-gray-900 font-mono font-medium">
                          {correctAnswerStr}
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] text-gray-600 bg-gray-50/80 p-2.5 rounded border border-gray-200">
                      <strong className="text-gray-700 block mb-1">Curriculum Rule &amp; Explanation:</strong>
                      <QuestionContent statement={q.explanation} className="text-xs text-gray-700" />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
}
