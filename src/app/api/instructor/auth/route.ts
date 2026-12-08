import { NextResponse } from 'next/server';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  isInstructorAuthConfigured,
  getInstructorSessionFromRequest,
  resolveInstructorByAccessKey,
  createInstructorSessionToken,
  getInstructorCookieOptions,
  getClientRateLimitKey,
  checkInstructorAuthRateLimit,
  recordFailedInstructorAuthAttempt,
  clearInstructorAuthRateLimit,
} from '@/lib/security/instructor-auth';

export async function GET(request: Request) {
  const session = await getInstructorSessionFromRequest(request);
  return NextResponse.json({
    authenticated: session.authenticated,
    configured: isInstructorAuthConfigured(),
    ...(session.instructor ? { instructor: session.instructor } : {}),
  });
}

export async function POST(request: Request) {
  try {
    if (!isInstructorAuthConfigured()) {
      return NextResponse.json(
        { error: 'Instructor authentication is not configured on the server.' },
        { status: 503 }
      );
    }

    const clientKey = getClientRateLimitKey(request);
    const rateLimit = await checkInstructorAuthRateLimit(clientKey);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: 'Too many failed access key attempts. Please wait before trying again.',
          retryAfterSeconds: rateLimit.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json().catch(() => null);
    const accessKey = body && typeof body.accessKey === 'string' ? body.accessKey : '';

    if (!accessKey.trim()) {
      return NextResponse.json(
        { error: 'Instructor access key is required.' },
        { status: 400 }
      );
    }

    const resolved = await resolveInstructorByAccessKey(accessKey);
    if (!resolved.valid) {
      await recordFailedInstructorAuthAttempt(clientKey);
      return NextResponse.json(
        { error: 'Invalid instructor access key.' },
        { status: 401 }
      );
    }

    await clearInstructorAuthRateLimit(clientKey);
    const token = await createInstructorSessionToken({
      instructorId: resolved.instructor?.instructorId,
    });

    const response = NextResponse.json({
      authenticated: true,
      instructor: resolved.instructor,
    });
    response.cookies.set(INSTRUCTOR_AUTH_COOKIE_NAME, token, getInstructorCookieOptions());
    return response;
  } catch {
    return NextResponse.json(
      { error: 'Unable to process authentication request.' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(INSTRUCTOR_AUTH_COOKIE_NAME, '', getInstructorCookieOptions(0));
  return response;
}
