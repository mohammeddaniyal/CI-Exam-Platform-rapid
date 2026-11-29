-- ============================================================================
-- CODE IMPACT EXAMINATION PLATFORM — LIVE EXAMINATION & SESSION CONTROL SCHEMA
-- Migration: 20261128000001_live_session_control.sql
-- Description: Extends exams and examination_submissions cleanly with live
--              session lifecycle tracking, server-authoritative deadlines,
--              pause/resume policies, focus-mode violation rules, instructor
--              interventions, private instructor notes, and session events
--              protected with strict Row-Level Security (RLS).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXTEND EXAMINATIONS TABLE WITH LIVE POLICY & WINDOW CONTROLS
-- ----------------------------------------------------------------------------
ALTER TABLE public.exams
    ADD COLUMN IF NOT EXISTS access_enabled BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS starts_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS is_paused BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS paused_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS total_paused_ms BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS pause_policy TEXT NOT NULL DEFAULT 'freeze_timer',
    ADD COLUMN IF NOT EXISTS global_extension_minutes INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS heartbeat_interval_seconds INTEGER NOT NULL DEFAULT 25,
    ADD COLUMN IF NOT EXISTS stale_threshold_seconds INTEGER NOT NULL DEFAULT 65,
    ADD COLUMN IF NOT EXISTS focus_mode_config JSONB NOT NULL DEFAULT '{"enabled": true, "requireFullscreen": true, "violationPolicy": "warn_and_flag", "allowReentry": true, "maxWarningsBeforeFlag": 2}'::jsonb;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_exams_pause_policy') THEN
        ALTER TABLE public.exams
            ADD CONSTRAINT chk_exams_pause_policy
            CHECK (pause_policy IN ('freeze_timer', 'keep_running'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_exams_heartbeat_bounds') THEN
        ALTER TABLE public.exams
            ADD CONSTRAINT chk_exams_heartbeat_bounds
            CHECK (heartbeat_interval_seconds >= 10 AND stale_threshold_seconds >= 20);
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. EXTEND EXAMINATION SUBMISSIONS WITH PERSISTENT SESSION STATE (NO DUPLICATION)
-- ----------------------------------------------------------------------------
ALTER TABLE public.examination_submissions
    ADD COLUMN IF NOT EXISTS session_id TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS session_status TEXT NOT NULL DEFAULT 'waiting',
    ADD COLUMN IF NOT EXISTS original_deadline_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS effective_deadline_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS paused_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS paused_accumulated_ms BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS connection_status TEXT NOT NULL DEFAULT 'connected',
    ADD COLUMN IF NOT EXISTS violation_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_violation_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_violation_incident_key TEXT,
    ADD COLUMN IF NOT EXISTS flagged_for_review BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS rules_acknowledged_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS fullscreen_active BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS active_tab_token TEXT,
    ADD COLUMN IF NOT EXISTS suspension_reason TEXT,
    ADD COLUMN IF NOT EXISTS force_submitted_reason TEXT,
    ADD COLUMN IF NOT EXISTS force_submitted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS force_submitted_by TEXT,
    ADD COLUMN IF NOT EXISTS disqualified_reason TEXT,
    ADD COLUMN IF NOT EXISTS disqualified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS disqualified_by TEXT,
    ADD COLUMN IF NOT EXISTS auto_submitted_reason TEXT;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_submissions_session_status') THEN
        ALTER TABLE public.examination_submissions
            ADD CONSTRAINT chk_submissions_session_status
            CHECK (session_status IN (
                'waiting', 'active', 'paused', 'disconnected', 'suspended',
                'submitted', 'force_submitted', 'expired', 'disqualified'
            ));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_submissions_connection_status') THEN
        ALTER TABLE public.examination_submissions
            ADD CONSTRAINT chk_submissions_connection_status
            CHECK (connection_status IN ('connected', 'disconnected'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_submissions_violation_count') THEN
        ALTER TABLE public.examination_submissions
            ADD CONSTRAINT chk_submissions_violation_count
            CHECK (violation_count >= 0);
    END IF;
END $$;

-- Backfill existing rows cleanly without losing existing development data
UPDATE public.examination_submissions
SET
    session_id = COALESCE(session_id, 'sess-' || id),
    session_status = CASE
        WHEN status IN ('submitted', 'evaluated') THEN 'submitted'
        ELSE COALESCE(session_status, 'waiting')
    END
WHERE session_id IS NULL;

-- ----------------------------------------------------------------------------
-- 3. SESSION EVENT HISTORY TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.examination_session_events (
    id TEXT PRIMARY KEY,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
    submission_id TEXT REFERENCES public.examination_submissions(id) ON DELETE CASCADE,
    session_id TEXT,
    student_reference TEXT,
    event_type TEXT NOT NULL,
    actor TEXT NOT NULL CHECK (actor IN ('student', 'instructor', 'system')),
    counted_as_violation BOOLEAN NOT NULL DEFAULT false,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ----------------------------------------------------------------------------
-- 4. SESSION INTERVENTIONS & DEADLINE ADJUSTMENTS LOG
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.session_interventions (
    id TEXT PRIMARY KEY,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
    submission_id TEXT REFERENCES public.examination_submissions(id) ON DELETE CASCADE,
    intervention_type TEXT NOT NULL CHECK (intervention_type IN (
        'extend_time', 'global_extend_time', 'pause_exam', 'resume_exam',
        'suspend', 'resume_session', 'force_submit', 'disqualify'
    )),
    actor TEXT NOT NULL DEFAULT 'instructor' CHECK (actor IN ('instructor', 'system')),
    instructor_id TEXT NOT NULL DEFAULT 'instructor',
    reason TEXT NOT NULL,
    additional_minutes INTEGER,
    previous_deadline TIMESTAMPTZ,
    new_deadline TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ----------------------------------------------------------------------------
-- 5. PRIVATE INSTRUCTOR SESSION NOTES (Strictly Instructor-Only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.instructor_session_notes (
    id TEXT PRIMARY KEY,
    submission_id TEXT NOT NULL REFERENCES public.examination_submissions(id) ON DELETE CASCADE,
    note_text TEXT NOT NULL,
    instructor_id TEXT NOT NULL DEFAULT 'instructor',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ============================================================================
-- PERFORMANCE INDEXES (Sized cleanly for 10-30+ concurrent live sessions)
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_submissions_exam_session
    ON public.examination_submissions(exam_id, session_status, last_heartbeat_at);

CREATE INDEX IF NOT EXISTS idx_session_events_exam_time
    ON public.examination_session_events(exam_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_session_events_sub_time
    ON public.examination_session_events(submission_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_interventions_sub_time
    ON public.session_interventions(submission_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_instructor_notes_sub
    ON public.instructor_session_notes(submission_id, created_at DESC);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Privileged operations run strictly server-side using service_role behind
-- server-signed instructor auth / scoped student session routes.
-- ============================================================================
ALTER TABLE public.examination_session_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_interventions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instructor_session_notes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.examination_session_events FROM anon, authenticated;
REVOKE ALL ON public.session_interventions FROM anon, authenticated;
REVOKE ALL ON public.instructor_session_notes FROM anon, authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'examination_session_events' AND policyname = 'Service role full access on session events'
    ) THEN
        CREATE POLICY "Service role full access on session events" ON public.examination_session_events
            FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'session_interventions' AND policyname = 'Service role full access on session interventions'
    ) THEN
        CREATE POLICY "Service role full access on session interventions" ON public.session_interventions
            FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'instructor_session_notes' AND policyname = 'Service role only on instructor session notes'
    ) THEN
        CREATE POLICY "Service role only on instructor session notes" ON public.instructor_session_notes
            FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
END $$;
