import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicConfig, inspectSupabaseConfig } from './config';
import { isPlaceholderSecret } from '@/lib/security/config-validation';

export type PersistenceDriver = 'supabase' | 'file' | 'memory';

export interface SupabaseAdminDiagnostics {
  hasUrl: boolean;
  hasPublishableKey: boolean;
  hasServiceRoleKey: boolean;
  activeDriver: PersistenceDriver;
  isProductionMode: boolean;
  isAdminReady: boolean;
}

let cachedAdminClient: SupabaseClient | null = null;
let cachedAdminKeyFingerprint = '';
let overrideAdminClientForTests: SupabaseClient | null = null;

function assertServerContext(): void {
  if (typeof window !== 'undefined') {
    throw new Error(
      'SECURITY ERROR: Server-only Supabase admin client cannot be used in browser code.'
    );
  }
}

export function isProductionEnvironment(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
}

/**
 * Isolated local demo mode is permitted ONLY in local development/test runtimes
 * and is unconditionally disabled whenever NODE_ENV=production or VERCEL=1.
 */
export function isDevelopmentDemoModeAllowed(): boolean {
  if (typeof window !== 'undefined') return false;
  return !isProductionEnvironment();
}

export function getSupabaseServiceRoleKey(): string | null {
  assertServerContext();
  const raw = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!raw || raw.length === 0 || isPlaceholderSecret(raw)) {
    return null;
  }
  return raw;
}

/**
 * Resolves the authoritative persistence driver.
 *
 * Production (NODE_ENV=production or VERCEL=1) ALWAYS mandates `supabase`.
 * Automated Vitest runs default to `memory` unless `SUPABASE_INTEGRATION_TEST=1`
 * or `PERSISTENCE_DRIVER=supabase` is set explicitly.
 * Local development uses `supabase` automatically when `SUPABASE_SERVICE_ROLE_KEY`
 * is present (unless `PERSISTENCE_DRIVER=file` is selected explicitly), or falls back
 * explicitly at startup selection to `file` when no service-role key is set locally.
 */
export function getActivePersistenceDriver(): PersistenceDriver {
  assertServerContext();

  const requested = process.env.PERSISTENCE_DRIVER?.trim().toLowerCase();

  if (isProductionEnvironment()) {
    if (requested && requested !== 'supabase') {
      throw new Error(
        `Invalid PERSISTENCE_DRIVER="${requested}" in production. Only "supabase" is permitted in production.`
      );
    }
    return 'supabase';
  }

  if (process.env.VITEST && process.env.SUPABASE_INTEGRATION_TEST !== '1') {
    if (requested === 'supabase') {
      return 'supabase';
    }
    return 'memory';
  }

  if (requested === 'supabase' || requested === 'file' || requested === 'memory') {
    return requested;
  }

  if (process.env.SUPABASE_INTEGRATION_TEST === '1') {
    return 'supabase';
  }

  const publicCfg = inspectSupabaseConfig();
  const hasServiceKey = Boolean(getSupabaseServiceRoleKey());
  if (publicCfg.isConfigured && hasServiceKey) {
    return 'supabase';
  }

  return 'file';
}

export function inspectSupabaseAdminConfig(): SupabaseAdminDiagnostics {
  const publicCfg = inspectSupabaseConfig();
  const hasServiceRoleKey = Boolean(getSupabaseServiceRoleKey());
  const isProd = isProductionEnvironment();
  let activeDriver: PersistenceDriver = 'file';
  try {
    activeDriver = getActivePersistenceDriver();
  } catch {
    activeDriver = 'supabase';
  }

  return {
    hasUrl: publicCfg.hasUrl && publicCfg.hasValidUrl,
    hasPublishableKey: publicCfg.hasPublishableKey,
    hasServiceRoleKey,
    activeDriver,
    isProductionMode: isProd,
    isAdminReady: publicCfg.hasUrl && publicCfg.hasValidUrl && hasServiceRoleKey,
  };
}

/**
 * Creates or returns a cached server-only Supabase client authenticated with
 * `SUPABASE_SERVICE_ROLE_KEY`. Never imports browser state or exposes secrets.
 */
export function createAdminClient(): SupabaseClient {
  assertServerContext();

  if (overrideAdminClientForTests && process.env.NODE_ENV !== 'production') {
    return overrideAdminClientForTests;
  }

  const publicCfg = inspectSupabaseConfig();
  if (!publicCfg.hasUrl || !publicCfg.hasValidUrl) {
    throw new Error(
      'Missing or invalid NEXT_PUBLIC_SUPABASE_URL environment variable for database access.'
    );
  }

  const { url } = getSupabasePublicConfig();
  const serviceRoleKey = getSupabaseServiceRoleKey();
  if (!serviceRoleKey) {
    throw new Error(
      'Missing server-only SUPABASE_SERVICE_ROLE_KEY environment variable. PostgreSQL persistence cannot initialize without service-role credentials.'
    );
  }

  const fingerprint = `${url}::${serviceRoleKey.length}`;
  if (cachedAdminClient && cachedAdminKeyFingerprint === fingerprint) {
    return cachedAdminClient;
  }

  cachedAdminClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  cachedAdminKeyFingerprint = fingerprint;

  return cachedAdminClient;
}

export function setAdminClientForTests(client: SupabaseClient | null): void {
  if (process.env.NODE_ENV === 'production' && client !== null) {
    throw new Error('Cannot override admin client in production.');
  }
  overrideAdminClientForTests = client;
}

export function resetAdminClientForTests(): void {
  cachedAdminClient = null;
  cachedAdminKeyFingerprint = '';
  overrideAdminClientForTests = null;
}
