import { NextResponse } from 'next/server';
import { ExamRepository, ExamRepositoryError } from '@/lib/data/exam-repository';
import { isInstructorRequestAuthenticated } from '@/lib/security/instructor-auth';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';
import { isStudentAttemptAuthorized } from '@/lib/security/student-attempt-auth';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const isInstructor = await isInstructorRequestAuthenticated(request);
    const existing = await ExamRepository.getSubmission(id);

    if (!existing) {
      return NextResponse.json(
        { error: isInstructor ? 'Submission not found' : 'Authentication required.' },
        { status: isInstructor ? 404 : 401 }
      );
    }

    if (!isInstructor && !isStudentAttemptAuthorized(request, existing)) {
      return NextResponse.json(
        { error: 'Authentication required to access this examination session.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const tabId = searchParams.get('tabId') || request.headers.get('x-session-tab-id') || undefined;
    const snapshot = await ExamRepository.getSubmissionSessionSnapshot(id, tabId);
    return NextResponse.json({ session: snapshot });
  } catch (error: unknown) {
    const msg = toSafeClientErrorMessage(error, 'Failed to fetch session state', [/not found/i]);
    const status =
      error instanceof ExamRepositoryError
        ? error.status
        : /not found/i.test(msg)
        ? 404
        : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  let submissionId = '';
  let resolvedTabId: string | undefined;

  try {
    const { id } = await params;
    submissionId = id;
    const existing = await ExamRepository.getSubmission(id);
    if (!existing || !isStudentAttemptAuthorized(request, existing)) {
      return NextResponse.json(
        { error: 'Authentication required to access this examination session.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const action = body.action as string;
    const rawBodyTab = typeof body.tabId === 'string' && body.tabId.trim() ? body.tabId.trim() : undefined;
    const rawHeaderTab = request.headers.get('x-session-tab-id')?.trim() || undefined;
    resolvedTabId = rawBodyTab || rawHeaderTab;

    if (action === 'enter') {
      const snapshot = await ExamRepository.enterSession(id, {
        tabId: resolvedTabId,
        rulesAcknowledged: Boolean(body.rulesAcknowledged),
        fullscreenActive: typeof body.fullscreenActive === 'boolean' ? body.fullscreenActive : undefined,
      });
      return NextResponse.json({ success: true, session: snapshot });
    }

    if (action === 'heartbeat') {
      const snapshot = await ExamRepository.recordHeartbeat(id, { tabId: resolvedTabId });
      return NextResponse.json({ success: true, session: snapshot });
    }

    if (action === 'claim_tab') {
      if (!resolvedTabId) {
        return NextResponse.json({ error: 'tabId is required to claim active session.' }, { status: 400 });
      }
      const snapshot = await ExamRepository.claimSessionTab(id, resolvedTabId);
      return NextResponse.json({ success: true, session: snapshot });
    }

    if (action === 'violation' || action === 'navigation_attempt') {
      const eventType = action === 'navigation_attempt' ? 'navigation_attempt' : body.type;
      if (
        eventType !== 'tab_hidden' &&
        eventType !== 'tab_visible' &&
        eventType !== 'fullscreen_exited' &&
        eventType !== 'fullscreen_entered' &&
        eventType !== 'navigation_attempt'
      ) {
        return NextResponse.json({ error: 'Invalid focus event type.' }, { status: 400 });
      }

      const result = await ExamRepository.recordFocusEvent(id, {
        type: eventType,
        tabId: resolvedTabId,
        incidentId: typeof body.incidentId === 'string' ? body.incidentId : undefined,
        trigger: typeof body.trigger === 'string' ? body.trigger.slice(0, 64) : undefined,
      });

      return NextResponse.json({
        success: true,
        session: result.snapshot,
        countedViolation: result.countedViolation,
        autoSubmitted: result.autoSubmitted,
      });
    }

    return NextResponse.json({ error: 'Unknown session action.' }, { status: 400 });
  } catch (error: unknown) {
    const msg = toSafeClientErrorMessage(error, 'Session action failed', [
      /disqualified/i,
      /ended|already|cannot reclaim|another tab|Active tab token/i,
      /not found/i,
    ]);
    const status =
      error instanceof ExamRepositoryError
        ? error.status
        : /disqualified/i.test(msg)
        ? 403
        : /ended|already|cannot reclaim|another tab/i.test(msg)
        ? 409
        : /not found/i.test(msg)
        ? 404
        : 400;

    let sessionSnapshot = null;
    if (status === 409 && submissionId && resolvedTabId) {
      try {
        sessionSnapshot = await ExamRepository.getSubmissionSessionSnapshot(submissionId, resolvedTabId);
      } catch {
        // Omit snapshot if unavailable
      }
    }

    return NextResponse.json(
      sessionSnapshot ? { error: msg, session: sessionSnapshot } : { error: msg },
      { status }
    );
  }
}
