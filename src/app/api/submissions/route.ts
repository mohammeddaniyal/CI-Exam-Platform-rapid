import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const examId = searchParams.get('examId');
    const submissions = examId
      ? ExamRepository.listSubmissionsForExam(examId)
      : ExamRepository.listAllSubmissions();
    return NextResponse.json({ submissions });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { examId, studentName, studentEmail, studentId } = body;

    if (!examId || !studentName || studentName.trim().length === 0) {
      return NextResponse.json(
        { error: 'Exam ID and Student Name are required to begin.' },
        { status: 400 }
      );
    }

    const submission = ExamRepository.startSubmission(examId, {
      studentName: studentName.trim(),
      studentEmail: studentEmail?.trim(),
      studentId: studentId?.trim(),
    });

    return NextResponse.json({ submission }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to start submission' }, { status: 400 });
  }
}
