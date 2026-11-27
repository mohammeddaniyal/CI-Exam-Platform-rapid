import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorApi } from '@/lib/security/instructor-auth';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const body = await request.json();

    if (body.action === 'finalize') {
      const submission = ExamRepository.finalizeGrading(id);
      const { accessCodeHash, accessCodeSalt, ...safeSubmission } = submission;
      return NextResponse.json({ success: true, submission: safeSubmission });
    }

    if (body.action === 'publish') {
      const submission = ExamRepository.publishResult(id);
      const { accessCodeHash, accessCodeSalt, ...safeSubmission } = submission;
      return NextResponse.json({ success: true, submission: safeSubmission });
    }

    if (body.action === 'reopen') {
      const submission = ExamRepository.reopenResult(id, body.reason);
      const { accessCodeHash, accessCodeSalt, ...safeSubmission } = submission;
      return NextResponse.json({ success: true, submission: safeSubmission });
    }

    if (body.action === 'regenerate_access_code') {
      const { submission, newAccessCode } = ExamRepository.regenerateAccessCode(id);
      const { accessCodeHash, accessCodeSalt, ...safeSubmission } = submission;
      return NextResponse.json({
        success: true,
        submission: safeSubmission,
        newAccessCode, // Returned ONCE to instructor for direct communication to student
      });
    }

    const { questionId, criteriaMarks, feedback } = body;
    if (!questionId || !criteriaMarks) {
      return NextResponse.json(
        { error: 'Question ID and criteria marks are required.' },
        { status: 400 }
      );
    }

    const result = ExamRepository.gradePracticalQuestion(id, questionId, criteriaMarks, feedback);
    const { accessCodeHash, accessCodeSalt, ...safeSubmission } = result.submission;
    return NextResponse.json({
      success: true,
      submission: safeSubmission,
      report: result.report
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to process grading action' }, { status: 400 });
  }
}
