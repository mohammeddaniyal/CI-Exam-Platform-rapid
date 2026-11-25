-- ============================================================================
-- CODE IMPACT EXAMINATION PLATFORM — PRODUCTION POSTGRESQL / SUPABASE SCHEMA
-- Migration: 20261124000001_initial_schema.sql
-- Description: Core tables, RLS security policies, collision-resistant unique
--              constraints, and performance indexes for examinations, submissions,
--              cryptographic credential verification, and rubric assessments.
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. EXAMINATIONS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exams (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    instructions TEXT,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    total_marks NUMERIC(6, 2) NOT NULL CHECK (total_marks > 0),
    passing_percentage NUMERIC(5, 2) NOT NULL DEFAULT 60.00,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ----------------------------------------------------------------------------
-- 2. EXAM SECTIONS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_sections (
    id TEXT PRIMARY KEY,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    order_num INTEGER NOT NULL,
    description TEXT,
    questions_count INTEGER NOT NULL DEFAULT 0,
    marks_available NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ----------------------------------------------------------------------------
-- 3. QUESTIONS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.questions (
    id TEXT PRIMARY KEY,
    exam_id TEXT REFERENCES public.exams(id) ON DELETE SET NULL,
    section_id TEXT REFERENCES public.exam_sections(id) ON DELETE SET NULL,
    order_num INTEGER NOT NULL DEFAULT 0,
    type TEXT NOT NULL CHECK (type IN (
        'single-choice', 'multi-select', 'predict-output', 'find-error',
        'code-completion', 'matching', 'ordering', 'practical'
    )),
    domain TEXT NOT NULL CHECK (domain IN ('html', 'css')),
    topic TEXT NOT NULL,
    concept TEXT NOT NULL,
    marks NUMERIC(5, 2) NOT NULL CHECK (marks > 0),
    grading_type TEXT NOT NULL DEFAULT 'auto' CHECK (grading_type IN ('auto', 'manual')),
    content JSONB NOT NULL,
    correct_answer JSONB NOT NULL,
    explanation TEXT NOT NULL,
    practical_criteria JSONB,
    status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('draft', 'review', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ----------------------------------------------------------------------------
-- 4. EXAMINATION SUBMISSIONS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.examination_submissions (
    id TEXT PRIMARY KEY,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE RESTRICT,
    student_name TEXT NOT NULL,
    student_email TEXT,
    student_id TEXT,
    student_reference TEXT NOT NULL UNIQUE,
    client_attempt_key TEXT,
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'evaluated')),
    evaluation_status TEXT NOT NULL DEFAULT 'in_progress' CHECK (evaluation_status IN (
        'in_progress', 'auto_graded', 'needs_manual_review', 'ready_to_publish', 'published', 'under_review'
    )),
    started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    submitted_at TIMESTAMPTZ,
    time_used_seconds INTEGER NOT NULL DEFAULT 0,
    marks_obtained NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    auto_marks_obtained NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    manual_marks_obtained NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    percentage NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    passed BOOLEAN,
    is_pending_review BOOLEAN NOT NULL DEFAULT false,
    finalized_at TIMESTAMPTZ,
    published_at TIMESTAMPTZ,
    result_version INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ----------------------------------------------------------------------------
-- 5. RESULT ACCESS CREDENTIALS TABLE (Strictly private credentials)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.result_access_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL UNIQUE REFERENCES public.examination_submissions(id) ON DELETE CASCADE,
    student_reference TEXT NOT NULL UNIQUE REFERENCES public.examination_submissions(student_reference) ON DELETE CASCADE,
    access_code_hash TEXT NOT NULL,
    access_code_salt TEXT NOT NULL,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    last_failed_at TIMESTAMPTZ,
    regenerated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ----------------------------------------------------------------------------
-- 6. STUDENT ANSWERS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL REFERENCES public.examination_submissions(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
    value JSONB,
    marked_for_review BOOLEAN NOT NULL DEFAULT false,
    time_spent_seconds INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_submission_question_answer UNIQUE (submission_id, question_id)
);

-- ----------------------------------------------------------------------------
-- 7. PRACTICAL GRADES TABLE (Instructor Rubric Evaluations)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.practical_grades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL REFERENCES public.examination_submissions(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
    criteria_marks JSONB NOT NULL DEFAULT '{}'::jsonb,
    marks_awarded NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    max_marks NUMERIC(5, 2) NOT NULL,
    feedback TEXT,
    graded_by TEXT,
    graded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_submission_question_grade UNIQUE (submission_id, question_id)
);

-- ----------------------------------------------------------------------------
-- 8. AUDIT LOG TABLE (Lifecycle Tracking)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT REFERENCES public.examination_submissions(id) ON DELETE SET NULL,
    action TEXT NOT NULL, -- e.g. 'finalize', 'publish', 'reopen', 'regenerate_access_code'
    actor TEXT NOT NULL DEFAULT 'instructor',
    details JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ============================================================================
-- PERFORMANCE & INTEGRITY INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_submissions_exam_id ON public.examination_submissions(exam_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student_ref ON public.examination_submissions(student_reference);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON public.examination_submissions(status, evaluation_status);
CREATE INDEX IF NOT EXISTS idx_credentials_student_ref ON public.result_access_credentials(student_reference);
CREATE INDEX IF NOT EXISTS idx_student_answers_sub ON public.student_answers(submission_id);
CREATE INDEX IF NOT EXISTS idx_practical_grades_sub ON public.practical_grades(submission_id);
CREATE INDEX IF NOT EXISTS idx_audit_sub ON public.audit_log(submission_id);
CREATE INDEX IF NOT EXISTS idx_questions_exam_sec ON public.questions(exam_id, section_id, order_num);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.result_access_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practical_grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- 1. Exams: Public read for published exams; full access for service_role
CREATE POLICY "Public read published exams" ON public.exams
    FOR SELECT USING (status = 'published');

CREATE POLICY "Service role full access on exams" ON public.exams
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 2. Exam Sections: Public read; full access for service_role
CREATE POLICY "Public read exam sections" ON public.exam_sections
    FOR SELECT USING (true);

CREATE POLICY "Service role full access on exam_sections" ON public.exam_sections
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 3. Questions: Public can read question prompts for active exams (excluding answers via view or backend API)
CREATE POLICY "Service role full access on questions" ON public.questions
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 4. Examination Submissions: Service role full access; candidates manage own via backend API
CREATE POLICY "Service role full access on submissions" ON public.examination_submissions
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 5. Result Access Credentials: Strictly isolated to service_role (NEVER accessible via public anon key)
CREATE POLICY "Service role only on result credentials" ON public.result_access_credentials
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 6. Student Answers: Service role full access
CREATE POLICY "Service role full access on student_answers" ON public.student_answers
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 7. Practical Grades: Service role full access
CREATE POLICY "Service role full access on practical_grades" ON public.practical_grades
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 8. Audit Log: Service role full access
CREATE POLICY "Service role full access on audit_log" ON public.audit_log
    FOR ALL TO service_role USING (true) WITH CHECK (true);
