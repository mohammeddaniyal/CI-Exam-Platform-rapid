import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';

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

    const exam = ExamRepository.getExam(submission.examId);
    let report = null;
    if (submission.status === 'evaluated' || submission.status === 'submitted') {
      try {
        report = ExamRepository.getEvaluationReport(id);
      } catch (e) {
        // Report generation may fail if questions are not found
      }
    }

    const { accessCodeHash, accessCodeSalt, ...safeSubmission } = submission;
    return NextResponse.json({ submission: safeSubmission, exam, report });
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
