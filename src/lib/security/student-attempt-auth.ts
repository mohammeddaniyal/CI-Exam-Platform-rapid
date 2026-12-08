import crypto from 'crypto';
import type { ExamSubmission } from '@/types/exam';
import {
  buildHttpOnlyCookieOptions,
  constantTimeEqualBytes,
  extractCookieValue,
  hexToBytes,
} from './tokens';

export const STUDENT_ATTEMPT_COOKIE_NAME = 'ci_attempt_auth';
const ATTEMPT_COOKIE_VALUE_PREFIX = 'v1';

export function getAttemptCookieName(submissionId: string): string {
  const safeId = submissionId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${STUDENT_ATTEMPT_COOKIE_NAME}_${safeId}`;
}

const DEFAULT_ATTEMPT_COOKIE_MIN_SECONDS = 4 * 60 * 60; // 4 hours
const DEFAULT_ATTEMPT_COOKIE_MAX_SECONDS = 24 * 60 * 60; // 24 hours
const ATTEMPT_COOKIE_PREFIX = 'v1';

export interface ParsedAttemptCookie {
  submissionId: string;
  attemptSecret: string;
}

/**
 * Generates a 256-bit random attempt secret and its SHA-256 hex digest.
 * Only `attemptSecretHash` is stored on the server; `attemptSecret` lives solely in the HttpOnly cookie.
 */
export function generateAttemptSecret(): { attemptSecret: string; attemptSecretHash: string } {
  const attemptSecret = crypto.randomBytes(32).toString('base64url');
  const attemptSecretHash = hashAttemptSecret(attemptSecret);
  return { attemptSecret, attemptSecretHash };
}

export function hashAttemptSecret(attemptSecret: string): string {
  return crypto.createHash('sha256').update(attemptSecret, 'utf8').digest('hex');
}

export function createAttemptCookieValue(submissionId: string, attemptSecret: string): string {
  return `${ATTEMPT_COOKIE_PREFIX}.${submissionId}.${attemptSecret}`;
}

export function parseAttemptCookieValue(
  rawCookieValue: string | null | undefined
): ParsedAttemptCookie | null {
  if (!rawCookieValue || typeof rawCookieValue !== 'string') return null;

  const parts = rawCookieValue.split('.');
  if (parts.length !== 3) return null;

  const [version, submissionId, attemptSecret] = parts;
  if (version !== ATTEMPT_COOKIE_PREFIX || !submissionId || !attemptSecret) {
    return null;
  }
  if (attemptSecret.length < 32) {
    return null;
  }

  return { submissionId, attemptSecret };
}

/**
 * Constant-time verification binding the request's `ci_attempt_auth` HttpOnly cookie
 * to the target submission's stored `attemptSecretHash`.
 */
export function verifyAttemptSecretForSubmission(
  rawCookieValue: string | null | undefined,
  submission: Pick<ExamSubmission, 'id' | 'attemptSecretHash'> | null | undefined
): boolean {
  if (!submission || !submission.attemptSecretHash) return false;

  const parsed = parseAttemptCookieValue(rawCookieValue);
  if (!parsed) return false;
  if (parsed.submissionId !== submission.id) return false;

  const expectedHashBytes = hexToBytes(submission.attemptSecretHash);
  const candidateHashBytes = hexToBytes(hashAttemptSecret(parsed.attemptSecret));
  if (!expectedHashBytes || !candidateHashBytes) return false;

  return constantTimeEqualBytes(candidateHashBytes, expectedHashBytes);
}

export function extractAttemptCookieForSubmission(
  cookieHeader: string | null | undefined,
  submissionId: string
): string | null {
  const scopedCookie = extractCookieValue(cookieHeader, getAttemptCookieName(submissionId));
  if (scopedCookie) return scopedCookie;
  return extractCookieValue(cookieHeader, STUDENT_ATTEMPT_COOKIE_NAME);
}

export function extractAllAttemptCookies(
  cookieHeader: string | null | undefined
): Array<{ name: string; rawValue: string; parsed: ParsedAttemptCookie }> {
  if (!cookieHeader) return [];

  const results: Array<{ name: string; rawValue: string; parsed: ParsedAttemptCookie }> = [];
  const seenSubmissionIds = new Set<string>();
  const pairs = cookieHeader.split(';');

  // Prefer scoped per-submission cookies first, then legacy global fallback
  const scopedPairs: Array<{ name: string; rawValue: string }> = [];
  const legacyPairs: Array<{ name: string; rawValue: string }> = [];

  for (const rawPair of pairs) {
    const idx = rawPair.indexOf('=');
    if (idx === -1) continue;
    const name = rawPair.slice(0, idx).trim();
    if (name !== STUDENT_ATTEMPT_COOKIE_NAME && !name.startsWith(`${STUDENT_ATTEMPT_COOKIE_NAME}_`)) {
      continue;
    }
    const rawVal = rawPair.slice(idx + 1).trim();
    let decoded = rawVal;
    try {
      decoded = decodeURIComponent(rawVal);
    } catch {
      decoded = rawVal;
    }
    if (name === STUDENT_ATTEMPT_COOKIE_NAME) {
      legacyPairs.push({ name, rawValue: decoded });
    } else {
      scopedPairs.push({ name, rawValue: decoded });
    }
  }

  for (const entry of [...scopedPairs, ...legacyPairs]) {
    const parsed = parseAttemptCookieValue(entry.rawValue);
    if (!parsed || seenSubmissionIds.has(parsed.submissionId)) continue;
    seenSubmissionIds.add(parsed.submissionId);
    results.push({ name: entry.name, rawValue: entry.rawValue, parsed });
  }

  return results;
}

export function isStudentAttemptAuthorized(
  request: Request,
  submission: Pick<ExamSubmission, 'id' | 'attemptSecretHash'> | null | undefined
): boolean {
  if (!submission) return false;
  const cookieHeader = request.headers.get('cookie');
  const scopedCookie = extractCookieValue(cookieHeader, getAttemptCookieName(submission.id));
  if (scopedCookie && verifyAttemptSecretForSubmission(scopedCookie, submission)) {
    return true;
  }
  const legacyCookie = extractCookieValue(cookieHeader, STUDENT_ATTEMPT_COOKIE_NAME);
  return verifyAttemptSecretForSubmission(legacyCookie, submission);
}

export function computeAttemptCookieMaxAgeSeconds(durationMinutes = 60): number {
  const withBuffer = (Math.max(15, durationMinutes) + 180) * 60;
  return Math.min(DEFAULT_ATTEMPT_COOKIE_MAX_SECONDS, Math.max(DEFAULT_ATTEMPT_COOKIE_MIN_SECONDS, withBuffer));
}

export function getAttemptCookieOptions(maxAgeSeconds = DEFAULT_ATTEMPT_COOKIE_MIN_SECONDS) {
  return buildHttpOnlyCookieOptions(maxAgeSeconds, '/');
}

export function setAttemptAuthCookies(
  cookiesStore: { set: (name: string, value: string, options: ReturnType<typeof getAttemptCookieOptions>) => void },
  submissionId: string,
  attemptSecret: string,
  maxAgeSeconds = DEFAULT_ATTEMPT_COOKIE_MIN_SECONDS
): void {
  const value = createAttemptCookieValue(submissionId, attemptSecret);
  const options = getAttemptCookieOptions(maxAgeSeconds);
  // Legacy cookie first for single-cookie test/caller compatibility
  cookiesStore.set(STUDENT_ATTEMPT_COOKIE_NAME, value, options);
  // Per-submission HttpOnly cookie isolates simultaneous tabs/students in the same browser
  cookiesStore.set(getAttemptCookieName(submissionId), value, options);
}

/**
 * Removes server-only cryptographic hashes and raw secrets before serializing any submission DTO.
 */
export function omitServerSubmissionSecrets<T extends Partial<ExamSubmission> & { attemptSecret?: string }>(
  submission: T
): Omit<T, 'accessCodeHash' | 'accessCodeSalt' | 'attemptSecretHash' | 'attemptSecret'> {
  const {
    accessCodeHash: _h,
    accessCodeSalt: _s,
    attemptSecretHash: _a,
    attemptSecret: _rawSecret,
    ...safe
  } = submission;
  return safe;
}
