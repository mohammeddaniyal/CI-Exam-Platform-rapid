import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import { generateStudentReportPDF, generateInstructorReportPDF } from '@/lib/pdf/report-generator';
import { requireInstructorApi } from '@/lib/security/instructor-auth';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ submissionId: string }> }
) {
  try {
    const { submissionId } = await params;
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'student';

    if (type === 'instructor') {
      const authError = await requireInstructorApi(request);
      if (authError) return authError;
    }

    const submission = ExamRepository.getSubmission(submissionId);
    if (!submission) {
      return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
    }

    const exam = ExamRepository.getExam(submission.examId);
    if (!exam) {
      return NextResponse.json({ error: 'Examination not found' }, { status: 404 });
    }

    const report = ExamRepository.getEvaluationReport(submissionId);
    if (!report) {
      return NextResponse.json({ error: 'Evaluation report could not be generated' }, { status: 404 });
    }

    // Security Gate: Candidates cannot access official performance PDF until examination is published
    if (type !== 'instructor' && submission.evaluationStatus !== 'published') {
      return NextResponse.json(
        { error: 'Results are currently under evaluation. Please check back once results have been officially published.' },
        { status: 403 }
      );
    }

    const sanitizedName = (submission.studentName || 'Candidate').replace(/[^a-zA-Z0-9_-]/g, '_');
    const ref = submission.studentReference ? `-${submission.studentReference}` : '';

    let pdfBytes: Uint8Array;
    let filename: string;

    if (type === 'instructor') {
      pdfBytes = generateInstructorReportPDF(report, exam, submission);
      filename = `Code-Impact-Instructor-Audit-${sanitizedName}${ref}-${submissionId}.pdf`;
    } else {
      pdfBytes = generateStudentReportPDF(report, exam, {
        examDate: submission.submittedAt,
        issuedDate: submission.publishedAt,
      });
      filename = `Code-Impact-Student-Report-${sanitizedName}${ref}-${submissionId}.pdf`;
    }

    return new Response(pdfBytes as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to generate PDF report' }, { status: 500 });
  }
}
