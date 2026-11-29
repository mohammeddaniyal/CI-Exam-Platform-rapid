-- ============================================================================
-- CODE IMPACT EXAMINATION PLATFORM — EXPLICIT ROLE TABLE & SEQUENCE GRANTS
-- Migration: 20261129000004_table_grants.sql
-- Order: Run AFTER 20261129000003_transactional_rpcs.sql
--
-- Description:
--   PostgreSQL tables created via Supabase CLI migrations do not automatically
--   grant table/sequence privileges to `service_role` or `anon` unless
--   explicitly declared. This additive migration grants:
--     1. Full schema/table/sequence access to `service_role` (server-only admin).
--     2. Read-only `SELECT` to `anon` on `exams` and `exam_sections` ONLY
--        (further restricted by RLS `status = 'published'`), enabling
--        `GET /api/health/supabase` without exposing private data.
--     3. Preserves `REVOKE ALL` from `anon, authenticated` across all 11
--        sensitive/operational tables.
-- ============================================================================

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL ON SEQUENCES TO service_role;

GRANT USAGE ON SCHEMA public TO anon;
GRANT SELECT ON public.exams TO anon;
GRANT SELECT ON public.exam_sections TO anon;

REVOKE ALL ON public.exam_section_questions FROM anon, authenticated;
REVOKE ALL ON public.questions FROM anon, authenticated;
REVOKE ALL ON public.examination_submissions FROM anon, authenticated;
REVOKE ALL ON public.result_access_credentials FROM anon, authenticated;
REVOKE ALL ON public.student_answers FROM anon, authenticated;
REVOKE ALL ON public.practical_grades FROM anon, authenticated;
REVOKE ALL ON public.audit_log FROM anon, authenticated;
REVOKE ALL ON public.examination_session_events FROM anon, authenticated;
REVOKE ALL ON public.session_interventions FROM anon, authenticated;
REVOKE ALL ON public.instructor_session_notes FROM anon, authenticated;
REVOKE ALL ON public.rate_limit_buckets FROM anon, authenticated;
