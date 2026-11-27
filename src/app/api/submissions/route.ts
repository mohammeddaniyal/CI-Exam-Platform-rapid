import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorApi } from '@/lib/security/instructor-auth';

export async function GET(request: Request) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(request.url);
    const examId = searchParams.get('examId');
    const submissions = examId
      ? ExamRepository.listSubmissionsForExam(examId)
      : ExamRepository.listAllSubmissions();
    const sanitized = submissions.map(({ accessCodeHash, accessCodeSalt, ...sub }) => sub);
    return NextResponse.json({ submissions: sanitized });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { examId, studentName, studentEmail, clientAttemptKey } = body;

    if (!examId || typeof examId !== 'string') {
      return NextResponse.json(
        { error: 'Valid Examination ID is required.' },
        { status: 400 }
      );
    }

    if (!studentName || typeof studentName !== 'string' || studentName.trim().length === 0) {
      return NextResponse.json(
        { error: 'Student full name is required to begin the examination.' },
        { status: 400 }
      );
    }

    // Sanitize email if provided
    const email = typeof studentEmail === 'string' && studentEmail.trim().length > 0
      ? studentEmail.trim().toLowerCase()
      : undefined;

    const result = ExamRepository.startSubmission(examId, {
      studentName: studentName.trim(),
      studentEmail: email,
      clientAttemptKey: typeof clientAttemptKey === 'string' ? clientAttemptKey.trim() : undefined,
    });

    // Never expose accessCodeHash or salt in API responses
    const { accessCodeHash, accessCodeSalt, ...safeSubmission } = result;

    return NextResponse.json(
      {
        submission: safeSubmission,
        studentReference: result.studentReference,
        accessCode: result.accessCode,
        isExistingAttempt: result.isExistingAttempt ?? false,
      },
      { status: 201 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to start submission' },
      { status: 400 }
    );
  }
}
