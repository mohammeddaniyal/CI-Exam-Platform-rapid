import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorApi } from '@/lib/security/instructor-auth';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const monitorData = await ExamRepository.getExamMonitorData(id);
    return NextResponse.json(monitorData);
  } catch (error: any) {
    const message = error.message || 'Failed to load live monitor data';
    const status = /not found/i.test(message) ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
