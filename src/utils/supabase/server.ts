import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { getSupabasePublicConfig } from './config';

/**
 * Creates a per-request Supabase server client using Next.js 15 async cookies().
 * Must only be imported and executed in server-side contexts (Server Components,
 * Route Handlers, and Server Actions).
 */
export async function createClient(): Promise<SupabaseClient> {
  const { url, publishableKey } = getSupabasePublicConfig();
  const cookieStore = await cookies();

  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // `setAll` throws when invoked from a Server Component where response
          // cookies cannot be mutated. Safe to ignore when Supabase Auth middleware
          // session refresh is not enabled.
        }
      },
    },
  });
}
