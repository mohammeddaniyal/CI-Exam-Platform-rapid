import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import { verifyAccessCode, normalizeStudentReference, normalizeAccessCode } from '@/lib/security/credentials';

// Simple in-memory rate-limiter: max 5 failed attempts per IP/reference in 15 minutes
const failedAttemptsMap = new Map<string, { count: number; lockedUntil: number }>();

function checkRateLimit(key: string): boolean {
  const record = failedAttemptsMap.get(key);
  if (!record) return true;
  if (Date.now() > record.lockedUntil) {
    failedAttemptsMap.delete(key);
    return true;
  }
  return record.count < 5;
}

function recordFailedAttempt(key: string) {
  const now = Date.now();
  const record = failedAttemptsMap.get(key) || { count: 0, lockedUntil: now + 15 * 60 * 1000 };
  record.count += 1;
  record.lockedUntil = now + 15 * 60 * 1000;
  failedAttemptsMap.set(key, record);
}

function clearFailedAttempts(key: string) {
  failedAttemptsMap.delete(key);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { studentReference, accessCode } = body;

    if (!studentReference || !accessCode) {
      return NextResponse.json(
        { error: 'Both Student Reference Number and Private Access Code are required.' },
        { status: 400 }
      );
    }

    const normRef = normalizeStudentReference(String(studentReference));
    const normCode = normalizeAccessCode(String(accessCode));

    // Rate-limiting check
    if (!checkRateLimit(normRef)) {
      return NextResponse.json(
        { error: 'Too many failed verification attempts. Please wait 15 minutes before trying again.' },
        { status: 429 }
      );
    }

    // Lookup submission by student reference
    const submission = ExamRepository.getSubmissionByReference(normRef);

    // Constant-time check: if submission not found or lacks hash, return generic error
    if (!submission || !submission.accessCodeHash || !submission.accessCodeSalt) {
      recordFailedAttempt(normRef);
      return NextResponse.json(
        { error: 'Unable to verify these credentials. Please check your details and try again.' },
        { status: 401 }
      );
    }

    // Verify access code using scrypt and constant-time comparison
    const isValid = verifyAccessCode(normCode, submission.accessCodeHash, submission.accessCodeSalt);

    if (!isValid) {
      recordFailedAttempt(normRef);
      return NextResponse.json(
        { error: 'Unable to verify these credentials. Please check your details and try again.' },
        { status: 401 }
      );
    }

    // Valid credentials: clear failed attempts
    clearFailedAttempts(normRef);

    const exam = ExamRepository.getExam(submission.examId);

    // Check if result has been published
    if (submission.evaluationStatus !== 'published') {
      return NextResponse.json({
        status: 'under_evaluation',
        studentName: submission.studentName,
        studentReference: submission.studentReference,
        examTitle: exam?.title || 'Examination',
        message: 'Your result is not available yet. Your examination is still under evaluation.',
      });
    }

    // Result is published: return authorized result payload and set secure cookie
    const report = ExamRepository.getEvaluationReport(submission.id);

    // Sanitize report so students cannot inspect un-administered items or private admin notes
    const sanitizedReport = {
      examTitle: exam?.title,
      studentName: submission.studentName,
      studentReference: submission.studentReference,
      totalMarks: submission.totalMarks,
      marksObtained: submission.marksObtained,
      autoMarksObtained: submission.autoMarksObtained,
      manualMarksObtained: submission.manualMarksObtained,
      percentage: submission.percentage,
      passed: submission.passed,
      publishedAt: submission.publishedAt,
      resultVersion: submission.resultVersion || 1,
      sectionSummaries:
        report?.sectionSummaries ||
        (report?.sectionBreakdown ? Object.values(report.sectionBreakdown) : []),
      topicBreakdown: report?.topicBreakdown
        ? Object.entries(report.topicBreakdown).map(([topic, d]: any) => ({
            topic,
            domain: d.domain,
            totalQuestions: d.questionsCount,
            marksAvailable: d.marksAvailable,
            marksAwarded: d.marksObtained,
            percentage: d.percentage,
          }))
        : [],
      strengths: report?.strengths || [],
      revisionAreas: report?.weakAreas || report?.revisionAreas || [],
      practicalResults: report?.questionResults
        ?.filter((q: any) => q.type === 'practical')
        ?.map((q: any) => ({
          questionId: q.questionId,
          topic: q.topic,
          concept: q.concept,
          marksAvailable: q.marksAvailable,
          marksAwarded: q.marksAwarded,
          criteria: q.criterionResults,
          feedback: submission.practicalGrades?.[q.questionId]?.feedback,
        })) || [],
    };

    const response = NextResponse.json({
      status: 'published',
      submissionId: submission.id,
      examId: submission.examId,
      result: sanitizedReport,
    });

    // Set secure HttpOnly session cookie authorizing result access for this submission
    response.cookies.set('ci_result_auth', `${submission.id}:${Date.now()}`, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 2, // 2 hours
      path: '/',
    });

    return response;
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Verification service error' },
      { status: 500 }
    );
  }
}
