import { ExamRepository } from '@/lib/data/exam-repository';
import { StudentSessionJoinClient } from '@/components/exam/student-session-join-client';

export const dynamic = 'force-dynamic';

export default async function StudentInvitationJoinPage({
  params,
}: {
  params: Promise<{ invitationToken: string }>;
}) {
  const { invitationToken } = await params;
  const session = await ExamRepository.getPublicSessionByToken(invitationToken);

  return (
    <StudentSessionJoinClient
      invitationToken={invitationToken}
      initialSession={session}
    />
  );
}
