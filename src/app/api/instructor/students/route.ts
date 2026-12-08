import { NextResponse } from 'next/server';
import { ExamRepository, ExamRepositoryError } from '@/lib/data/exam-repository';
import { requireInstructorIdentityApi } from '@/lib/security/instructor-auth';
import { toSafeClientErrorMessage } from '@/lib/security/config-validation';
import type { StudentVerificationStatus } from '@/types/exam';

export async function GET(request: Request) {
  const identityResult = await requireInstructorIdentityApi(request);
  if (identityResult.errorResponse) return identityResult.errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get('status')?.trim();
    const enrollmentParam = searchParams.get('enrollment')?.trim();

    if (enrollmentParam) {
      const student = await ExamRepository.getStudentProfileByEnrollment(enrollmentParam);
      return NextResponse.json({ students: student ? [student] : [] });
    }

    const verificationStatus: StudentVerificationStatus | undefined =
      statusParam === 'pending' || statusParam === 'verified' ? statusParam : undefined;
    const students = await ExamRepository.listStudentProfiles({ verificationStatus });
    return NextResponse.json({ students });
  } catch (error: unknown) {
    const status = error instanceof ExamRepositoryError ? error.status : 500;
    return NextResponse.json(
      { error: toSafeClientErrorMessage(error, 'Failed to list student profiles.') },
      { status }
    );
  }
}
