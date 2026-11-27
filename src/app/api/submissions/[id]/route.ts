import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import { isInstructorRequestAuthenticated } from '@/lib/security/instructor-auth';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const submission = ExamRepository.getSubmission(id);

    if (!submission) {
      return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
    }

    const isInstructor = await isInstructorRequestAuthenticated(request);
    const { accessCodeHash, accessCodeSalt, ...safeSubmission } = submission;

    if (isInstructor) {
      const exam = ExamRepository.getExam(submission.examId);
      let report = null;
      if (submission.status === 'evaluated' || submission.status === 'submitted') {
        try {
          report = ExamRepository.getEvaluationReport(id);
        } catch {
          // Report generation may fail if questions are not found
        }
      }
      return NextResponse.json({ submission: safeSubmission, exam, report });
    }

    // Student / public callers must never receive exam answer keys, rubrics, or premature scores
    if (submission.evaluationStatus !== 'published') {
      return NextResponse.json({
        submission: {
          id: safeSubmission.id,
          examId: safeSubmission.examId,
          studentReference: safeSubmission.studentReference,
          studentName: safeSubmission.studentName,
          studentEmail: safeSubmission.studentEmail,
          studentId: safeSubmission.studentId,
          startedAt: safeSubmission.startedAt,
          deadlineAt: safeSubmission.deadlineAt,
          submittedAt: safeSubmission.submittedAt,
          answers: safeSubmission.answers,
          status: safeSubmission.status,
          totalMarks: safeSubmission.totalMarks,
          evaluationStatus: safeSubmission.evaluationStatus,
          isPendingReview: safeSubmission.isPendingReview,
          timeUsedSeconds: safeSubmission.timeUsedSeconds,
        },
      });
    }

    let sectionBreakdown = undefined;
    try {
      const report = ExamRepository.getEvaluationReport(id);
      sectionBreakdown = report?.sectionBreakdown;
    } catch {
      // Omit breakdown if unavailable
    }

    return NextResponse.json({
      submission: safeSubmission,
      report: sectionBreakdown ? { sectionBreakdown } : null,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Autosave an answer
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { questionId, value, markedForReview } = body;

    if (!questionId) {
      return NextResponse.json({ error: 'Question ID is required.' }, { status: 400 });
    }

    const updated = ExamRepository.saveAnswer(id, {
      questionId,
      value,
      markedForReview
    });

    return NextResponse.json({ success: true, submission: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to save answer' }, { status: 400 });
  }
}

// Finalize submission
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { submission } = ExamRepository.finalizeSubmission(id);
    const { accessCodeHash, accessCodeSalt, ...safeSubmission } = submission;

    return NextResponse.json({
      success: true,
      submission: safeSubmission
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to finalize submission' }, { status: 400 });
  }
}
