-- ============================================================================
-- CODE IMPACT EXAMINATION PLATFORM — PRODUCTION SCHEMA ALIGNMENT
-- Migration: 20261129000002_production_schema_alignment.sql
-- Order: Run AFTER:
--   1. 20261124000001_initial_schema.sql
--   2. 20261128000001_live_session_control.sql
--   3. 20261129000001_security_hardening_columns.sql
--
-- Description:
--   Additive, repeatable migration resolving all schema mismatches against
--   TypeScript types (src/types/exam.ts, src/types/question.ts) and
--   ExamRepository:
--     - Relaxes exams.status CHECK ('closed') & adds published_at, closed_at,
--       allow_partial_credit
--     - Adds exam_sections.section_key & instructions so custom exams can share
--       logical section IDs safely
--     - Adds exam_section_questions join table for M:N question reuse across exams
--     - Aligns questions metadata & CHECK constraints (domain, status)
--     - Adds deadline_at, total_marks & expanded evaluation_status CHECK on
--       examination_submissions
--     - Tightens RLS on exam_sections & revokes anon/authenticated privileges on
--       all private tables
-- ============================================================================

-- Helper block to drop legacy inline CHECK constraints safely regardless of
-- auto-generated names before re-adding explicit named constraints.
DO $$
DECLARE
    c RECORD;
BEGIN
    -- 1. Drop old CHECK constraint(s) on public.exams(status)
    FOR c IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
        WHERE nsp.nspname = 'public'
          AND rel.relname = 'exams'
          AND con.contype = 'c'
          AND pg_get_constraintdef(con.oid) ILIKE '%status%'
    LOOP
        EXECUTE format('ALTER TABLE public.exams DROP CONSTRAINT IF EXISTS %I', c.conname);
    END LOOP;

    -- 2. Drop old CHECK constraint(s) on public.questions(domain) and public.questions(status)
    FOR c IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
        WHERE nsp.nspname = 'public'
          AND rel.relname = 'questions'
          AND con.contype = 'c'
          AND (
            pg_get_constraintdef(con.oid) ILIKE '%domain%'
            OR pg_get_constraintdef(con.oid) ILIKE '%status%'
          )
    LOOP
        EXECUTE format('ALTER TABLE public.questions DROP CONSTRAINT IF EXISTS %I', c.conname);
    END LOOP;

    -- 3. Drop old CHECK constraint(s) on public.examination_submissions(evaluation_status)
    FOR c IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
        WHERE nsp.nspname = 'public'
          AND rel.relname = 'examination_submissions'
          AND con.contype = 'c'
          AND pg_get_constraintdef(con.oid) ILIKE '%evaluation_status%'
    LOOP
        EXECUTE format('ALTER TABLE public.examination_submissions DROP CONSTRAINT IF EXISTS %I', c.conname);
    END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 1. EXAMS TABLE ALIGNMENT (Mismatch #1)
-- ----------------------------------------------------------------------------
ALTER TABLE public.exams
    ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS allow_partial_credit BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.exams
    DROP CONSTRAINT IF EXISTS chk_exams_status,
    ADD CONSTRAINT chk_exams_status
        CHECK (status IN ('draft', 'published', 'closed', 'archived'));

-- ----------------------------------------------------------------------------
-- 2. EXAM SECTIONS & M:N SECTION-QUESTION JOIN TABLE (Mismatch #2)
-- ----------------------------------------------------------------------------
ALTER TABLE public.exam_sections
    ADD COLUMN IF NOT EXISTS section_key TEXT,
    ADD COLUMN IF NOT EXISTS instructions TEXT;

UPDATE public.exam_sections
SET section_key = id
WHERE section_key IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_exam_sections_exam_key
    ON public.exam_sections(exam_id, section_key);

CREATE INDEX IF NOT EXISTS idx_exam_sections_exam_order
    ON public.exam_sections(exam_id, order_num);

CREATE TABLE IF NOT EXISTS public.exam_section_questions (
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
    db_section_id TEXT NOT NULL REFERENCES public.exam_sections(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
    order_num INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    PRIMARY KEY (exam_id, db_section_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_esq_exam_section_order
    ON public.exam_section_questions(exam_id, db_section_id, order_num);

CREATE INDEX IF NOT EXISTS idx_esq_question_id
    ON public.exam_section_questions(question_id);

-- ----------------------------------------------------------------------------
-- 3. QUESTIONS TABLE ALIGNMENT (Mismatch #2 & #3)
-- ----------------------------------------------------------------------------
ALTER TABLE public.questions
    ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS difficulty TEXT NOT NULL DEFAULT 'medium',
    ADD COLUMN IF NOT EXISTS learning_objective TEXT,
    ADD COLUMN IF NOT EXISTS source JSONB,
    ADD COLUMN IF NOT EXISTS created_by TEXT NOT NULL DEFAULT 'manual',
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

ALTER TABLE public.questions
    DROP CONSTRAINT IF EXISTS chk_questions_domain,
    ADD CONSTRAINT chk_questions_domain
        CHECK (domain IN ('html', 'css', 'c', 'cpp', 'java', 'python'));

ALTER TABLE public.questions
    DROP CONSTRAINT IF EXISTS chk_questions_status,
    ADD CONSTRAINT chk_questions_status
        CHECK (status IN ('draft', 'review', 'approved', 'rejected', 'archived'));

ALTER TABLE public.questions
    DROP CONSTRAINT IF EXISTS chk_questions_difficulty,
    ADD CONSTRAINT chk_questions_difficulty
        CHECK (difficulty IN ('easy', 'medium', 'hard'));

ALTER TABLE public.questions
    DROP CONSTRAINT IF EXISTS chk_questions_created_by,
    ADD CONSTRAINT chk_questions_created_by
        CHECK (created_by IN ('ai', 'manual'));

-- ----------------------------------------------------------------------------
-- 4. EXAMINATION SUBMISSIONS ALIGNMENT (Mismatch #4 & #5)
-- ----------------------------------------------------------------------------
ALTER TABLE public.examination_submissions
    ADD COLUMN IF NOT EXISTS deadline_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS total_marks NUMERIC(6, 2) NOT NULL DEFAULT 100.00;

UPDATE public.examination_submissions
SET
    deadline_at = COALESCE(deadline_at, effective_deadline_at, original_deadline_at, started_at + interval '60 minutes'),
    effective_deadline_at = COALESCE(effective_deadline_at, deadline_at, original_deadline_at, started_at + interval '60 minutes'),
    original_deadline_at = COALESCE(original_deadline_at, deadline_at, effective_deadline_at, started_at + interval '60 minutes')
WHERE deadline_at IS NULL OR effective_deadline_at IS NULL OR original_deadline_at IS NULL;

ALTER TABLE public.examination_submissions
    DROP CONSTRAINT IF EXISTS chk_submissions_evaluation_status,
    ADD CONSTRAINT chk_submissions_evaluation_status
        CHECK (evaluation_status IN (
            'in_progress',
            'pending_review',
            'auto_graded',
            'needs_manual_review',
            'ready_to_publish',
            'published',
            'under_review',
            'finalized'
        ));

CREATE INDEX IF NOT EXISTS idx_submissions_exam_client_key
    ON public.examination_submissions(exam_id, client_attempt_key)
    WHERE client_attempt_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_submissions_exam_started
    ON public.examination_submissions(exam_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_sub_time
    ON public.audit_log(submission_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. RLS & PRIVILEGE HARDENING (Mismatch #8)
-- Keep public.exams published SELECT only so GET /api/health/supabase stays
-- safe with publishable key; tighten exam_sections and revoke direct anon
-- access to all sensitive/operational tables.
-- ----------------------------------------------------------------------------
ALTER TABLE public.exam_section_questions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.exam_section_questions FROM anon, authenticated;
REVOKE ALL ON public.questions FROM anon, authenticated;
REVOKE ALL ON public.examination_submissions FROM anon, authenticated;
REVOKE ALL ON public.result_access_credentials FROM anon, authenticated;
REVOKE ALL ON public.student_answers FROM anon, authenticated;
REVOKE ALL ON public.practical_grades FROM anon, authenticated;
REVOKE ALL ON public.audit_log FROM anon, authenticated;

-- Restrict exam_sections anonymous reads strictly to published exams
DROP POLICY IF EXISTS "Public read exam sections" ON public.exam_sections;
CREATE POLICY "Public read published exam sections" ON public.exam_sections
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.exams e
            WHERE e.id = exam_sections.exam_id
              AND e.status = 'published'
        )
    );

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'exam_section_questions'
          AND policyname = 'Service role full access on exam_section_questions'
    ) THEN
        CREATE POLICY "Service role full access on exam_section_questions"
            ON public.exam_section_questions
            FOR ALL TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;
