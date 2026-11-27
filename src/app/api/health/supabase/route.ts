import { NextResponse } from 'next/server';
import { verifySupabaseConnection } from '@/utils/supabase/health';

export const dynamic = 'force-dynamic';

/**
 * Server-side Supabase connection verification endpoint.
 * Distinguishes configuration, client initialization, service reachability,
 * and database query execution without exposing secrets or creating tables.
 */
export async function GET() {
  const result = await verifySupabaseConnection();
  const isConnected =
    result.status === 'healthy' || result.status === 'service_reachable_no_tables';

  return NextResponse.json(result, {
    status: isConnected ? 200 : 503,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}
