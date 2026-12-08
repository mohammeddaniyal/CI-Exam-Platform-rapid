import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  InstructorSessionInfo,
  verifyInstructorSessionPayload,
} from '@/lib/security/instructor-auth';

/**
 * Verifies and resolves the server-signed instructor session cookie inside Server Components
 * and fails closed to `/instructor/login` before querying privileged data.
 */
export async function requireInstructorServerSession(
  nextPath?: string
): Promise<InstructorSessionInfo> {
  const cookieStore = await cookies();
  const token = cookieStore.get(INSTRUCTOR_AUTH_COOKIE_NAME)?.value;
  const session = await verifyInstructorSessionPayload(token);

  if (!session.authenticated) {
    redirect(
      nextPath
        ? `/instructor/login?next=${encodeURIComponent(nextPath)}`
        : '/instructor/login'
    );
  }

  return session;
}

export async function getOptionalInstructorServerSession(): Promise<InstructorSessionInfo> {
  const cookieStore = await cookies();
  const token = cookieStore.get(INSTRUCTOR_AUTH_COOKIE_NAME)?.value;
  return verifyInstructorSessionPayload(token);
}
