import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const mockCreateBrowserClient = vi.fn();
const mockCreateServerClient = vi.fn();
const mockCookiesStore = {
  getAll: vi.fn(() => [{ name: 'test_cookie', value: '1' }]),
  set: vi.fn(),
};
const mockCookiesFn = vi.fn(async () => mockCookiesStore);

vi.mock('@supabase/ssr', () => ({
  createBrowserClient: (...args: unknown[]) => mockCreateBrowserClient(...args),
  createServerClient: (...args: unknown[]) => mockCreateServerClient(...args),
}));

vi.mock('next/headers', () => ({
  cookies: () => mockCookiesFn(),
}));

import {
  isValidSupabaseUrl,
  inspectSupabaseConfig,
  getSupabasePublicConfig,
} from '../src/utils/supabase/config';
import { createClient as createBrowserSupabaseClient } from '../src/utils/supabase/client';
import { createClient as createServerSupabaseClient } from '../src/utils/supabase/server';
import { verifySupabaseConnection } from '../src/utils/supabase/health';
import { GET as getSupabaseHealthRoute } from '../src/app/api/health/supabase/route';

describe('Supabase Initial Client & Connection Verification Setup', () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const originalFetch = globalThis.fetch;

  const TEST_URL = 'https://example-project.supabase.co';
  const TEST_KEY = 'sb_publishable_test_key_placeholder';

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = TEST_URL;
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = TEST_KEY;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;

    if (originalUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    }

    if (originalKey === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;
    }
  });

  describe('1. Environment configuration helpers', () => {
    it('validates HTTP/HTTPS Supabase project URLs strictly', () => {
      expect(isValidSupabaseUrl('https://abc.supabase.co')).toBe(true);
      expect(isValidSupabaseUrl('http://127.0.0.1:54321')).toBe(true);
      expect(isValidSupabaseUrl('ftp://abc.supabase.co')).toBe(false);
      expect(isValidSupabaseUrl('not-a-url')).toBe(false);
    });

    it('detects complete vs missing environment configuration without exposing values', () => {
      expect(inspectSupabaseConfig()).toEqual({
        hasUrl: true,
        hasValidUrl: true,
        hasPublishableKey: true,
        isConfigured: true,
      });

      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      expect(inspectSupabaseConfig()).toEqual({
        hasUrl: true,
        hasValidUrl: true,
        hasPublishableKey: false,
        isConfigured: false,
      });

      expect(() => getSupabasePublicConfig()).toThrow(
        /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/
      );
    });

    it('never leaks configured keys in thrown validation errors', () => {
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'invalid-url';
      let caughtError = '';
      try {
        getSupabasePublicConfig();
      } catch (err) {
        caughtError = err instanceof Error ? err.message : String(err);
      }
      expect(caughtError).not.toContain(TEST_KEY);
      expect(caughtError).not.toContain('invalid-url');
    });
  });

  describe('2. SSR browser and server client factories', () => {
    it('initializes browser client via @supabase/ssr createBrowserClient with singleton reuse', () => {
      const fakeClient = { kind: 'browser' } as unknown as SupabaseClient;
      mockCreateBrowserClient.mockReturnValue(fakeClient);

      const client = createBrowserSupabaseClient();
      expect(client).toBe(fakeClient);
      expect(mockCreateBrowserClient).toHaveBeenCalledWith(TEST_URL, TEST_KEY, {
        isSingleton: true,
      });
    });

    it('initializes server client via @supabase/ssr createServerClient with Next.js 15 async cookies', async () => {
      const fakeClient = { kind: 'server' } as unknown as SupabaseClient;
      mockCreateServerClient.mockReturnValue(fakeClient);

      const client = await createServerSupabaseClient();
      expect(client).toBe(fakeClient);
      expect(mockCookiesFn).toHaveBeenCalledTimes(1);
      expect(mockCreateServerClient).toHaveBeenCalledTimes(1);

      const [calledUrl, calledKey, options] = mockCreateServerClient.mock.calls[0];
      expect(calledUrl).toBe(TEST_URL);
      expect(calledKey).toBe(TEST_KEY);

      expect(options.cookies.getAll()).toEqual([{ name: 'test_cookie', value: '1' }]);

      // Cookie setAll writes through to Next.js cookieStore
      options.cookies.setAll([
        { name: 'sb-token', value: 'abc', options: { path: '/' } },
      ]);
      expect(mockCookiesStore.set).toHaveBeenCalledWith('sb-token', 'abc', {
        path: '/',
      });

      // Cookie setAll safely ignores Server Component read-only cookie errors
      mockCookiesStore.set.mockImplementationOnce(() => {
        throw new Error('Cookies can only be modified in a Server Action or Route Handler.');
      });
      expect(() =>
        options.cookies.setAll([
          { name: 'sb-token', value: 'abc', options: { path: '/' } },
        ])
      ).not.toThrow();
    });
  });

  describe('3. Connection verification distinguishes all four lifecycle stages', () => {
    function createMockQueryClient(queryResult: unknown): SupabaseClient {
      const limitMock = vi.fn().mockResolvedValue(queryResult);
      const selectMock = vi.fn(() => ({ limit: limitMock }));
      return {
        from: vi.fn(() => ({ select: selectMock })),
      } as unknown as SupabaseClient;
    }

    it('reports unconfigured when environment variables are missing', async () => {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

      const result = await verifySupabaseConnection();
      expect(result.status).toBe('unconfigured');
      expect(result.checks).toEqual({
        configurationDetected: false,
        clientInitialized: false,
        serviceReachable: false,
        databaseQueryExecuted: false,
      });
    });

    it('reports client initialization failure separately', async () => {
      const result = await verifySupabaseConnection({
        createClient: () => {
          throw new Error('Client creation error');
        },
      });

      expect(result.status).toBe('error');
      expect(result.checks).toEqual({
        configurationDetected: true,
        clientInitialized: false,
        serviceReachable: false,
        databaseQueryExecuted: false,
      });
    });

    it('reports unreachable when Supabase service endpoint fails', async () => {
      const fakeFetch = vi.fn().mockRejectedValue(new Error('Network error')) as unknown as typeof fetch;
      const fakeClient = createMockQueryClient({ data: null, error: null, status: 200 });

      const result = await verifySupabaseConnection({
        createClient: () => fakeClient,
        fetch: fakeFetch,
      });

      expect(result.status).toBe('unreachable');
      expect(result.checks).toEqual({
        configurationDetected: true,
        clientInitialized: true,
        serviceReachable: false,
        databaseQueryExecuted: false,
      });
    });

    it('reports error when Supabase gateway rejects the publishable key', async () => {
      const fakeFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
      }) as unknown as typeof fetch;
      const fakeClient = createMockQueryClient({ data: null, error: null, status: 200 });

      const result = await verifySupabaseConnection({
        createClient: () => fakeClient,
        fetch: fakeFetch,
      });

      expect(result.status).toBe('error');
      expect(result.checks).toEqual({
        configurationDetected: true,
        clientInitialized: true,
        serviceReachable: false,
        databaseQueryExecuted: false,
      });
    });

    it('reports service_reachable_no_tables when Supabase responds but schema tables are absent', async () => {
      const fakeFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
      }) as unknown as typeof fetch;
      const fakeClient = createMockQueryClient({
        data: null,
        error: { code: 'PGRST205', message: "Could not find the table 'public.exams'" },
        status: 404,
      });

      const result = await verifySupabaseConnection({
        createClient: () => fakeClient,
        fetch: fakeFetch,
      });

      expect(result.status).toBe('service_reachable_no_tables');
      expect(result.checks).toEqual({
        configurationDetected: true,
        clientInitialized: true,
        serviceReachable: true,
        databaseQueryExecuted: false,
      });

      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain(TEST_URL);
      expect(serialized).not.toContain(TEST_KEY);
    });

    it('reports healthy when service is reachable and read-only query succeeds', async () => {
      const fakeFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
      }) as unknown as typeof fetch;
      const fakeClient = createMockQueryClient({
        data: [],
        error: null,
        status: 200,
      });

      const result = await verifySupabaseConnection({
        createClient: () => fakeClient,
        fetch: fakeFetch,
      });

      expect(result.status).toBe('healthy');
      expect(result.checks).toEqual({
        configurationDetected: true,
        clientInitialized: true,
        serviceReachable: true,
        databaseQueryExecuted: true,
      });
    });

    it('returns HTTP 200 from /api/health/supabase when service is reachable and 503 when unconfigured', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
      }) as unknown as typeof fetch;

      mockCreateServerClient.mockReturnValue(
        createMockQueryClient({
          data: null,
          error: { code: 'PGRST205' },
          status: 404,
        })
      );

      const okRes = await getSupabaseHealthRoute();
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get('Cache-Control')).toContain('no-store');
      const okBody = await okRes.json();
      expect(okBody.status).toBe('service_reachable_no_tables');
      expect(okBody.checks.serviceReachable).toBe(true);
      expect(okBody.checks.databaseQueryExecuted).toBe(false);

      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      const failRes = await getSupabaseHealthRoute();
      expect(failRes.status).toBe(503);
      const failBody = await failRes.json();
      expect(failBody.status).toBe('unconfigured');
    });
  });
});
