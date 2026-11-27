import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicConfig } from './config';

let browserClient: SupabaseClient | undefined;

/**
 * Returns a reusable Supabase browser client configured with the project URL
 * and Publishable Key for Client Components.
 */
export function createClient(): SupabaseClient {
  if (typeof window !== 'undefined' && browserClient) {
    return browserClient;
  }

  const { url, publishableKey } = getSupabasePublicConfig();
  const client = createBrowserClient(url, publishableKey, {
    isSingleton: true,
  });

  if (typeof window !== 'undefined') {
    browserClient = client;
  }

  return client;
}
