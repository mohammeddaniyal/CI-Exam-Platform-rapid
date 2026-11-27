import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicConfig, inspectSupabaseConfig } from './config';
import { createClient as createServerSupabaseClient } from './server';

export type SupabaseHealthStatus =
  | 'healthy'
  | 'service_reachable_no_tables'
  | 'unconfigured'
  | 'unreachable'
  | 'error';

export interface SupabaseConnectionCheckResult {
  status: SupabaseHealthStatus;
  checks: {
    configurationDetected: boolean;
    clientInitialized: boolean;
    serviceReachable: boolean;
    databaseQueryExecuted: boolean;
  };
  details: {
    configuration: string;
    client: string;
    service: string;
    databaseQuery: string;
  };
  checkedAt: string;
}

export interface VerifySupabaseConnectionOptions {
  createClient?: () => Promise<SupabaseClient> | SupabaseClient;
  fetch?: typeof globalThis.fetch;
}

function isMissingRelationError(code: string | undefined, status: number): boolean {
  return code === 'PGRST205' || code === '42P01' || status === 404;
}

/**
 * Safely verifies live Supabase connectivity across four distinct stages without
 * creating tables, running migrations, or exposing project credentials.
 */
export async function verifySupabaseConnection(
  options?: VerifySupabaseConnectionOptions
): Promise<SupabaseConnectionCheckResult> {
  const checkedAt = new Date().toISOString();
  const configDiagnostics = inspectSupabaseConfig();

  if (!configDiagnostics.isConfigured) {
    const missingParts: string[] = [];
    if (!configDiagnostics.hasUrl) {
      missingParts.push('NEXT_PUBLIC_SUPABASE_URL is missing');
    } else if (!configDiagnostics.hasValidUrl) {
      missingParts.push('NEXT_PUBLIC_SUPABASE_URL is invalid');
    }
    if (!configDiagnostics.hasPublishableKey) {
      missingParts.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing');
    }

    return {
      status: 'unconfigured',
      checks: {
        configurationDetected: false,
        clientInitialized: false,
        serviceReachable: false,
        databaseQueryExecuted: false,
      },
      details: {
        configuration: missingParts.join('; ') || 'Supabase configuration is incomplete.',
        client: 'Skipped because Supabase configuration is incomplete.',
        service: 'Skipped because Supabase client was not initialized.',
        databaseQuery: 'Skipped because Supabase service was not reached.',
      },
      checkedAt,
    };
  }

  let supabase: SupabaseClient;
  try {
    const clientFactory = options?.createClient ?? createServerSupabaseClient;
    supabase = await clientFactory();
  } catch {
    return {
      status: 'error',
      checks: {
        configurationDetected: true,
        clientInitialized: false,
        serviceReachable: false,
        databaseQueryExecuted: false,
      },
      details: {
        configuration: 'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY detected.',
        client: 'Failed to initialize Supabase server client.',
        service: 'Skipped because Supabase client initialization failed.',
        databaseQuery: 'Skipped because Supabase client initialization failed.',
      },
      checkedAt,
    };
  }

  try {
    const { url, publishableKey } = getSupabasePublicConfig();
    const fetchImpl = options?.fetch ?? globalThis.fetch;
    const baseUrl = url.replace(/\/+$/, '');

    // Stage 3: Verify the live Supabase gateway and Auth health endpoint respond using the publishable apikey.
    const authHealthRes = await fetchImpl(`${baseUrl}/auth/v1/health`, {
      method: 'GET',
      headers: {
        apikey: publishableKey,
      },
      cache: 'no-store',
    });

    if (authHealthRes.status === 401 || authHealthRes.status === 403) {
      return {
        status: 'error',
        checks: {
          configurationDetected: true,
          clientInitialized: true,
          serviceReachable: false,
          databaseQueryExecuted: false,
        },
        details: {
          configuration: 'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY detected.',
          client: 'Supabase server client initialized.',
          service: `Supabase gateway rejected request with HTTP ${authHealthRes.status}. Verify publishable key configuration.`,
          databaseQuery: 'Skipped because Supabase service reachability check failed.',
        },
        checkedAt,
      };
    }

    if (!authHealthRes.ok) {
      return {
        status: 'unreachable',
        checks: {
          configurationDetected: true,
          clientInitialized: true,
          serviceReachable: false,
          databaseQueryExecuted: false,
        },
        details: {
          configuration: 'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY detected.',
          client: 'Supabase server client initialized.',
          service: `Supabase service returned HTTP ${authHealthRes.status}.`,
          databaseQuery: 'Skipped because Supabase service reachability check failed.',
        },
        checkedAt,
      };
    }

    // Stage 4: Execute a minimal read-only table query through the initialized SSR client.
    // Using `.select('id').limit(1)` (GET rather than HEAD) preserves structured PostgREST codes such as PGRST205.
    const queryResponse = await supabase.from('exams').select('id').limit(1);

    if (!queryResponse.error) {
      return {
        status: 'healthy',
        checks: {
          configurationDetected: true,
          clientInitialized: true,
          serviceReachable: true,
          databaseQueryExecuted: true,
        },
        details: {
          configuration: 'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY detected.',
          client: 'Supabase server client initialized.',
          service: `Supabase service reachable (Auth health HTTP ${authHealthRes.status}).`,
          databaseQuery: 'Read-only database query executed successfully.',
        },
        checkedAt,
      };
    }

    if (queryResponse.status === 401) {
      return {
        status: 'error',
        checks: {
          configurationDetected: true,
          clientInitialized: true,
          serviceReachable: false,
          databaseQueryExecuted: false,
        },
        details: {
          configuration: 'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY detected.',
          client: 'Supabase server client initialized.',
          service: 'Supabase Data API rejected publishable key with HTTP 401.',
          databaseQuery: 'Skipped because Supabase Data API rejected credentials.',
        },
        checkedAt,
      };
    }

    if (isMissingRelationError(queryResponse.error.code, queryResponse.status)) {
      return {
        status: 'service_reachable_no_tables',
        checks: {
          configurationDetected: true,
          clientInitialized: true,
          serviceReachable: true,
          databaseQueryExecuted: false,
        },
        details: {
          configuration: 'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY detected.',
          client: 'Supabase server client initialized.',
          service: `Supabase service reachable (Auth health HTTP ${authHealthRes.status}; Data API schema cache responded).`,
          databaseQuery: `No application tables exist yet (${queryResponse.error.code || 'HTTP 404'}). Service connection verified without creating tables.`,
        },
        checkedAt,
      };
    }

    return {
      status: 'error',
      checks: {
        configurationDetected: true,
        clientInitialized: true,
        serviceReachable: true,
        databaseQueryExecuted: false,
      },
      details: {
        configuration: 'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY detected.',
        client: 'Supabase server client initialized.',
        service: `Supabase service reachable (Auth health HTTP ${authHealthRes.status}).`,
        databaseQuery: `Database query returned code ${queryResponse.error.code || `HTTP ${queryResponse.status}`}.`,
      },
      checkedAt,
    };
  } catch {
    return {
      status: 'unreachable',
      checks: {
        configurationDetected: true,
        clientInitialized: true,
        serviceReachable: false,
        databaseQueryExecuted: false,
      },
      details: {
        configuration: 'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY detected.',
        client: 'Supabase server client initialized.',
        service: 'Failed to reach Supabase service due to a network or transport error.',
        databaseQuery: 'Skipped because Supabase service reachability check failed.',
      },
      checkedAt,
    };
  }
}
