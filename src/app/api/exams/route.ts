import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorApi } from '@/lib/security/instructor-auth';

export async function GET(request: Request) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const exams = ExamRepository.listExams();
    return NextResponse.json({ exams });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to list exams' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const body = await request.json();
    const { title, description, instructions, durationMinutes, passingPercentage, sections, questionIds, status } = body;

    const hasSections = Array.isArray(sections) && sections.length > 0;
    const hasQuestions = Array.isArray(questionIds) && questionIds.length > 0;

    if (!title || !durationMinutes || (!hasSections && !hasQuestions)) {
      return NextResponse.json(
        { error: 'Title, duration in minutes, and at least one section or question are required.' },
        { status: 400 }
      );
    }

    const exam = ExamRepository.createExam({
      title,
      description: description || '',
      instructions: instructions || 'Answer all questions carefully.',
      durationMinutes: Number(durationMinutes),
      passingPercentage: passingPercentage ? Number(passingPercentage) : 60,
      allowPartialCredit: false,
      status: status === 'published' ? 'published' : 'draft',
      sections: hasSections ? sections : undefined,
      questionIds: hasQuestions ? questionIds : undefined
    });

    return NextResponse.json({ exam }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to create exam' }, { status: 400 });
  }
}
