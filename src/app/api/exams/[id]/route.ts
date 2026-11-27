import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorApi } from '@/lib/security/instructor-auth';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = ExamRepository.getStudentExamPayload(id);

    if (!session) {
      return NextResponse.json(
        { error: 'Examination not found or not currently active.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ session });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to load exam' }, { status: 500 });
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
      const exam = ExamRepository.publishExam(id);
      return NextResponse.json({ exam });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to update exam' }, { status: 400 });
  }
}
