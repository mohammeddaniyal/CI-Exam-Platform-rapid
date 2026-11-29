import { NextResponse } from 'next/server';
import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorApi } from '@/lib/security/instructor-auth';

/**
 * Lightweight instructor-only settings payload endpoint.
 * Returns exam config, availability, and registration counts without
 * loading student session lists, event logs, or running expiration sweeps.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireInstructorApi(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const settingsData = await ExamRepository.getExamSettingsSummary(id);
    return NextResponse.json(settingsData);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load examination settings';
    return NextResponse.json(
      { error: message },
      { status: message.includes('not found') ? 404 : 500 }
    );
  }
}
