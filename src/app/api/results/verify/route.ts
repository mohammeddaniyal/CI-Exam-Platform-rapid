import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import {
  verifyAccessCode,
  normalizeStudentReference,
  normalizeAccessCode,
} from '@/lib/security/credentials';
import {
  RESULT_AUTH_COOKIE_NAME,
  createResultAuthToken,
  getResultCookieOptions,
} from '@/lib/security/result-auth';
import {
  checkResultVerifyRateLimit,
  clearResultVerifyRateLimit,
  getClientRateLimitKey,
  recordFailedResultVerifyAttempt,
} from '@/lib/security/rate-limiter';
import { getAuthSigningSecret, toSafeClientErrorMessage } from '@/lib/security/config-validation';

// Preformatted dummy hash+salt so missing references still execute full async scrypt cost
const DUMMY_SCRYPT_HASH = '0'.repeat(128);
const DUMMY_SCRYPT_SALT = '0'.repeat(32);

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const { studentReference, accessCode } = body;

    if (!studentReference || !accessCode) {
      return NextResponse.json(
        { error: 'Both Student Reference Number and Private Access Code are required.' },
        { status: 400 }
      );
    }

    const normRef = normalizeStudentReference(String(studentReference));
    const normCode = normalizeAccessCode(String(accessCode));
    const clientIp = getClientRateLimitKey(request);

    // Rate-limiting check across both (clientIp, studentReference) and (clientIp)
    const rateLimit = await checkResultVerifyRateLimit(clientIp, normRef);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: 'Too many failed verification attempts. Please wait 15 minutes before trying again.',
          retryAfterSeconds: rateLimit.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) },
        }
      );
    }

    // Lookup submission by student reference
    const submission = await ExamRepository.getSubmissionByReference(normRef);

    // Constant-time & constant-cost verification: always execute scrypt work before failing
    if (!submission || !submission.accessCodeHash || !submission.accessCodeSalt) {
      await verifyAccessCode('2345-6789', DUMMY_SCRYPT_HASH, DUMMY_SCRYPT_SALT);
      await recordFailedResultVerifyAttempt(clientIp, normRef);
      return NextResponse.json(
        { error: 'Unable to verify these credentials. Please check your details and try again.' },
        { status: 401 }
      );
    }

    const isValid = await verifyAccessCode(
      normCode,
      submission.accessCodeHash,
      submission.accessCodeSalt
    );

    if (!isValid) {
      await recordFailedResultVerifyAttempt(clientIp, normRef);
      return NextResponse.json(
        { error: 'Unable to verify these credentials. Please check your details and try again.' },
        { status: 401 }
      );
    }

    // Valid credentials: clear IP+reference failure bucket
    await clearResultVerifyRateLimit(clientIp, normRef);

    const exam = await ExamRepository.getExam(submission.examId);

    if (submission.sessionStatus === 'disqualified') {
      return NextResponse.json({
        status: 'disqualified',
        studentName: submission.studentName,
        studentReference: submission.studentReference,
        examTitle: exam?.title || 'Examination',
        message: 'This examination attempt was disqualified by the instructor and cannot be published.',
      });
    }

    // Never issue result access tokens or leak scores while result is unpublished
    if (submission.evaluationStatus !== 'published') {
      return NextResponse.json({
        status: 'under_evaluation',
        studentName: submission.studentName,
        studentReference: submission.studentReference,
        examTitle: exam?.title || 'Examination',
        message: 'Your result is not available yet. Your examination is still under evaluation.',
      });
    }

    if (!getAuthSigningSecret()) {
      return NextResponse.json(
        { error: 'Result verification service is not configured on the server.' },
        { status: 503 }
      );
    }

    const resultToken = await createResultAuthToken(
      submission.id,
      submission.resultVersion || 1
    );

    const report = await ExamRepository.getEvaluationReport(submission.id);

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
      ...(submission.overallFeedback ? { overallFeedback: submission.overallFeedback } : {}),
      sectionSummaries:
        report?.sectionSummaries ||
        (report?.sectionBreakdown ? Object.values(report.sectionBreakdown) : []),
      topicBreakdown: report?.topicBreakdown
        ? Object.entries(report.topicBreakdown).map(([topic, d]: [string, any]) => ({
          topic,
          domain: d.domain,
          totalQuestions: d.questionsCount,
          marksAvailable: d.marksAvailable,
          marksAwarded: d.marksObtained,
          percentage: d.percentage,
        }))
        : [],
      strengths: report?.strengths || [],
      revisionAreas: report?.weakAreas || [],
      practicalResults:
        report?.questionResults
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
      descriptiveResults:
        report?.questionResults
          ?.filter((q: any) => q.type === 'descriptive')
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

    response.cookies.set(RESULT_AUTH_COOKIE_NAME, resultToken, getResultCookieOptions());

    return response;
  } catch (error: unknown) {
    return NextResponse.json(
      { error: toSafeClientErrorMessage(error, 'Verification service error') },
      { status: 500 }
    );
  }
}
