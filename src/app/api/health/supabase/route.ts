import { NextResponse } from 'next/server';
import { verifySupabaseConnection } from '@/utils/supabase/health';
import { inspectSupabaseAdminConfig } from '@/utils/supabase/admin';
import { inspectProductionSecurityConfig } from '@/lib/security/config-validation';

export const dynamic = 'force-dynamic';

/**
 * Server-side Supabase connection verification endpoint.
 * Distinguishes configuration, client initialization, service reachability,
 * database query execution, and non-secret persistence/security readiness flags.
 */
export async function GET() {
  const result = await verifySupabaseConnection();
  const adminCfg = inspectSupabaseAdminConfig();
  const securityCfg = inspectProductionSecurityConfig();

  const isConnected =
    result.status === 'healthy' || result.status === 'service_reachable_no_tables';

  return NextResponse.json(
    {
      ...result,
      persistence: {
        driver: adminCfg.activeDriver,
        isProductionMode: adminCfg.isProductionMode,
        serviceRoleConfigured: adminCfg.hasServiceRoleKey,
        productionAuthReady: securityCfg.isProductionAuthReady,
        productionDatabaseReady: securityCfg.isProductionDatabaseReady,
      },
    },
    {
      status: isConnected ? 200 : 503,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    }
  );
}
