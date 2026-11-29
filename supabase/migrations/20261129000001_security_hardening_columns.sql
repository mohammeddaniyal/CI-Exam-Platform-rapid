-- ============================================================================
-- CODE IMPACT EXAMINATION PLATFORM — SECURITY HARDENING ADDITIVE MIGRATION
-- Migration: 20261129000001_security_hardening_columns.sql
-- Description: Additive schema support for cryptographic student attempt
--              ownership binding (`attempt_secret_hash`) and distributed
--              database-backed rate limiting (`rate_limit_buckets`), protected
--              strictly under service_role RLS. Prepared without executing
--              against a live database until Sprint 3 migration approval.
-- ============================================================================

-- 1. Add attempt_secret_hash column to public.examination_submissions
ALTER TABLE public.examination_submissions
    ADD COLUMN IF NOT EXISTS attempt_secret_hash TEXT;

-- 2. Partial unique index to make active client_attempt_key retries atomic in PostgreSQL
CREATE UNIQUE INDEX IF NOT EXISTS uq_submissions_active_client_attempt
    ON public.examination_submissions(exam_id, client_attempt_key)
    WHERE client_attempt_key IS NOT NULL
      AND status = 'in_progress'
      AND session_status NOT IN ('submitted', 'force_submitted', 'expired', 'disqualified');

-- 3. Durable distributed rate-limit counter store for instructor auth & result verification
CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
    bucket_key TEXT PRIMARY KEY,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    window_expires_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_expires
    ON public.rate_limit_buckets(window_expires_at);

ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.rate_limit_buckets FROM anon, authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'rate_limit_buckets'
          AND policyname = 'Service role only on rate limit buckets'
    ) THEN
        CREATE POLICY "Service role only on rate limit buckets"
            ON public.rate_limit_buckets
            FOR ALL TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;
