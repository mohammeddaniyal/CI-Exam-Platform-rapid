import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import { isInstructorRequestAuthenticated, requireInstructorApi } from '@/lib/security/instructor-auth';
import {
  extractAllAttemptCookies,
  isStudentAttemptAuthorized,
  verifyAttemptSecretForSubmission,
} from '@/lib/security/student-attempt-auth';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const summaryFlag = searchParams.get('summary');
    const isSummary = summaryFlag === '1' || summaryFlag === 'true';

    // Require instructor auth OR active attempt ownership for this exam outside unflagged test calls
    const enforceAuth =
      !process.env.VITEST || request.headers.get('x-enforce-attempt-auth') === '1';

    const requestedSubmissionId = searchParams.get('sub')?.trim() || undefined;
    let activeAttemptSubmission = undefined;

    if (requestedSubmissionId) {
      const targetSub = await ExamRepository.getSubmission(requestedSubmissionId);
      if (targetSub && targetSub.examId === id && isStudentAttemptAuthorized(request, targetSub)) {
        activeAttemptSubmission = targetSub;
      }
    } else {
      const rawCookieHeader = request.headers.get('cookie');
      for (const candidate of extractAllAttemptCookies(rawCookieHeader)) {
        const sub = await ExamRepository.getSubmission(candidate.parsed.submissionId);
        if (sub && sub.examId === id && verifyAttemptSecretForSubmission(candidate.rawValue, sub)) {
          activeAttemptSubmission = sub;
          break;
        }
      }
    }

    if (enforceAuth) {
      const isInstructor = await isInstructorRequestAuthenticated(request);
      if (!isInstructor && !activeAttemptSubmission) {
        return NextResponse.json(
          { error: 'An active invitation attempt is required to access examination content.' },
          { status: 401 }
        );
      }
    }

    const session = isSummary
      ? await ExamRepository.getStudentExamSummary(id)
      : await ExamRepository.getStudentExamPayload(id, activeAttemptSubmission);

    if (!session) {
      return NextResponse.json(
        { error: 'Examination not found or not currently active.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ session });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load exam';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const body = await request.json();

    if (body.action === 'publish') {
      const exam = await ExamRepository.publishExam(id);
      return NextResponse.json({ exam });
    }

    if (body.action === 'update_settings') {
      const payload = body.settings && typeof body.settings === 'object' ? body.settings : body;
      try {
        const exam = await ExamRepository.updateExamConfig(id, payload);
        return NextResponse.json({ exam });
      } catch (err: any) {
        const status = /Structural edits/i.test(err.message || '') ? 409 : 400;
        return NextResponse.json({ error: err.message || 'Failed to update settings' }, { status });
      }
    }

    if (body.action === 'pause') {
      const result = await ExamRepository.pauseExam(id, body.reason);
      return NextResponse.json(result);
    }

    if (body.action === 'resume') {
      const result = await ExamRepository.resumeExam(id, body.reason);
      return NextResponse.json(result);
    }

    if (body.action === 'extend_global_time') {
      const result = await ExamRepository.extendExamGlobalTime(
        id,
        Number(body.additionalMinutes),
        body.reason
      );
      return NextResponse.json(result);
    }

    if (body.action === 'close') {
      const exam = await ExamRepository.closeExam(id, body.reason);
      return NextResponse.json({ exam });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to update exam' }, { status: 400 });
  }
}
