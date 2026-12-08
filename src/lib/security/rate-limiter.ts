import { createAdminClient, getActivePersistenceDriver } from '@/utils/supabase/admin';

/**
 * Window-based rate limiter for authentication & verification endpoints.
 *
 * Uses atomic PostgreSQL RPCs (`public.rate_limit_buckets`) whenever
 * `PERSISTENCE_DRIVER=supabase` / production mode is active so limits coordinate
 * cleanly across multi-instance serverless deployments (e.g. Vercel).
 * Never falls back silently to in-memory storage when PostgreSQL is configured.
 */

export interface RateLimitEntry {
  count: number;
  lockedUntil: number;
}

export interface RateLimitStatus {
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
}

export interface RateLimitPolicy {
  maxAttempts: number;
  windowMs: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __codeImpactInstructorAuthRateLimit: Map<string, RateLimitEntry> | undefined;
  // eslint-disable-next-line no-var
  var __codeImpactResultVerifyRateLimit: Map<string, RateLimitEntry> | undefined;
  // eslint-disable-next-line no-var
  var __codeImpactSessionJoinRateLimit: Map<string, RateLimitEntry> | undefined;
}

const instructorStore: Map<string, RateLimitEntry> =
  globalThis.__codeImpactInstructorAuthRateLimit || new Map<string, RateLimitEntry>();
if (!globalThis.__codeImpactInstructorAuthRateLimit) {
  globalThis.__codeImpactInstructorAuthRateLimit = instructorStore;
}

const resultVerifyStore: Map<string, RateLimitEntry> =
  globalThis.__codeImpactResultVerifyRateLimit || new Map<string, RateLimitEntry>();
if (!globalThis.__codeImpactResultVerifyRateLimit) {
  globalThis.__codeImpactResultVerifyRateLimit = resultVerifyStore;
}

const sessionJoinStore: Map<string, RateLimitEntry> =
  globalThis.__codeImpactSessionJoinRateLimit || new Map<string, RateLimitEntry>();
if (!globalThis.__codeImpactSessionJoinRateLimit) {
  globalThis.__codeImpactSessionJoinRateLimit = sessionJoinStore;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const num = Number(raw);
  if (Number.isFinite(num) && num > 0) {
    return Math.floor(num);
  }
  return fallback;
}

/**
 * Extracts client IP across Vercel / reverse-proxy headers (`x-vercel-forwarded-for`
 * takes precedence when present, falling back to `x-forwarded-for` and `x-real-ip`).
 */
export function getClientRateLimitKey(request: Request): string {
  const vercelForwarded = request.headers.get('x-vercel-forwarded-for');
  if (vercelForwarded) {
    const firstIp = vercelForwarded.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const firstIp = forwardedFor.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'local-client';
}

export function checkRateLimitBucket(
  store: Map<string, RateLimitEntry>,
  bucketKey: string,
  policy: RateLimitPolicy,
  nowMs = Date.now()
): RateLimitStatus {
  const entry = store.get(bucketKey);
  if (!entry) {
    return {
      allowed: true,
      remainingAttempts: policy.maxAttempts,
      retryAfterSeconds: 0,
    };
  }

  if (nowMs > entry.lockedUntil) {
    store.delete(bucketKey);
    return {
      allowed: true,
      remainingAttempts: policy.maxAttempts,
      retryAfterSeconds: 0,
    };
  }

  const remainingAttempts = Math.max(0, policy.maxAttempts - entry.count);
  const blocked = entry.count >= policy.maxAttempts;
  return {
    allowed: !blocked,
    remainingAttempts,
    retryAfterSeconds: blocked ? Math.max(1, Math.ceil((entry.lockedUntil - nowMs) / 1000)) : 0,
  };
}

export function recordRateLimitFailure(
  store: Map<string, RateLimitEntry>,
  bucketKey: string,
  policy: RateLimitPolicy,
  nowMs = Date.now()
): RateLimitEntry {
  const existing = store.get(bucketKey);
  const count = existing && nowMs <= existing.lockedUntil ? existing.count + 1 : 1;
  // Anchor window expiration to initial failure in window so repeated checks cannot extend indefinitely
  const lockedUntil =
    existing && nowMs <= existing.lockedUntil ? existing.lockedUntil : nowMs + policy.windowMs;
  const next = { count, lockedUntil };
  store.set(bucketKey, next);
  return next;
}

async function checkPostgresBucket(
  bucketKey: string,
  policy: RateLimitPolicy,
  nowMs: number
): Promise<RateLimitStatus> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('fn_check_rate_limit', {
    p_bucket_key: bucketKey,
    p_max_attempts: policy.maxAttempts,
    p_now: new Date(nowMs).toISOString(),
  });

  if (error || !data || typeof data !== 'object') {
    throw new Error(`Distributed rate-limit check failed: ${error?.message || 'Unknown DB error'}`);
  }

  const parsed = data as Partial<RateLimitStatus>;
  return {
    allowed: Boolean(parsed.allowed),
    remainingAttempts:
      typeof parsed.remainingAttempts === 'number' ? parsed.remainingAttempts : 0,
    retryAfterSeconds:
      typeof parsed.retryAfterSeconds === 'number' ? parsed.retryAfterSeconds : 0,
  };
}

async function recordPostgresFailure(
  bucketKey: string,
  policy: RateLimitPolicy,
  nowMs: number
): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.rpc('fn_record_rate_limit_failure', {
    p_bucket_key: bucketKey,
    p_window_ms: policy.windowMs,
    p_now: new Date(nowMs).toISOString(),
  });

  if (error) {
    throw new Error(`Distributed rate-limit write failed: ${error.message}`);
  }
}

async function clearPostgresBucket(bucketKey: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.rpc('fn_clear_rate_limit', {
    p_bucket_key: bucketKey,
  });

  if (error) {
    throw new Error(`Distributed rate-limit clear failed: ${error.message}`);
  }
}

function shouldUsePostgresRateLimit(): boolean {
  return getActivePersistenceDriver() === 'supabase';
}

// ---------------------------------------------------------------------------
// Instructor Login Rate Limiter
// ---------------------------------------------------------------------------

export function getInstructorRateLimitPolicy(): RateLimitPolicy {
  return {
    maxAttempts: parsePositiveInt(process.env.INSTRUCTOR_AUTH_MAX_ATTEMPTS, 5),
    windowMs: parsePositiveInt(process.env.INSTRUCTOR_AUTH_WINDOW_MINUTES, 15) * 60 * 1000,
  };
}

function makeInstructorBucketKey(clientKey: string): string {
  return `instructor:${clientKey}`;
}

export async function checkInstructorAuthRateLimit(
  clientKey: string,
  nowMs = Date.now()
): Promise<RateLimitStatus> {
  const policy = getInstructorRateLimitPolicy();
  if (shouldUsePostgresRateLimit()) {
    return checkPostgresBucket(makeInstructorBucketKey(clientKey), policy, nowMs);
  }
  return checkRateLimitBucket(instructorStore, clientKey, policy, nowMs);
}

export async function recordFailedInstructorAuthAttempt(
  clientKey: string,
  nowMs = Date.now()
): Promise<void> {
  const policy = getInstructorRateLimitPolicy();
  if (shouldUsePostgresRateLimit()) {
    await recordPostgresFailure(makeInstructorBucketKey(clientKey), policy, nowMs);
    return;
  }
  recordRateLimitFailure(instructorStore, clientKey, policy, nowMs);
}

export async function clearInstructorAuthRateLimit(clientKey: string): Promise<void> {
  if (shouldUsePostgresRateLimit()) {
    await clearPostgresBucket(makeInstructorBucketKey(clientKey));
    return;
  }
  instructorStore.delete(clientKey);
}

export async function resetAllInstructorAuthRateLimits(): Promise<void> {
  instructorStore.clear();
  if (shouldUsePostgresRateLimit() && process.env.NODE_ENV !== 'production') {
    const admin = createAdminClient();
    const { error } = await admin
      .from('rate_limit_buckets')
      .delete()
      .like('bucket_key', 'instructor:%');
    if (error) {
      throw new Error(`Failed clearing instructor rate limits: ${error.message}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Candidate Result Verification Rate Limiter (IP+Reference AND IP-wide)
// Prevents both targeted brute-force and cross-reference enumeration without
// letting one attacker IP lock out another student's reference globally.
// ---------------------------------------------------------------------------

export function getResultVerifyPolicies(): {
  perIpRefPolicy: RateLimitPolicy;
  perIpPolicy: RateLimitPolicy;
} {
  const windowMs = parsePositiveInt(process.env.RESULT_VERIFY_WINDOW_MINUTES, 15) * 60 * 1000;
  return {
    perIpRefPolicy: {
      maxAttempts: parsePositiveInt(process.env.RESULT_VERIFY_MAX_ATTEMPTS, 5),
      windowMs,
    },
    perIpPolicy: {
      maxAttempts: parsePositiveInt(process.env.RESULT_VERIFY_IP_MAX_ATTEMPTS, 20),
      windowMs,
    },
  };
}

function makeIpRefBucketKey(clientIp: string, normRef: string): string {
  return `verify:ip-ref:${clientIp}:${normRef}`;
}

function makeIpBucketKey(clientIp: string): string {
  return `verify:ip:${clientIp}`;
}

export async function checkResultVerifyRateLimit(
  clientIp: string,
  normRef: string,
  nowMs = Date.now()
): Promise<RateLimitStatus> {
  const { perIpRefPolicy, perIpPolicy } = getResultVerifyPolicies();
  const ipRefKey = makeIpRefBucketKey(clientIp, normRef);
  const ipKey = makeIpBucketKey(clientIp);

  if (shouldUsePostgresRateLimit()) {
    const [ipRefStatus, ipStatus] = await Promise.all([
      checkPostgresBucket(ipRefKey, perIpRefPolicy, nowMs),
      checkPostgresBucket(ipKey, perIpPolicy, nowMs),
    ]);
    if (!ipRefStatus.allowed) return ipRefStatus;
    if (!ipStatus.allowed) return ipStatus;
    return {
      allowed: true,
      remainingAttempts: Math.min(ipRefStatus.remainingAttempts, ipStatus.remainingAttempts),
      retryAfterSeconds: 0,
    };
  }

  const ipRefStatus = checkRateLimitBucket(resultVerifyStore, ipRefKey, perIpRefPolicy, nowMs);
  if (!ipRefStatus.allowed) return ipRefStatus;

  const ipStatus = checkRateLimitBucket(resultVerifyStore, ipKey, perIpPolicy, nowMs);
  if (!ipStatus.allowed) return ipStatus;

  return {
    allowed: true,
    remainingAttempts: Math.min(ipRefStatus.remainingAttempts, ipStatus.remainingAttempts),
    retryAfterSeconds: 0,
  };
}

export async function recordFailedResultVerifyAttempt(
  clientIp: string,
  normRef: string,
  nowMs = Date.now()
): Promise<void> {
  const { perIpRefPolicy, perIpPolicy } = getResultVerifyPolicies();
  const ipRefKey = makeIpRefBucketKey(clientIp, normRef);
  const ipKey = makeIpBucketKey(clientIp);

  if (shouldUsePostgresRateLimit()) {
    await Promise.all([
      recordPostgresFailure(ipRefKey, perIpRefPolicy, nowMs),
      recordPostgresFailure(ipKey, perIpPolicy, nowMs),
    ]);
    return;
  }

  recordRateLimitFailure(resultVerifyStore, ipRefKey, perIpRefPolicy, nowMs);
  recordRateLimitFailure(resultVerifyStore, ipKey, perIpPolicy, nowMs);
}

export async function clearResultVerifyRateLimit(clientIp: string, normRef: string): Promise<void> {
  const ipRefKey = makeIpRefBucketKey(clientIp, normRef);
  if (shouldUsePostgresRateLimit()) {
    await clearPostgresBucket(ipRefKey);
    return;
  }
  resultVerifyStore.delete(ipRefKey);
}

export async function resetAllResultVerifyRateLimits(): Promise<void> {
  resultVerifyStore.clear();
  if (shouldUsePostgresRateLimit() && process.env.NODE_ENV !== 'production') {
    const admin = createAdminClient();
    const { error } = await admin
      .from('rate_limit_buckets')
      .delete()
      .like('bucket_key', 'verify:%');
    if (error) {
      throw new Error(`Failed clearing verify rate limits: ${error.message}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Student Session Invitation & Access-Code Rate Limiter
// ---------------------------------------------------------------------------

export function getSessionJoinPolicies(): {
  perIpTokenPolicy: RateLimitPolicy;
  perIpPolicy: RateLimitPolicy;
} {
  const windowMs = parsePositiveInt(process.env.SESSION_JOIN_WINDOW_MINUTES, 15) * 60 * 1000;
  return {
    perIpTokenPolicy: {
      maxAttempts: parsePositiveInt(process.env.SESSION_JOIN_MAX_ATTEMPTS, 5),
      windowMs,
    },
    perIpPolicy: {
      maxAttempts: parsePositiveInt(process.env.SESSION_JOIN_IP_MAX_ATTEMPTS, 20),
      windowMs,
    },
  };
}

function makeJoinIpTokenBucketKey(clientIp: string, tokenKey: string): string {
  return `join:ip-tok:${clientIp}:${tokenKey}`;
}

function makeJoinIpBucketKey(clientIp: string): string {
  return `join:ip:${clientIp}`;
}

export async function checkSessionJoinRateLimit(
  clientIp: string,
  tokenKey: string,
  nowMs = Date.now(),
  forceMemory = false
): Promise<RateLimitStatus> {
  const { perIpTokenPolicy, perIpPolicy } = getSessionJoinPolicies();
  const ipTokKey = makeJoinIpTokenBucketKey(clientIp, tokenKey);
  const ipKey = makeJoinIpBucketKey(clientIp);

  if (!forceMemory && shouldUsePostgresRateLimit()) {
    const [ipTokStatus, ipStatus] = await Promise.all([
      checkPostgresBucket(ipTokKey, perIpTokenPolicy, nowMs),
      checkPostgresBucket(ipKey, perIpPolicy, nowMs),
    ]);
    if (!ipTokStatus.allowed) return ipTokStatus;
    if (!ipStatus.allowed) return ipStatus;
    return {
      allowed: true,
      remainingAttempts: Math.min(ipTokStatus.remainingAttempts, ipStatus.remainingAttempts),
      retryAfterSeconds: 0,
    };
  }

  const ipTokStatus = checkRateLimitBucket(sessionJoinStore, ipTokKey, perIpTokenPolicy, nowMs);
  if (!ipTokStatus.allowed) return ipTokStatus;

  const ipStatus = checkRateLimitBucket(sessionJoinStore, ipKey, perIpPolicy, nowMs);
  if (!ipStatus.allowed) return ipStatus;

  return {
    allowed: true,
    remainingAttempts: Math.min(ipTokStatus.remainingAttempts, ipStatus.remainingAttempts),
    retryAfterSeconds: 0,
  };
}

export async function recordFailedSessionJoinAttempt(
  clientIp: string,
  tokenKey: string,
  nowMs = Date.now(),
  forceMemory = false
): Promise<void> {
  const { perIpTokenPolicy, perIpPolicy } = getSessionJoinPolicies();
  const ipTokKey = makeJoinIpTokenBucketKey(clientIp, tokenKey);
  const ipKey = makeJoinIpBucketKey(clientIp);

  if (!forceMemory && shouldUsePostgresRateLimit()) {
    await Promise.all([
      recordPostgresFailure(ipTokKey, perIpTokenPolicy, nowMs),
      recordPostgresFailure(ipKey, perIpPolicy, nowMs),
    ]);
    return;
  }

  recordRateLimitFailure(sessionJoinStore, ipTokKey, perIpTokenPolicy, nowMs);
  recordRateLimitFailure(sessionJoinStore, ipKey, perIpPolicy, nowMs);
}

export async function clearSessionJoinRateLimit(
  clientIp: string,
  tokenKey: string,
  forceMemory = false
): Promise<void> {
  const ipTokKey = makeJoinIpTokenBucketKey(clientIp, tokenKey);
  if (!forceMemory && shouldUsePostgresRateLimit()) {
    await clearPostgresBucket(ipTokKey);
    return;
  }
  sessionJoinStore.delete(ipTokKey);
}

export async function resetAllSessionJoinRateLimits(): Promise<void> {
  sessionJoinStore.clear();
  if (shouldUsePostgresRateLimit() && process.env.NODE_ENV !== 'production') {
    const admin = createAdminClient();
    const { error } = await admin
      .from('rate_limit_buckets')
      .delete()
      .like('bucket_key', 'join:%');
    if (error) {
      throw new Error(`Failed clearing session join rate limits: ${error.message}`);
    }
  }
}
