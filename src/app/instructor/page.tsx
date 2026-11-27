import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  verifyInstructorSessionToken,
} from '@/lib/security/instructor-auth';

export default async function InstructorIndexPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(INSTRUCTOR_AUTH_COOKIE_NAME)?.value;
  const authenticated = await verifyInstructorSessionToken(token);

  if (!authenticated) {
    redirect('/instructor/login?next=%2Finstructor%2Fsubmissions');
  }

  redirect('/instructor/submissions');
}
