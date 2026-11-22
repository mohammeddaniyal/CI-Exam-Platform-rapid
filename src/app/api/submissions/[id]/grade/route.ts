import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    if (body.action === 'finalize') {
      const submission = ExamRepository.finalizeGrading(id);
      return NextResponse.json({ success: true, submission });
    }

    const { questionId, criteriaMarks, feedback } = body;
    if (!questionId || !criteriaMarks) {
      return NextResponse.json(
        { error: 'Question ID and criteria marks are required.' },
        { status: 400 }
      );
    }

    const result = ExamRepository.gradePracticalQuestion(id, questionId, criteriaMarks, feedback);
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to grade practical question' }, { status: 400 });
  }
}
