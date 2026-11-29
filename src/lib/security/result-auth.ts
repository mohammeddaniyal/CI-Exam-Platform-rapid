import type { ExamSubmission } from '@/types/exam';
import { getAuthSigningSecret } from './config-validation';
import {
  buildHttpOnlyCookieOptions,
  extractCookieValue,
  signHmacJsonPayload,
  verifyHmacJsonPayload,
} from './tokens';

export const RESULT_AUTH_COOKIE_NAME = 'ci_result_auth';
export const DEFAULT_RESULT_AUTH_TTL_SECONDS = 2 * 60 * 60; // 2 hours

export interface ResultAuthPayload {
  v: 1;
  typ: 'result_access';
  sub: string; // submissionId
  rv: number;  // resultVersion for immediate reopen/republish invalidation
  iat: number;
  exp: number;
}

/**
 * Generates an HMAC-SHA256 signed result-access token using `AUTH_SECRET`.
 * Bound to submissionId, resultVersion, and expiration timestamp.
 */
export async function createResultAuthToken(
  submissionId: string,
  resultVersion = 1,
  nowMs = Date.now()
): Promise<string> {
  const secret = getAuthSigningSecret();
  if (!secret) {
    throw new Error('Result authentication signing secret is not configured.');
  }

  const iat = Math.floor(nowMs / 1000);
  const exp = iat + DEFAULT_RESULT_AUTH_TTL_SECONDS;
  const payload: ResultAuthPayload = {
    v: 1,
    typ: 'result_access',
    sub: submissionId,
    rv: Math.max(1, resultVersion),
    iat,
    exp,
  };

  return signHmacJsonPayload(secret, payload);
}

/**
 * Timing-safe verification of signed `ci_result_auth` tokens.
 * Rejects tampered signatures, wrong submissions, expired tokens, and stale result versions.
 */
export async function verifyResultAuthToken(
  token: string | undefined | null,
  expectedSubmissionId: string,
  currentResultVersion = 1,
  nowMs = Date.now()
): Promise<boolean> {
  if (!expectedSubmissionId) return false;
  const secret = getAuthSigningSecret();
  if (!secret) return false;

  const parsed = await verifyHmacJsonPayload<Partial<ResultAuthPayload>>(secret, token);
  if (!parsed) return false;
  if (parsed.v !== 1 || parsed.typ !== 'result_access') return false;
  if (parsed.sub !== expectedSubmissionId) return false;
  if (typeof parsed.rv !== 'number' || parsed.rv !== Math.max(1, currentResultVersion)) {
    return false;
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (typeof parsed.iat !== 'number' || typeof parsed.exp !== 'number') return false;
  if (parsed.exp <= nowSec) return false;

  return true;
}

export async function isSubmissionResultAuthorized(
  request: Request,
  submission: Pick<
    ExamSubmission,
    'id' | 'evaluationStatus' | 'sessionStatus' | 'resultVersion'
  > | null | undefined,
  nowMs = Date.now()
): Promise<boolean> {
  if (!submission) return false;
  if (submission.sessionStatus === 'disqualified') return false;
  if (submission.evaluationStatus !== 'published') return false;

  const token = extractCookieValue(request.headers.get('cookie'), RESULT_AUTH_COOKIE_NAME);
  return verifyResultAuthToken(token, submission.id, submission.resultVersion || 1, nowMs);
}

export function getResultCookieOptions(maxAgeSeconds = DEFAULT_RESULT_AUTH_TTL_SECONDS) {
  return buildHttpOnlyCookieOptions(maxAgeSeconds, '/');
}
