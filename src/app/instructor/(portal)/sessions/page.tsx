import { ExamRepository } from '@/lib/data/exam-repository';
import { getInstructorKeyConfigurationStatus } from '@/lib/security/instructor-auth';
import { requireInstructorServerSession } from '@/lib/security/instructor-server';
import { isDevelopmentDemoModeAllowed } from '@/utils/supabase/admin';
import { InstructorSessionsClient } from '@/components/instructor/instructor-sessions-client';

export const dynamic = 'force-dynamic';

export default async function InstructorSessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ examId?: string }>;
}) {
  const sessionInfo = await requireInstructorServerSession('/instructor/sessions');
  const resolvedSearch = await searchParams;

  const [sessions, allExams] = await Promise.all([
    ExamRepository.listExamSessions(),
    ExamRepository.listExams(),
  ]);

  const availableExams = allExams
    .filter((e) => e.status === 'published')
    .map((e) => ({
      id: e.id,
      title: e.title,
      description: e.description,
      durationMinutes: e.durationMinutes,
      totalMarks: e.totalMarks,
    }));

  return (
    <InstructorSessionsClient
      initialSessions={sessions}
      availableExams={availableExams}
      initialExamId={resolvedSearch?.examId}
      currentInstructor={sessionInfo.instructor}
      authMode={sessionInfo.authMode}
      keyConfigStatus={getInstructorKeyConfigurationStatus()}
      allowDemoMode={isDevelopmentDemoModeAllowed()}
    />
  );
}
