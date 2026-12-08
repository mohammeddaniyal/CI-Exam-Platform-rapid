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

export interface PlatformInstructorDefinition {
  id: 'inst-daniyal' | 'inst-sachin';
  displayName: 'Mohammed Daniyal' | 'Sachin Sharma';
  envKeyName: 'INSTRUCTOR_KEY_DANIYAL' | 'INSTRUCTOR_KEY_SACHIN';
  authUserIdEnvName: 'INSTRUCTOR_AUTH_USER_ID_DANIYAL' | 'INSTRUCTOR_AUTH_USER_ID_SACHIN';
  defaultAuthUserId: string;
}

export const PLATFORM_INSTRUCTORS: readonly PlatformInstructorDefinition[] = [
  {
    id: 'inst-daniyal',
    displayName: 'Mohammed Daniyal',
    envKeyName: 'INSTRUCTOR_KEY_DANIYAL',
    authUserIdEnvName: 'INSTRUCTOR_AUTH_USER_ID_DANIYAL',
    defaultAuthUserId: 'auth-inst-daniyal',
  },
  {
    id: 'inst-sachin',
    displayName: 'Sachin Sharma',
    envKeyName: 'INSTRUCTOR_KEY_SACHIN',
    authUserIdEnvName: 'INSTRUCTOR_AUTH_USER_ID_SACHIN',
    defaultAuthUserId: 'auth-inst-sachin',
  },
] as const;

export interface AuthenticatedInstructorIdentity {
  instructorId: string;
  authUserId: string;
  displayName: string;
}

export interface InstructorSessionInfo {
  authenticated: boolean;
  instructor: AuthenticatedInstructorIdentity | null;
  authMode: 'personal_key' | 'shared_key' | 'unauthenticated';
}

interface InstructorSessionPayload {
  v: 1 | 2;
  role: 'instructor';
  instructorId?: string;
  displayName?: string;
  iat: number;
  exp: number;
  kf: string; // Key fingerprint tied to current configured key(s) for instant rotation invalidation
}

function readConfiguredPersonalKey(envName: string): string | null {
  const raw = process.env[envName]?.trim();
  if (!raw || raw.length === 0) return null;
  if (process.env.NODE_ENV === 'production' && !isStrongSecret(raw, MIN_INSTRUCTOR_KEY_LENGTH)) {
    return null;
  }
  return raw;
}

export function getConfiguredInstructorKeyEntries(): Array<{
  def: PlatformInstructorDefinition;
  key: string;
  authUserId: string;
}> {
  const entries: Array<{
    def: PlatformInstructorDefinition;
    key: string;
    authUserId: string;
  }> = [];

  for (const def of PLATFORM_INSTRUCTORS) {
    const key = readConfiguredPersonalKey(def.envKeyName);
    if (key) {
      const authUserId = process.env[def.authUserIdEnvName]?.trim() || def.defaultAuthUserId;
      entries.push({ def, key, authUserId });
    }
  }

  return entries;
}

export function getInstructorIdentityById(
  instructorId: string | undefined | null
): AuthenticatedInstructorIdentity | null {
  if (!instructorId) return null;
  const def = PLATFORM_INSTRUCTORS.find((item) => item.id === instructorId);
  if (!def) return null;
  const authUserId = process.env[def.authUserIdEnvName]?.trim() || def.defaultAuthUserId;
  return {
    instructorId: def.id,
    authUserId,
    displayName: def.displayName,
  };
}

export function getInstructorKeyConfigurationStatus(): {
  hasSharedKey: boolean;
  configuredInstructors: Array<{ id: string; displayName: string; envKeyName: string; configured: boolean }>;
  allPersonalKeysConfigured: boolean;
} {
  const sharedEnv = process.env.INSTRUCTOR_ACCESS_KEY?.trim();
  const hasSharedKey = Boolean(
    sharedEnv &&
      sharedEnv.length > 0 &&
      (process.env.NODE_ENV !== 'production' || isStrongSecret(sharedEnv, MIN_INSTRUCTOR_KEY_LENGTH))
  );

  const configuredInstructors = PLATFORM_INSTRUCTORS.map((def) => ({
    id: def.id,
    displayName: def.displayName,
    envKeyName: def.envKeyName,
    configured: readConfiguredPersonalKey(def.envKeyName) !== null,
  }));

  return {
    hasSharedKey,
    configuredInstructors,
    allPersonalKeysConfigured: configuredInstructors.every((i) => i.configured),
  };
}

/**
 * Resolves the configured shared instructor access key strictly on the server.
 * Fail-closed in production when no instructor keys are configured.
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

  const personal = getConfiguredInstructorKeyEntries();
  if (personal.length > 0) {
    return personal[0].key;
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
  const personalMaterial = getConfiguredInstructorKeyEntries()
    .map((e) => `${e.def.id}:${e.key}`)
    .join('|');
  const material = `${configuredKey}::${personalMaterial}`;
  const mac = await hmacSha256(`${sessionSecret}:key-epoch`, material);
  return bytesToBase64Url(mac.slice(0, 12));
}

export async function resolveInstructorByAccessKey(candidateKey: string): Promise<{
  valid: boolean;
  instructor: AuthenticatedInstructorIdentity | null;
}> {
  const trimmed = typeof candidateKey === 'string' ? candidateKey.trim() : '';
  if (!trimmed) {
    return { valid: false, instructor: null };
  }

  const candidateDigest = await sha256Bytes(trimmed);
  const personalEntries = getConfiguredInstructorKeyEntries();

  let matchedPersonal: AuthenticatedInstructorIdentity | null = null;
  let personalMatchCount = 0;

  for (const entry of personalEntries) {
    const entryDigest = await sha256Bytes(entry.key);
    if (constantTimeEqualBytes(candidateDigest, entryDigest)) {
      personalMatchCount += 1;
      matchedPersonal = {
        instructorId: entry.def.id,
        authUserId: entry.authUserId,
        displayName: entry.def.displayName,
      };
    }
  }

  // Reject ambiguous duplicate personal keys across multiple instructors
  if (personalMatchCount > 1) {
    return { valid: false, instructor: null };
  }
  if (personalMatchCount === 1 && matchedPersonal) {
    return { valid: true, instructor: matchedPersonal };
  }

  const sharedConfigured = getConfiguredInstructorKey();
  if (!sharedConfigured) {
    return { valid: false, instructor: null };
  }
  const sharedDigest = await sha256Bytes(sharedConfigured);
  const sharedOk = constantTimeEqualBytes(candidateDigest, sharedDigest);
  return { valid: sharedOk, instructor: null };
}

/**
 * Constant-time server verification of candidate instructor access key.
 * Compares fixed-length SHA-256 digests so key length cannot leak via timing.
 */
export async function verifyInstructorAccessKey(candidateKey: string): Promise<boolean> {
  const resolved = await resolveInstructorByAccessKey(candidateKey);
  return resolved.valid;
}

/**
 * Generates an HMAC-SHA256 signed session token bound to configured key(s)
 * and optional server-resolved instructor identity.
 */
export async function createInstructorSessionToken(
  nowMsOrOptions: number | { nowMs?: number; instructorId?: string } = Date.now()
): Promise<string> {
  const nowMs =
    typeof nowMsOrOptions === 'number'
      ? nowMsOrOptions
      : (nowMsOrOptions?.nowMs ?? Date.now());
  const requestedInstructorId =
    typeof nowMsOrOptions === 'object' && nowMsOrOptions !== null
      ? nowMsOrOptions.instructorId
      : undefined;

  const configured = getConfiguredInstructorKey();
  if (!configured) {
    throw new Error('Instructor access key is not configured.');
  }

  const secret = getInstructorSessionSigningSecret(configured);
  if (!secret) {
    throw new Error('Instructor session signing secret is not configured.');
  }

  const identity = requestedInstructorId
    ? getInstructorIdentityById(requestedInstructorId)
    : null;
  if (requestedInstructorId && !identity) {
    throw new Error(`Unknown instructor ID: ${requestedInstructorId}`);
  }

  const kf = await computeKeyFingerprint(configured, secret);
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + DEFAULT_SESSION_TTL_SECONDS;

  const payload: InstructorSessionPayload = identity
    ? {
        v: 2,
        role: 'instructor',
        instructorId: identity.instructorId,
        displayName: identity.displayName,
        iat,
        exp,
        kf,
      }
    : {
        v: 1,
        role: 'instructor',
        iat,
        exp,
        kf,
      };

  return signHmacJsonPayload(secret, payload);
}

/**
 * Validates and decodes an instructor session cookie token.
 */
export async function verifyInstructorSessionPayload(
  token: string | undefined | null,
  nowMs = Date.now()
): Promise<InstructorSessionInfo> {
  const unauth: InstructorSessionInfo = {
    authenticated: false,
    instructor: null,
    authMode: 'unauthenticated',
  };

  if (!token || typeof token !== 'string') return unauth;

  const configured = getConfiguredInstructorKey();
  if (!configured) return unauth;

  const secret = getInstructorSessionSigningSecret(configured);
  if (!secret) return unauth;

  const parsed = await verifyHmacJsonPayload<Partial<InstructorSessionPayload>>(secret, token);
  if (!parsed) return unauth;
  if ((parsed.v !== 1 && parsed.v !== 2) || parsed.role !== 'instructor') return unauth;
  if (typeof parsed.exp !== 'number' || typeof parsed.iat !== 'number') return unauth;

  const nowSec = Math.floor(nowMs / 1000);
  if (parsed.exp <= nowSec) return unauth;

  const expectedKf = await computeKeyFingerprint(configured, secret);
  if (typeof parsed.kf !== 'string' || parsed.kf !== expectedKf) return unauth;

  if (parsed.v === 2 && parsed.instructorId) {
    const resolved = getInstructorIdentityById(parsed.instructorId);
    if (!resolved) return unauth;
    return {
      authenticated: true,
      instructor: resolved,
      authMode: 'personal_key',
    };
  }

  return {
    authenticated: true,
    instructor: null,
    authMode: 'shared_key',
  };
}

/**
 * Validates an instructor session cookie token signature, expiry, and key-rotation epoch.
 */
export async function verifyInstructorSessionToken(
  token: string | undefined | null,
  nowMs = Date.now()
): Promise<boolean> {
  const info = await verifyInstructorSessionPayload(token, nowMs);
  return info.authenticated;
}

export function getInstructorCookieOptions(maxAgeSeconds = DEFAULT_SESSION_TTL_SECONDS) {
  return buildHttpOnlyCookieOptions(maxAgeSeconds, '/');
}

export { extractCookieValue };

export async function getInstructorSessionFromRequest(
  request: Request
): Promise<InstructorSessionInfo> {
  const token = extractCookieValue(request.headers.get('cookie'), INSTRUCTOR_AUTH_COOKIE_NAME);
  return verifyInstructorSessionPayload(token);
}

export async function isInstructorRequestAuthenticated(request: Request): Promise<boolean> {
  const session = await getInstructorSessionFromRequest(request);
  return session.authenticated;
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

/**
 * Requires an authenticated instructor session mapped to a concrete DB instructor
 * identity (Mohammed Daniyal or Sachin Sharma) derived strictly from server credentials.
 */
export async function requireInstructorIdentityApi(
  request: Request
): Promise<
  { instructor: AuthenticatedInstructorIdentity; errorResponse?: never } | { instructor?: never; errorResponse: NextResponse }
> {
  const session = await getInstructorSessionFromRequest(request);
  if (!session.authenticated) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Instructor authentication required.' },
        { status: 401 }
      ),
    };
  }
  if (!session.instructor) {
    return {
      errorResponse: NextResponse.json(
        {
          error:
            'Personal instructor account mapping is required to create or manage sessions. Configure INSTRUCTOR_KEY_DANIYAL / INSTRUCTOR_KEY_SACHIN on the server and sign in with your personal instructor key.',
        },
        { status: 403 }
      ),
    };
  }
  return { instructor: session.instructor };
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
