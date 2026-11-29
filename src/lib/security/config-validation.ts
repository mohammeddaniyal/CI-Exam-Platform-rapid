/**
 * Shared production configuration validation utilities.
 *
 * Uses lazy runtime checks (never throwing at module import time) so Next.js builds
 * cleanly without live deployment secrets while still failing closed at request time
 * in production when critical secrets are absent or placeholders.
 */

const PLACEHOLDER_SECRET_PATTERN =
  /^(replace_with|your-|your_|changeme|change-me|example|default|placeholder)/i;

const DEV_ONLY_AUTH_FALLBACK =
  'ci-dev-only-auth-secret-do-not-use-in-production-32bytes';

export const MIN_AUTH_SECRET_LENGTH = 32;
export const MIN_INSTRUCTOR_KEY_LENGTH = 12;
export const MIN_SERVICE_ROLE_KEY_LENGTH = 20;

export function isPlaceholderSecret(value: string): boolean {
  const trimmed = value.trim();
  return (
    PLACEHOLDER_SECRET_PATTERN.test(trimmed) ||
    trimmed.includes('your-project-ref') ||
    trimmed.includes('your_publishable_key') ||
    trimmed.includes('your_service_role')
  );
}

export function isStrongSecret(value: string | undefined | null, minLength: number): boolean {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < minLength) return false;
  if (isPlaceholderSecret(trimmed)) return false;
  return true;
}

/**
 * Resolves the server-only HMAC signing secret (`AUTH_SECRET`).
 * Returns null in production when missing, placeholder, or shorter than 32 characters.
 */
export function getAuthSigningSecret(): string | null {
  const raw = process.env.AUTH_SECRET?.trim();
  if (raw && raw.length > 0) {
    if (process.env.NODE_ENV === 'production' && !isStrongSecret(raw, MIN_AUTH_SECRET_LENGTH)) {
      return null;
    }
    return raw;
  }

  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  return DEV_ONLY_AUTH_FALLBACK;
}

/**
 * Resolves instructor HMAC signing secret (`INSTRUCTOR_SESSION_SECRET` or `AUTH_SECRET`).
 * Rejects missing/weak secrets in production rather than deriving from access keys.
 */
export function getInstructorSessionSigningSecret(configuredAccessKey: string): string | null {
  const dedicated = process.env.INSTRUCTOR_SESSION_SECRET?.trim();
  if (dedicated && dedicated.length > 0) {
    if (
      process.env.NODE_ENV === 'production' &&
      !isStrongSecret(dedicated, MIN_AUTH_SECRET_LENGTH)
    ) {
      return null;
    }
    return dedicated;
  }

  const authSecret = getAuthSigningSecret();
  if (authSecret && process.env.AUTH_SECRET?.trim()) {
    return authSecret;
  }

  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  return `ci-instructor-session:${configuredAccessKey}`;
}

export interface ProductionSecurityDiagnostics {
  hasStrongInstructorKey: boolean;
  hasStrongAuthSecret: boolean;
  hasSupabasePublicConfig: boolean;
  hasSupabaseServiceRoleKey: boolean;
  isProductionAuthReady: boolean;
  isProductionDatabaseReady: boolean;
  isProductionReady: boolean;
  missingOrWeakVars: string[];
}

/**
 * Non-secret diagnostics summarizing whether critical security secrets and database credentials
 * meet baseline production standards.
 */
export function inspectProductionSecurityConfig(): ProductionSecurityDiagnostics {
  const instructorKey = process.env.INSTRUCTOR_ACCESS_KEY?.trim();
  const authSecret = process.env.AUTH_SECRET?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabasePublishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  const hasStrongInstructorKey = isStrongSecret(instructorKey, MIN_INSTRUCTOR_KEY_LENGTH);
  const hasStrongAuthSecret = isStrongSecret(authSecret, MIN_AUTH_SECRET_LENGTH);

  let hasValidSupabaseUrl = false;
  if (supabaseUrl && !isPlaceholderSecret(supabaseUrl)) {
    try {
      const parsed = new URL(supabaseUrl);
      hasValidSupabaseUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      hasValidSupabaseUrl = false;
    }
  }

  const hasValidPublishableKey = Boolean(
    supabasePublishable && supabasePublishable.length > 0 && !isPlaceholderSecret(supabasePublishable)
  );
  const hasSupabasePublicConfig = hasValidSupabaseUrl && hasValidPublishableKey;
  const hasSupabaseServiceRoleKey = isStrongSecret(serviceRoleKey, MIN_SERVICE_ROLE_KEY_LENGTH);

  const isProductionAuthReady = hasStrongInstructorKey && hasStrongAuthSecret;
  const isProductionDatabaseReady = hasSupabasePublicConfig && hasSupabaseServiceRoleKey;
  const isProductionReady = isProductionAuthReady && isProductionDatabaseReady;

  const missingOrWeakVars: string[] = [];
  if (!hasStrongInstructorKey) missingOrWeakVars.push('INSTRUCTOR_ACCESS_KEY');
  if (!hasStrongAuthSecret) missingOrWeakVars.push('AUTH_SECRET');
  if (!hasValidSupabaseUrl) missingOrWeakVars.push('NEXT_PUBLIC_SUPABASE_URL');
  if (!hasValidPublishableKey) missingOrWeakVars.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  if (!hasSupabaseServiceRoleKey) missingOrWeakVars.push('SUPABASE_SERVICE_ROLE_KEY');

  return {
    hasStrongInstructorKey,
    hasStrongAuthSecret,
    hasSupabasePublicConfig,
    hasSupabaseServiceRoleKey,
    isProductionAuthReady,
    isProductionDatabaseReady,
    isProductionReady,
    missingOrWeakVars,
  };
}

export function validateProductionEnvironment(): { ready: boolean; errors: string[] } {
  const diagnostics = inspectProductionSecurityConfig();
  const errors: string[] = [];

  if (!diagnostics.hasStrongInstructorKey) {
    errors.push('INSTRUCTOR_ACCESS_KEY must be configured with >= 12 non-placeholder characters.');
  }
  if (!diagnostics.hasStrongAuthSecret) {
    errors.push('AUTH_SECRET must be configured with >= 32 non-placeholder characters.');
  }
  if (!diagnostics.hasSupabasePublicConfig) {
    errors.push('NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be valid.');
  }
  if (!diagnostics.hasSupabaseServiceRoleKey) {
    errors.push('SUPABASE_SERVICE_ROLE_KEY must be configured on the server for PostgreSQL persistence.');
  }

  const requestedDriver = process.env.PERSISTENCE_DRIVER?.trim().toLowerCase();
  if (
    (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') &&
    requestedDriver &&
    requestedDriver !== 'supabase'
  ) {
    errors.push(`PERSISTENCE_DRIVER="${requestedDriver}" is forbidden in production (must be "supabase").`);
  }

  return {
    ready: errors.length === 0,
    errors,
  };
}

/**
 * Normalizes error details for client responses without exposing internal stack traces or DB details.
 */
export function toSafeClientErrorMessage(
  error: unknown,
  fallbackMessage: string,
  allowedPatterns?: RegExp[]
): string {
  const message = error instanceof Error ? error.message.trim() : '';
  if (!message) return fallbackMessage;

  if (allowedPatterns && allowedPatterns.some((pattern) => pattern.test(message))) {
    return message;
  }

  if (process.env.NODE_ENV !== 'production') {
    return message;
  }

  return fallbackMessage;
}
