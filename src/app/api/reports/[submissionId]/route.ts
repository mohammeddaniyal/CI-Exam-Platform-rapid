import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import {
  generateStudentReportPDF,
  generateInstructorReportPDF,
  type ReportInstructorContext,
} from '@/lib/pdf/report-generator';
import { isInstructorRequestAuthenticated } from '@/lib/security/instructor-auth';
import { extractCookieValue } from '@/lib/security/tokens';
import {
  RESULT_AUTH_COOKIE_NAME,
  getResultCookieOptions,
  verifyResultAuthToken,
} from '@/lib/security/result-auth';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ submissionId: string }> }
) {
  try {
    const { submissionId } = await params;
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'student';

    if (type !== 'student' && type !== 'instructor') {
      return NextResponse.json({ error: 'Invalid report type requested.' }, { status: 400 });
    }

    const isInstructor = await isInstructorRequestAuthenticated(request);

    if (type === 'instructor' && !isInstructor) {
      return NextResponse.json(
        { error: 'Instructor authentication required.' },
        { status: 401 }
      );
    }

    const submission = await ExamRepository.getSubmission(submissionId);

    if (type === 'student' && !isInstructor) {
      const rawToken = extractCookieValue(
        request.headers.get('cookie'),
        RESULT_AUTH_COOKIE_NAME
      );

      if (!rawToken || !submission) {
        return NextResponse.json(
          { error: 'Result verification is required before downloading this report.' },
          { status: 401 }
        );
      }

      const validToken = await verifyResultAuthToken(
        rawToken,
        submission.id,
        submission.resultVersion || 1
      );
      if (!validToken) {
        const res = NextResponse.json(
          { error: 'Your result verification session is invalid or expired. Please verify again.' },
          { status: 401 }
        );
        res.cookies.set(RESULT_AUTH_COOKIE_NAME, '', getResultCookieOptions(0));
        return res;
      }

      if (submission.sessionStatus === 'disqualified' || submission.evaluationStatus !== 'published') {
        const res = NextResponse.json(
          {
            error:
              'Results are currently under evaluation. Please check back once results have been officially published.',
          },
          { status: 403 }
        );
        res.cookies.set(RESULT_AUTH_COOKIE_NAME, '', getResultCookieOptions(0));
        return res;
      }
    }

    if (!submission) {
      return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
    }

    const [exam, report] = await Promise.all([
      ExamRepository.getExam(submission.examId),
      ExamRepository.getEvaluationReport(submissionId),
    ]);
    if (!exam) {
      return NextResponse.json({ error: 'Examination not found' }, { status: 404 });
    }
    if (!report) {
      return NextResponse.json({ error: 'Evaluation report could not be generated' }, { status: 404 });
    }

    // Security Gate: Student scorecard PDF is blocked unless officially published
    if (
      type !== 'instructor' &&
      (submission.sessionStatus === 'disqualified' || submission.evaluationStatus !== 'published')
    ) {
      return NextResponse.json(
        {
          error:
            'Results are currently under evaluation. Please check back once results have been officially published.',
        },
        { status: 403 }
      );
    }

    // Resolve authoritative conducting instructor strictly from stored session/exam record (never logged-in user fallback)
    let instructorContext: ReportInstructorContext | undefined;
    if (submission.examSessionId) {
      const session = await ExamRepository.getExamSession(submission.examSessionId);
      if (!session || !session.instructorId) {
        instructorContext = { unresolved: true };
      } else {
        const instructorProfile = await ExamRepository.getInstructorById(session.instructorId);
        instructorContext = {
          instructorId: session.instructorId,
          displayName: instructorProfile?.displayName,
        };
      }
    }

    const sanitizedName = (submission.studentName || 'Candidate').replace(/[^a-zA-Z0-9_-]/g, '_');
    const ref = submission.studentReference ? `-${submission.studentReference}` : '';

    let pdfBytes: Uint8Array;
    let filename: string;

    if (type === 'instructor') {
      pdfBytes = generateInstructorReportPDF(report, exam, submission, {
        instructor: instructorContext,
      });
      filename = `Code-Impact-Instructor-Audit-${sanitizedName}${ref}-${submissionId}.pdf`;
    } else {
      pdfBytes = generateStudentReportPDF(report, exam, {
        examDate: submission.submittedAt,
        issuedDate: submission.publishedAt,
        instructor: instructorContext,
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
  } catch (error: unknown) {
    return NextResponse.json(
      { error: toSafeClientErrorMessage(error, 'Failed to generate PDF report') },
      { status: 500 }
    );
  }
}
