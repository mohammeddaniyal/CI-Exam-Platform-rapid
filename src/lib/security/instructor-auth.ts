import { NextResponse } from 'next/server';
import {
  getInstructorSessionSigningSecret,
  isStrongSecret,
  MIN_INSTRUCTOR_KEY_LENGTH,
} from './config-validation';
import {
  buildHttpOnlyCookieOptions,
  bytesToBase64Url,
  constantTimeEqualBytes,
  extractCookieValue,
  hmacSha256,
  sha256Bytes,
  signHmacJsonPayload,
  verifyHmacJsonPayload,
} from './tokens';
import {
  checkInstructorAuthRateLimit,
  clearInstructorAuthRateLimit,
  getClientRateLimitKey,
  recordFailedInstructorAuthAttempt,
  resetAllInstructorAuthRateLimits,
} from './rate-limiter';

export const INSTRUCTOR_AUTH_COOKIE_NAME = 'ci_instructor_auth';
const DEFAULT_DEV_INSTRUCTOR_KEY = 'CI-INSTRUCTOR-DEV-2026';
const DEFAULT_SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours

interface InstructorSessionPayload {
  v: 1;
  role: 'instructor';
  iat: number;
  exp: number;
  kf: string; // Key fingerprint tied to current INSTRUCTOR_ACCESS_KEY for instant rotation invalidation
}

/**
 * Resolves the configured instructor access key strictly on the server.
 * Fail-closed in production when INSTRUCTOR_ACCESS_KEY is unset, weak, or a placeholder.
 */
export function getConfiguredInstructorKey(): string | null {
  const envKey = process.env.INSTRUCTOR_ACCESS_KEY?.trim();
  if (envKey && envKey.length > 0) {
    if (
      process.env.NODE_ENV === 'production' &&
      !isStrongSecret(envKey, MIN_INSTRUCTOR_KEY_LENGTH)
    ) {
      return null;
    }
    return envKey;
  }

  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  return DEFAULT_DEV_INSTRUCTOR_KEY;
}

export function isInstructorAuthConfigured(): boolean {
  const configured = getConfiguredInstructorKey();
  if (!configured) return false;
  return getInstructorSessionSigningSecret(configured) !== null;
}

async function computeKeyFingerprint(configuredKey: string, sessionSecret: string): Promise<string> {
  const mac = await hmacSha256(`${sessionSecret}:key-epoch`, configuredKey);
  return bytesToBase64Url(mac.slice(0, 12));
}

/**
 * Constant-time server verification of candidate instructor access key.
 * Compares fixed-length SHA-256 digests so key length cannot leak via timing.
 */
export async function verifyInstructorAccessKey(candidateKey: string): Promise<boolean> {
  const configured = getConfiguredInstructorKey();
  if (!configured) return false;

  const trimmed = typeof candidateKey === 'string' ? candidateKey.trim() : '';
  if (!trimmed) return false;

  const [candidateDigest, configuredDigest] = await Promise.all([
    sha256Bytes(trimmed),
    sha256Bytes(configured),
  ]);
  return constantTimeEqualBytes(candidateDigest, configuredDigest);
}

/**
 * Generates an HMAC-SHA256 signed session token bound to the current access key.
 * Rotating INSTRUCTOR_ACCESS_KEY changes the fingerprint `kf`, immediately invalidating older cookies.
 */
export async function createInstructorSessionToken(nowMs = Date.now()): Promise<string> {
  const configured = getConfiguredInstructorKey();
  if (!configured) {
    throw new Error('Instructor access key is not configured.');
  }

  const secret = getInstructorSessionSigningSecret(configured);
  if (!secret) {
    throw new Error('Instructor session signing secret is not configured.');
  }

  const kf = await computeKeyFingerprint(configured, secret);
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + DEFAULT_SESSION_TTL_SECONDS;

  const payload: InstructorSessionPayload = {
    v: 1,
    role: 'instructor',
    iat,
    exp,
    kf,
  };

  return signHmacJsonPayload(secret, payload);
}

/**
 * Validates an instructor session cookie token signature, expiry, and key-rotation epoch.
 */
export async function verifyInstructorSessionToken(
  token: string | undefined | null,
  nowMs = Date.now()
): Promise<boolean> {
  if (!token || typeof token !== 'string') return false;

  const configured = getConfiguredInstructorKey();
  if (!configured) return false;

  const secret = getInstructorSessionSigningSecret(configured);
  if (!secret) return false;

  const parsed = await verifyHmacJsonPayload<Partial<InstructorSessionPayload>>(secret, token);
  if (!parsed) return false;
  if (parsed.v !== 1 || parsed.role !== 'instructor') return false;
  if (typeof parsed.exp !== 'number' || typeof parsed.iat !== 'number') return false;

  const nowSec = Math.floor(nowMs / 1000);
  if (parsed.exp <= nowSec) return false;

  const expectedKf = await computeKeyFingerprint(configured, secret);
  if (typeof parsed.kf !== 'string' || parsed.kf !== expectedKf) return false;

  return true;
}

export function getInstructorCookieOptions(maxAgeSeconds = DEFAULT_SESSION_TTL_SECONDS) {
  return buildHttpOnlyCookieOptions(maxAgeSeconds, '/');
}

export { extractCookieValue };

export async function isInstructorRequestAuthenticated(request: Request): Promise<boolean> {
  const token = extractCookieValue(request.headers.get('cookie'), INSTRUCTOR_AUTH_COOKIE_NAME);
  return verifyInstructorSessionToken(token);
}

export async function requireInstructorApi(request: Request): Promise<NextResponse | null> {
  const ok = await isInstructorRequestAuthenticated(request);
  if (!ok) {
    return NextResponse.json(
      { error: 'Instructor authentication required.' },
      { status: 401 }
    );
  }
  return null;
}

export {
  getClientRateLimitKey,
  checkInstructorAuthRateLimit,
  recordFailedInstructorAuthAttempt,
  clearInstructorAuthRateLimit,
  resetAllInstructorAuthRateLimits,
};

export function sanitizeInstructorRedirectTarget(rawTarget: string | null | undefined): string {
  if (!rawTarget || typeof rawTarget !== 'string') return '/instructor/submissions';
  const trimmed = rawTarget.trim();
  // Prevent open redirects and avoid bouncing back onto the login page
  if (
    !trimmed.startsWith('/instructor') ||
    trimmed.startsWith('/instructor/login') ||
    trimmed.startsWith('//')
  ) {
    return '/instructor/submissions';
  }
  return trimmed;
}
