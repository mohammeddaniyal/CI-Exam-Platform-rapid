import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  verifyInstructorSessionToken,
} from '@/lib/security/instructor-auth';

/**
 * Verifies the server-signed instructor session cookie inside Server Components
 * and fails closed to `/instructor/login` before querying privileged data.
 */
export async function requireInstructorServerSession(nextPath?: string): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(INSTRUCTOR_AUTH_COOKIE_NAME)?.value;
  const isAuthenticated = await verifyInstructorSessionToken(token);

  if (!isAuthenticated) {
    redirect(
      nextPath
        ? `/instructor/login?next=${encodeURIComponent(nextPath)}`
        : '/instructor/login'
    );
  }
}
