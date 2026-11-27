import { NextResponse, type NextRequest } from 'next/server';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  verifyInstructorSessionToken,
  sanitizeInstructorRedirectTarget,
} from '@/lib/security/instructor-auth';

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (!pathname.startsWith('/instructor')) {
    return NextResponse.next();
  }

  const token = request.cookies.get(INSTRUCTOR_AUTH_COOKIE_NAME)?.value;
  const isAuthenticated = await verifyInstructorSessionToken(token);

  if (pathname === '/instructor/login') {
    if (isAuthenticated) {
      const target = sanitizeInstructorRedirectTarget(request.nextUrl.searchParams.get('next'));
      return NextResponse.redirect(new URL(target, request.url));
    }
    return NextResponse.next();
  }

  if (!isAuthenticated) {
    const loginUrl = new URL('/instructor/login', request.url);
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/instructor/:path*'],
};
