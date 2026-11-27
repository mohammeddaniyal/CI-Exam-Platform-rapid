export interface SupabasePublicConfig {
  url: string;
  publishableKey: string;
}

export interface SupabaseConfigDiagnostics {
  hasUrl: boolean;
  hasValidUrl: boolean;
  hasPublishableKey: boolean;
  isConfigured: boolean;
}

/**
 * Validates that a Supabase URL is a valid HTTP(S) origin URL.
 */
export function isValidSupabaseUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Reads public Supabase configuration using static property access so Next.js
 * can inline NEXT_PUBLIC_* variables in client bundles without exposing them in logs.
 */
function readRawSupabasePublicEnv(): { rawUrl: string; rawKey: string } {
  const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const rawKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
  return { rawUrl, rawKey };
}

/**
 * Returns non-secret boolean diagnostics describing whether Supabase public
 * configuration is present and syntactically valid.
 */
export function inspectSupabaseConfig(): SupabaseConfigDiagnostics {
  const { rawUrl, rawKey } = readRawSupabasePublicEnv();
  const hasUrl = rawUrl.length > 0;
  const hasValidUrl = hasUrl && isValidSupabaseUrl(rawUrl);
  const hasPublishableKey = rawKey.length > 0;

  return {
    hasUrl,
    hasValidUrl,
    hasPublishableKey,
    isConfigured: hasValidUrl && hasPublishableKey,
  };
}

/**
 * Returns validated Supabase URL and Publishable Key, throwing a non-secret error
 * if either variable is missing or malformed.
 */
export function getSupabasePublicConfig(): SupabasePublicConfig {
  const { rawUrl, rawKey } = readRawSupabasePublicEnv();

  if (!rawUrl || !isValidSupabaseUrl(rawUrl)) {
    throw new Error(
      'Missing or invalid NEXT_PUBLIC_SUPABASE_URL environment variable.'
    );
  }

  if (!rawKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY environment variable.'
    );
  }

  return {
    url: rawUrl,
    publishableKey: rawKey,
  };
}
