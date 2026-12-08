import { NextResponse } from 'next/server';
import { ExamRepository, ExamRepositoryError } from '@/lib/data/exam-repository';
import type { ExamSubmission } from '@/types/exam';
import { isInstructorRequestAuthenticated } from '@/lib/security/instructor-auth';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';
import {
  STUDENT_ATTEMPT_COOKIE_NAME,
  getAttemptCookieName,
  getAttemptCookieOptions,
  isStudentAttemptAuthorized,
  omitServerSubmissionSecrets,
  parseAttemptCookieValue,
} from '@/lib/security/student-attempt-auth';
import { extractCookieValue } from '@/lib/security/tokens';
import { isSubmissionResultAuthorized } from '@/lib/security/result-auth';

function omitNonInstructorSubmissionFields<T extends Partial<ExamSubmission>>(submission: T) {
  const safeBase = omitServerSubmissionSecrets(submission);
  const {
    instructorNotes: _omitNotes,
    interventions: _omitInterventions,
    activeTabToken: _omitTab,
    ...publicFields
  } = safeBase;
  return publicFields;
}

function omitUnpublishedScores<T extends Partial<ExamSubmission>>(submission: T) {
  const {
    marksObtained: _m,
    autoMarksObtained: _am,
    manualMarksObtained: _mm,
    percentage: _pct,
    passed: _passed,
    practicalGrades: _pg,
    ...rest
  } = submission;
  return rest;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const isInstructor = await isInstructorRequestAuthenticated(request);
    const submission = await ExamRepository.getSubmission(id);

    if (isInstructor) {
      if (!submission) {
        return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
      }

      const safeSubmission = omitServerSubmissionSecrets(submission);
      const { searchParams } = new URL(request.url);
      const objectiveOnly = searchParams.get('objectiveOnly') === '1';

      const exam = await ExamRepository.getExam(submission.examId);
      let report = null;
      if (submission.status === 'evaluated' || submission.status === 'submitted') {
        try {
          report = await ExamRepository.getEvaluationReport(id);
        } catch {
          // Report generation may fail if questions are not found
        }
      }

      if (objectiveOnly) {
        const objectiveQuestions = (report?.questionResults || []).filter(
          (q: { type: string }) => q.type !== 'practical' && q.type !== 'descriptive'
        );
        return NextResponse.json({ objectiveQuestions });
      }

      return NextResponse.json({ submission: safeSubmission, exam, report });
    }

    if (!submission) {
      return NextResponse.json(
        { error: 'Authentication required to access this examination submission.' },
        { status: 401 }
      );
    }

    const hasAttemptAuth = isStudentAttemptAuthorized(request, submission);
    const hasResultAuth = await isSubmissionResultAuthorized(request, submission);

    if (!hasAttemptAuth && !hasResultAuth) {
      return NextResponse.json(
        { error: 'Authentication required to access this examination submission.' },
        { status: 401 }
      );
    }

    const publicSubmission = omitNonInstructorSubmissionFields(submission);

    const { searchParams } = new URL(request.url);
    const tabId =
      searchParams.get('tabId') ||
      request.headers.get('x-session-tab-id') ||
      undefined;

    let sessionSnapshot = null;
    try {
      sessionSnapshot = await ExamRepository.getSubmissionSessionSnapshot(id, tabId);
    } catch {
      // Optional snapshot
    }

    // Unpublished evaluation: return safe taking/pending status with zero marks, keys, or reports
    if (submission.evaluationStatus !== 'published') {
      return NextResponse.json({
        submission: {
          id: publicSubmission.id,
          examId: publicSubmission.examId,
          sessionId: publicSubmission.sessionId,
          sessionStatus: sessionSnapshot?.sessionStatus || publicSubmission.sessionStatus,
          connectionStatus: sessionSnapshot?.connectionStatus || publicSubmission.connectionStatus,
          studentReference: publicSubmission.studentReference,
          studentName: publicSubmission.studentName,
          studentEmail: publicSubmission.studentEmail,
          studentId: publicSubmission.studentId,
          startedAt: publicSubmission.startedAt,
          deadlineAt: sessionSnapshot?.effectiveDeadlineAt || publicSubmission.deadlineAt,
          effectiveDeadlineAt:
            sessionSnapshot?.effectiveDeadlineAt || publicSubmission.effectiveDeadlineAt,
          originalDeadlineAt: publicSubmission.originalDeadlineAt,
          submittedAt: publicSubmission.submittedAt,
          answers: publicSubmission.answers,
          status: publicSubmission.status,
          totalMarks: publicSubmission.totalMarks,
          evaluationStatus: publicSubmission.evaluationStatus,
          isPendingReview: publicSubmission.isPendingReview,
          timeUsedSeconds: publicSubmission.timeUsedSeconds,
          violationCount: publicSubmission.violationCount ?? 0,
          flaggedForReview: Boolean(publicSubmission.flaggedForReview),
          rulesAcknowledgedAt: publicSubmission.rulesAcknowledgedAt,
          fullscreenActive: Boolean(publicSubmission.fullscreenActive),
          suspensionReason: publicSubmission.suspensionReason,
          disqualifiedReason: publicSubmission.disqualifiedReason,
          forceSubmittedReason: publicSubmission.forceSubmittedReason,
          autoSubmittedReason: publicSubmission.autoSubmittedReason,
        },
        session: sessionSnapshot,
      });
    }

    // Published scorecard requires verified signed `ci_result_auth` token
    if (!hasResultAuth) {
      const res = NextResponse.json(
        {
          error:
            'Result verification required. Verify your credentials at /check-result to view published results.',
          verificationRequired: true,
        },
        { status: 403 }
      );
      if (hasAttemptAuth) {
        res.cookies.set(getAttemptCookieName(submission.id), '', getAttemptCookieOptions(0));
        const legacyRaw = extractCookieValue(request.headers.get('cookie'), STUDENT_ATTEMPT_COOKIE_NAME);
        if (parseAttemptCookieValue(legacyRaw)?.submissionId === submission.id) {
          res.cookies.set(STUDENT_ATTEMPT_COOKIE_NAME, '', getAttemptCookieOptions(0));
        }
      }
      return res;
    }

    let sectionBreakdown = undefined;
    try {
      const report = await ExamRepository.getEvaluationReport(id);
      sectionBreakdown = report?.sectionBreakdown;
    } catch {
      // Omit breakdown if unavailable
    }

    return NextResponse.json({
      submission: publicSubmission,
      session: sessionSnapshot,
      report: sectionBreakdown ? { sectionBreakdown } : null,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: toSafeClientErrorMessage(error, 'Failed to load submission') },
      { status: 500 }
    );
  }
}

// Autosave an answer (requires attempt auth cookie + strict active-tab ownership + session checks)
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await ExamRepository.getSubmission(id);
    if (!existing || !isStudentAttemptAuthorized(request, existing)) {
      return NextResponse.json(
        { error: 'Authentication required to modify this examination attempt.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const { questionId, value, markedForReview, tabId } = body;
    if (!questionId || typeof questionId !== 'string') {
      return NextResponse.json({ error: 'Question ID is required.' }, { status: 400 });
    }

    const headerTabId = request.headers.get('x-session-tab-id') || undefined;
    const resolvedTabId =
      typeof tabId === 'string' && tabId.trim().length > 0 ? tabId.trim() : headerTabId;

    const updated = await ExamRepository.saveAnswer(
      id,
      {
        questionId,
        value,
        markedForReview,
      },
      { tabId: resolvedTabId }
    );

    const safeSubmission = omitUnpublishedScores(omitNonInstructorSubmissionFields(updated));
    return NextResponse.json({ success: true, submission: safeSubmission });
  } catch (error: unknown) {
    const msg = toSafeClientErrorMessage(error, 'Failed to save answer', [
      /disqualified/i,
      /paused|suspended|another tab|already submitted|elapsed|Active tab token/i,
      /Submission .* not found/i,
      /does not belong|Unexpected field|Only html and css|exceeds the maximum|Invalid .* (answer|field|pair)|must be a/i,
    ]);
    const status =
      error instanceof ExamRepositoryError
        ? error.status
        : /disqualified/i.test(msg)
        ? 403
        : /paused|suspended|another tab|already submitted|elapsed/i.test(msg)
        ? 409
        : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

// Finalize submission (requires attempt auth cookie + strict active-tab ownership)
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await ExamRepository.getSubmission(id);
    if (!existing || !isStudentAttemptAuthorized(request, existing)) {
      return NextResponse.json(
        { error: 'Authentication required to submit this examination attempt.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const bodyTabId =
      body && typeof body === 'object' && typeof body.tabId === 'string' && body.tabId.trim()
        ? body.tabId.trim()
        : undefined;
    const headerTabId = request.headers.get('x-session-tab-id')?.trim() || undefined;
    const resolvedTabId = bodyTabId || headerTabId;

    const { submission, alreadySubmitted } = await ExamRepository.finalizeSubmissionIdempotent(id, {
      tabId: resolvedTabId,
    });

    const sanitizedBase = omitNonInstructorSubmissionFields(submission);
    const safeSubmission =
      submission.evaluationStatus === 'published'
        ? sanitizedBase
        : omitUnpublishedScores(sanitizedBase);

    return NextResponse.json({
      success: true,
      alreadySubmitted,
      submission: safeSubmission,
    });
  } catch (error: unknown) {
    const msg = toSafeClientErrorMessage(error, 'Failed to finalize submission', [
      /disqualified/i,
      /paused|suspended|another tab|Active tab token/i,
      /Submission .* not found/i,
    ]);
    const status =
      error instanceof ExamRepositoryError
        ? error.status
        : /disqualified/i.test(msg)
        ? 403
        : /paused|suspended|another tab/i.test(msg)
        ? 409
        : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
