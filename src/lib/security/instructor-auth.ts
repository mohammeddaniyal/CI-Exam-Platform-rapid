import { NextResponse } from 'next/server';

export const INSTRUCTOR_AUTH_COOKIE_NAME = 'ci_instructor_auth';
const DEFAULT_DEV_INSTRUCTOR_KEY = 'CI-INSTRUCTOR-DEV-2026';
const DEFAULT_SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const textEncoder = new TextEncoder();

interface InstructorSessionPayload {
  v: 1;
  role: 'instructor';
  iat: number;
  exp: number;
  kf: string; // Key fingerprint tied to current INSTRUCTOR_ACCESS_KEY for instant rotation invalidation
}

interface RateLimitEntry {
  count: number;
  lockedUntil: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __codeImpactInstructorAuthRateLimit: Map<string, RateLimitEntry> | undefined;
}

const rateLimitStore: Map<string, RateLimitEntry> =
  globalThis.__codeImpactInstructorAuthRateLimit || new Map<string, RateLimitEntry>();
if (!globalThis.__codeImpactInstructorAuthRateLimit) {
  globalThis.__codeImpactInstructorAuthRateLimit = rateLimitStore;
}

function getRateLimitConfig() {
  const maxAttemptsRaw = Number(process.env.INSTRUCTOR_AUTH_MAX_ATTEMPTS || '5');
  const windowMinutesRaw = Number(process.env.INSTRUCTOR_AUTH_WINDOW_MINUTES || '15');
  return {
    maxAttempts: Number.isFinite(maxAttemptsRaw) && maxAttemptsRaw > 0 ? Math.floor(maxAttemptsRaw) : 5,
    windowMs:
      (Number.isFinite(windowMinutesRaw) && windowMinutesRaw > 0 ? windowMinutesRaw : 15) * 60 * 1000,
  };
}

/**
 * Resolves the configured instructor access key strictly on the server.
 * Fail-closed in production when INSTRUCTOR_ACCESS_KEY is unset.
 */
export function getConfiguredInstructorKey(): string | null {
  const envKey = process.env.INSTRUCTOR_ACCESS_KEY?.trim();
  if (envKey && envKey.length > 0) {
    return envKey;
  }

  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  return DEFAULT_DEV_INSTRUCTOR_KEY;
}

export function isInstructorAuthConfigured(): boolean {
  return getConfiguredInstructorKey() !== null;
}

function getSessionSecret(configuredKey: string): string {
  const explicitSecret = process.env.INSTRUCTOR_SESSION_SECRET?.trim() || process.env.AUTH_SECRET?.trim();
  if (explicitSecret && explicitSecret.length > 0) {
    return explicitSecret;
  }
  return `ci-instructor-session:${configuredKey}`;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', textEncoder.encode(value));
  return new Uint8Array(digest);
}

async function hmacSha256(secret: string, message: string): Promise<Uint8Array> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, textEncoder.encode(message));
  return new Uint8Array(sig);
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

  const secret = getSessionSecret(configured);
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

  const encodedPayload = bytesToBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const signature = await hmacSha256(secret, encodedPayload);
  return `${encodedPayload}.${bytesToBase64Url(signature)}`;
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

  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return false;

  const providedSig = base64UrlToBytes(encodedSig);
  const payloadBytes = base64UrlToBytes(encodedPayload);
  if (!providedSig || !payloadBytes) return false;

  const secret = getSessionSecret(configured);
  const expectedSig = await hmacSha256(secret, encodedPayload);
  if (!constantTimeEqualBytes(providedSig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as Partial<InstructorSessionPayload>;
    if (parsed.v !== 1 || parsed.role !== 'instructor') return false;
    if (typeof parsed.exp !== 'number' || typeof parsed.iat !== 'number') return false;

    const nowSec = Math.floor(nowMs / 1000);
    if (parsed.exp <= nowSec) return false;

    const expectedKf = await computeKeyFingerprint(configured, secret);
    if (typeof parsed.kf !== 'string' || parsed.kf !== expectedKf) return false;

    return true;
  } catch {
    return false;
  }
}

export function getInstructorCookieOptions(maxAgeSeconds = DEFAULT_SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: maxAgeSeconds,
    path: '/',
  };
}

export function extractCookieValue(cookieHeader: string | null | undefined, cookieName: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const rawPair of pairs) {
    const idx = rawPair.indexOf('=');
    if (idx === -1) continue;
    const name = rawPair.slice(0, idx).trim();
    if (name === cookieName) {
      const val = rawPair.slice(idx + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return null;
}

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

export function getClientRateLimitKey(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const firstIp = forwardedFor.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'local-client';
}

export function checkInstructorAuthRateLimit(clientKey: string, nowMs = Date.now()) {
  const { maxAttempts } = getRateLimitConfig();
  const entry = rateLimitStore.get(clientKey);
  if (!entry) {
    return { allowed: true, remainingAttempts: maxAttempts, retryAfterSeconds: 0 };
  }
  if (nowMs > entry.lockedUntil) {
    rateLimitStore.delete(clientKey);
    return { allowed: true, remainingAttempts: maxAttempts, retryAfterSeconds: 0 };
  }
  const remainingAttempts = Math.max(0, maxAttempts - entry.count);
  return {
    allowed: entry.count < maxAttempts,
    remainingAttempts,
    retryAfterSeconds: entry.count >= maxAttempts ? Math.max(1, Math.ceil((entry.lockedUntil - nowMs) / 1000)) : 0,
  };
}

export function recordFailedInstructorAuthAttempt(clientKey: string, nowMs = Date.now()) {
  const { windowMs } = getRateLimitConfig();
  const existing = rateLimitStore.get(clientKey);
  const count = existing && nowMs <= existing.lockedUntil ? existing.count + 1 : 1;
  rateLimitStore.set(clientKey, {
    count,
    lockedUntil: nowMs + windowMs,
  });
}

export function clearInstructorAuthRateLimit(clientKey: string) {
  rateLimitStore.delete(clientKey);
}

export function resetAllInstructorAuthRateLimits() {
  rateLimitStore.clear();
}

export function sanitizeInstructorRedirectTarget(rawTarget: string | null | undefined): string {
  if (!rawTarget || typeof rawTarget !== 'string') return '/instructor/submissions';
  const trimmed = rawTarget.trim();
  // Prevent open redirects and avoid bouncing back onto the login page
  if (!trimmed.startsWith('/instructor') || trimmed.startsWith('/instructor/login') || trimmed.startsWith('//')) {
    return '/instructor/submissions';
  }
  return trimmed;
}
