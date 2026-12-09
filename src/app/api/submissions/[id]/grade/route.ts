import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import {
  getInstructorSessionFromRequest,
  requireInstructorApi,
} from '@/lib/security/instructor-auth';
import { omitServerSubmissionSecrets } from '@/lib/security/student-attempt-auth';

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
      const submission = await ExamRepository.finalizeGrading(id);
      return NextResponse.json({ success: true, submission: omitServerSubmissionSecrets(submission) });
    }

    if (body.action === 'publish') {
      const submission = await ExamRepository.publishResult(id);
      return NextResponse.json({ success: true, submission: omitServerSubmissionSecrets(submission) });
    }

    if (body.action === 'reopen') {
      const submission = await ExamRepository.reopenResult(id, body.reason);
      return NextResponse.json({ success: true, submission: omitServerSubmissionSecrets(submission) });
    }

    if (body.action === 'regenerate_access_code') {
      const { submission, newAccessCode } = await ExamRepository.regenerateAccessCode(id);
      return NextResponse.json({
        success: true,
        submission: omitServerSubmissionSecrets(submission),
        newAccessCode, // Returned ONCE to instructor for direct communication to student
      });
    }

    if (body.action === 'save_overall_feedback') {
      const instSession = await getInstructorSessionFromRequest(request);
      const result = await ExamRepository.saveOverallFeedback(
        id,
        typeof body.overallFeedback === 'string' ? body.overallFeedback : '',
        instSession?.instructor?.instructorId
      );
      return NextResponse.json({
        success: true,
        submission: omitServerSubmissionSecrets(result.submission),
        report: result.report,
      });
    }

    const { questionId, criteriaMarks, feedback } = body;
    if (!questionId || !criteriaMarks) {
      return NextResponse.json(
        { error: 'Question ID and criteria marks are required.' },
        { status: 400 }
      );
    }

    const result = await ExamRepository.gradePracticalQuestion(id, questionId, criteriaMarks, feedback);
    return NextResponse.json({
      success: true,
      submission: omitServerSubmissionSecrets(result.submission),
      report: result.report
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to process grading action' }, { status: 400 });
  }
}
