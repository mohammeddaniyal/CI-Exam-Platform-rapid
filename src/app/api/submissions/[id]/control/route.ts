import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorApi } from '@/lib/security/instructor-auth';
import { omitServerSubmissionSecrets } from '@/lib/security/student-attempt-auth';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const sub = await ExamRepository.getSubmission(id);
    if (!sub) {
      return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
    }
    const [exam, snapshot, events] = await Promise.all([
      ExamRepository.getExam(sub.examId),
      ExamRepository.getSubmissionSessionSnapshot(id),
      ExamRepository.listSessionEvents({ submissionId: id, sortOrder: 'desc' }),
    ]);
    const safeSubmission = omitServerSubmissionSecrets(sub);

    return NextResponse.json({
      submission: safeSubmission,
      exam,
      snapshot,
      events,
      interventions: safeSubmission.interventions || [],
      instructorNotes: safeSubmission.instructorNotes || [],
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to load session controls' }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const body = await request.json();
    const action = body.action as string;
    const reason = typeof body.reason === 'string' ? body.reason : '';

    let updatedSub;
    let extra: Record<string, unknown> = {};

    if (action === 'extend_time') {
      updatedSub = await ExamRepository.extendSessionTime(id, Number(body.additionalMinutes), reason);
    } else if (action === 'suspend') {
      updatedSub = await ExamRepository.suspendSession(id, reason);
    } else if (action === 'resume') {
      updatedSub = await ExamRepository.resumeSession(id, reason || 'Resumed by instructor');
    } else if (action === 'force_submit') {
      if (body.confirm !== true) {
        return NextResponse.json(
          { error: 'Explicit confirmation (confirm: true) is required to force-submit an attempt.' },
          { status: 400 }
        );
      }
      const res = await ExamRepository.forceSubmitSession(id, reason || 'Force-submitted by instructor');
      updatedSub = res.submission;
      extra = { alreadyFinalized: res.alreadyFinalized, report: res.report };
    } else if (action === 'disqualify') {
      if (body.confirm !== true) {
        return NextResponse.json(
          { error: 'Explicit confirmation (confirm: true) is required to disqualify an attempt.' },
          { status: 400 }
        );
      }
      updatedSub = await ExamRepository.disqualifySubmission(id, reason);
    } else if (action === 'add_note') {
      updatedSub = await ExamRepository.addSessionNote(id, typeof body.note === 'string' ? body.note : '');
    } else {
      return NextResponse.json({ error: 'Unknown instructor control action.' }, { status: 400 });
    }

    const [snapshot, events] = await Promise.all([
      ExamRepository.getSubmissionSessionSnapshot(id),
      ExamRepository.listSessionEvents({ submissionId: id, sortOrder: 'desc' }),
    ]);
    const safeSubmission = omitServerSubmissionSecrets(updatedSub);

    return NextResponse.json({
      success: true,
      submission: safeSubmission,
      snapshot,
      events,
      interventions: safeSubmission.interventions || [],
      instructorNotes: safeSubmission.instructorNotes || [],
      ...extra,
    });
  } catch (error: any) {
    const msg = error.message || 'Control action failed';
    const status = /not found/i.test(msg)
      ? 404
      : /invalid session transition|cannot /i.test(msg)
      ? 409
      : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
