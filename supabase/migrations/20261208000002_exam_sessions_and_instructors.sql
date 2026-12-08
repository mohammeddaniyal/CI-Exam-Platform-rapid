-- ============================================================================
-- CODE IMPACT EXAMINATION PLATFORM — INSTRUCTOR IDENTITIES & EXAM SESSIONS
-- Migration: 20261208000002_exam_sessions_and_instructors.sql
-- Order: Run AFTER 20261208000001_descriptive_and_bba_support.sql
--
-- Description:
--   Additive relational schema enabling instructor-managed examination sessions
--   and invitation-only student entry while preserving all existing exams,
--   questions, submissions, grading workflows, and V2 exportability:
--     1. Creates public.instructors and seeds the two platform instructors
--        (Mohammed Daniyal, Sachin Sharma) without hardcoded passwords.
--     2. Creates public.exam_sessions with foreign keys to exams & instructors,
--        status CHECK ('draft', 'active', 'closed'), hashed invitation token
--        & hashed access code columns, and duration overrides per session.
--     3. Adds nullable exam_session_id & enrollment_number columns on
--        public.examination_submissions plus per-session enrollment uniqueness.
--     4. Locks down RLS & grants on new tables to service_role only.
--     5. Adds transactional PL/pgSQL RPCs for starting/closing sessions,
--        regenerating session credentials, and starting session-linked attempts.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. INSTRUCTORS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.instructors (
    id TEXT PRIMARY KEY,
    auth_user_id TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    email TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.instructors (id, auth_user_id, display_name, is_active)
VALUES
    ('inst-daniyal', 'auth-inst-daniyal', 'Mohammed Daniyal', true),
    ('inst-sachin', 'auth-inst-sachin', 'Sachin Sharma', true)
ON CONFLICT (id) DO UPDATE
SET display_name = EXCLUDED.display_name,
    is_active = true,
    updated_at = timezone('utc'::text, now());

-- ----------------------------------------------------------------------------
-- 2. EXAMINATION SESSIONS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_sessions (
    id TEXT PRIMARY KEY,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE RESTRICT,
    instructor_id TEXT NOT NULL REFERENCES public.instructors(id) ON DELETE RESTRICT,
    title TEXT,
    access_token_hash TEXT UNIQUE,
    access_code_hash TEXT,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'closed')),
    focus_mode_config JSONB,
    allow_reentry BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    started_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_exam_sessions_exam
    ON public.exam_sessions(exam_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_exam_sessions_instructor
    ON public.exam_sessions(instructor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_exam_sessions_status
    ON public.exam_sessions(status);

-- ----------------------------------------------------------------------------
-- 3. ADD SESSION TRACEABILITY & ENROLLMENT COLUMNS TO SUBMISSIONS
-- ----------------------------------------------------------------------------
ALTER TABLE public.examination_submissions
    ADD COLUMN IF NOT EXISTS exam_session_id TEXT REFERENCES public.exam_sessions(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS enrollment_number TEXT;

CREATE INDEX IF NOT EXISTS idx_submissions_exam_session_started
    ON public.examination_submissions(exam_session_id, started_at DESC)
    WHERE exam_session_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_submission_session_enrollment
    ON public.examination_submissions(exam_session_id, (upper(trim(enrollment_number))))
    WHERE exam_session_id IS NOT NULL AND enrollment_number IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 4. RLS & STRICT SERVER-ONLY GRANTS
-- ----------------------------------------------------------------------------
ALTER TABLE public.instructors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.instructors FROM anon, authenticated;
REVOKE ALL ON public.exam_sessions FROM anon, authenticated;

GRANT ALL ON public.instructors TO service_role;
GRANT ALL ON public.exam_sessions TO service_role;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'instructors'
          AND policyname = 'Service role full access on instructors'
    ) THEN
        CREATE POLICY "Service role full access on instructors"
            ON public.instructors
            FOR ALL TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'exam_sessions'
          AND policyname = 'Service role full access on exam_sessions'
    ) THEN
        CREATE POLICY "Service role full access on exam_sessions"
            ON public.exam_sessions
            FOR ALL TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. TRANSACTIONAL RPCS FOR SESSION LIFECYCLE & INVITATION JOIN
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_start_exam_session(
    p_session_id TEXT,
    p_instructor_id TEXT,
    p_access_token_hash TEXT,
    p_access_code_hash TEXT,
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session public.exam_sessions%ROWTYPE;
    v_exam public.exams%ROWTYPE;
BEGIN
    SELECT * INTO v_session
    FROM public.exam_sessions
    WHERE id = p_session_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination session not found.');
    END IF;

    IF v_session.instructor_id <> p_instructor_id THEN
        RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'You do not have permission to start another instructor''s session.');
    END IF;

    IF v_session.status <> 'draft' THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Only draft examination sessions can be started.');
    END IF;

    SELECT * INTO v_exam
    FROM public.exams
    WHERE id = v_session.exam_id
    FOR SHARE;

    IF NOT FOUND OR v_exam.status <> 'published' THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'The selected examination must be published before starting a session.');
    END IF;

    IF p_access_token_hash IS NULL OR length(trim(p_access_token_hash)) = 0
       OR p_access_code_hash IS NULL OR length(trim(p_access_code_hash)) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Session invitation credentials are required.');
    END IF;

    UPDATE public.exam_sessions
    SET status = 'active',
        access_token_hash = p_access_token_hash,
        access_code_hash = p_access_code_hash,
        started_at = p_now,
        updated_at = p_now
    WHERE id = p_session_id;

    RETURN jsonb_build_object('ok', true, 'sessionId', p_session_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_regenerate_exam_session_credentials(
    p_session_id TEXT,
    p_instructor_id TEXT,
    p_access_token_hash TEXT,
    p_access_code_hash TEXT,
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session public.exam_sessions%ROWTYPE;
BEGIN
    SELECT * INTO v_session
    FROM public.exam_sessions
    WHERE id = p_session_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination session not found.');
    END IF;

    IF v_session.instructor_id <> p_instructor_id THEN
        RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'You do not have permission to manage another instructor''s session.');
    END IF;

    IF v_session.status <> 'active' THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Credentials can only be regenerated for active examination sessions.');
    END IF;

    UPDATE public.exam_sessions
    SET access_token_hash = p_access_token_hash,
        access_code_hash = p_access_code_hash,
        updated_at = p_now
    WHERE id = p_session_id;

    RETURN jsonb_build_object('ok', true, 'sessionId', p_session_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_close_exam_session(
    p_session_id TEXT,
    p_instructor_id TEXT,
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session public.exam_sessions%ROWTYPE;
BEGIN
    SELECT * INTO v_session
    FROM public.exam_sessions
    WHERE id = p_session_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination session not found.');
    END IF;

    IF v_session.instructor_id <> p_instructor_id THEN
        RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'You do not have permission to close another instructor''s session.');
    END IF;

    IF v_session.status = 'closed' THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'This examination session is already closed.');
    END IF;

    UPDATE public.exam_sessions
    SET status = 'closed',
        closed_at = p_now,
        updated_at = p_now
    WHERE id = p_session_id;

    RETURN jsonb_build_object('ok', true, 'sessionId', p_session_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_start_session_submission(
    p_submission_id TEXT,
    p_exam_session_id TEXT,
    p_student_reference TEXT,
    p_student_name TEXT,
    p_enrollment_number TEXT,
    p_client_attempt_key TEXT,
    p_authorized_attempt_submission_id TEXT,
    p_access_code_hash TEXT,
    p_access_code_salt TEXT,
    p_attempt_secret_hash TEXT,
    p_recovery_attempt_secret_hash TEXT,
    p_started_at TIMESTAMPTZ,
    p_session_id TEXT,
    p_session_status TEXT,
    p_total_marks NUMERIC,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session public.exam_sessions%ROWTYPE;
    v_exam public.exams%ROWTYPE;
    v_existing public.examination_submissions%ROWTYPE;
    v_norm_enrollment TEXT;
    v_deadline_at TIMESTAMPTZ;
    v_constraint TEXT;
BEGIN
    SELECT * INTO v_session
    FROM public.exam_sessions
    WHERE id = p_exam_session_id
    FOR SHARE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'code', 'SESSION_NOT_FOUND', 'error', 'Examination session not found.');
    END IF;

    IF v_session.status = 'closed' THEN
        RETURN jsonb_build_object('ok', false, 'status', 403, 'code', 'SESSION_CLOSED', 'error', 'This examination session has been closed and is no longer accepting entries.');
    END IF;

    IF v_session.status <> 'active' THEN
        RETURN jsonb_build_object('ok', false, 'status', 403, 'code', 'SESSION_INACTIVE', 'error', 'Examination session is not currently active.');
    END IF;

    SELECT * INTO v_exam
    FROM public.exams
    WHERE id = v_session.exam_id
    FOR SHARE;

    IF NOT FOUND OR v_exam.status <> 'published' THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'code', 'EXAM_UNAVAILABLE', 'error', 'Examination is not available for submission.');
    END IF;

    v_norm_enrollment := upper(trim(COALESCE(p_enrollment_number, '')));
    IF length(v_norm_enrollment) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'code', 'INVALID_ENROLLMENT', 'error', 'Enrollment number is required.');
    END IF;

    -- Serialize concurrent registrations for the same enrollment within this session
    PERFORM pg_advisory_xact_lock(hashtext(p_exam_session_id || '::' || v_norm_enrollment));

    SELECT * INTO v_existing
    FROM public.examination_submissions
    WHERE exam_session_id = p_exam_session_id
      AND upper(trim(enrollment_number)) = v_norm_enrollment
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
        IF p_authorized_attempt_submission_id IS NOT NULL
           AND p_authorized_attempt_submission_id = v_existing.id
           AND v_existing.status = 'in_progress'
           AND COALESCE(v_existing.session_status, 'waiting') NOT IN ('submitted', 'force_submitted', 'expired', 'disqualified') THEN
            RETURN jsonb_build_object(
                'ok', true,
                'existing', true,
                'recoveredSecret', false,
                'submissionId', v_existing.id
            );
        END IF;

        IF v_existing.status = 'in_progress'
           AND COALESCE(v_existing.session_status, 'waiting') = 'waiting'
           AND v_existing.active_tab_token IS NULL
           AND v_existing.rules_acknowledged_at IS NULL
           AND p_client_attempt_key IS NOT NULL
           AND length(trim(p_client_attempt_key)) >= 12
           AND v_existing.client_attempt_key = p_client_attempt_key THEN
            UPDATE public.examination_submissions
            SET attempt_secret_hash = p_recovery_attempt_secret_hash,
                updated_at = p_started_at
            WHERE id = v_existing.id;

            RETURN jsonb_build_object(
                'ok', true,
                'existing', true,
                'recoveredSecret', true,
                'submissionId', v_existing.id
            );
        END IF;

        RETURN jsonb_build_object(
            'ok', false,
            'status', 409,
            'code', 'DUPLICATE_ENROLLMENT',
            'error', 'This enrollment number has already registered an attempt in this examination session.'
        );
    END IF;

    v_deadline_at := p_started_at + (v_session.duration_minutes::text || ' minutes')::interval;

    BEGIN
        INSERT INTO public.examination_submissions (
            id,
            exam_id,
            exam_session_id,
            student_name,
            student_email,
            student_id,
            enrollment_number,
            student_reference,
            client_attempt_key,
            attempt_secret_hash,
            status,
            evaluation_status,
            started_at,
            deadline_at,
            original_deadline_at,
            effective_deadline_at,
            session_id,
            session_status,
            connection_status,
            paused_accumulated_ms,
            violation_count,
            flagged_for_review,
            total_marks,
            created_at,
            updated_at
        ) VALUES (
            p_submission_id,
            v_session.exam_id,
            v_session.id,
            p_student_name,
            NULL,
            trim(p_enrollment_number),
            trim(p_enrollment_number),
            p_student_reference,
            p_client_attempt_key,
            p_attempt_secret_hash,
            'in_progress',
            'in_progress',
            p_started_at,
            v_deadline_at,
            v_deadline_at,
            v_deadline_at,
            p_session_id,
            COALESCE(p_session_status, 'waiting'),
            'connected',
            0,
            0,
            false,
            p_total_marks,
            p_started_at,
            p_started_at
        );

        INSERT INTO public.result_access_credentials (
            submission_id,
            student_reference,
            access_code_hash,
            access_code_salt,
            created_at,
            updated_at
        ) VALUES (
            p_submission_id,
            p_student_reference,
            p_access_code_hash,
            p_access_code_salt,
            p_started_at,
            p_started_at
        );

        INSERT INTO public.examination_session_events (
            id,
            exam_id,
            submission_id,
            session_id,
            student_reference,
            event_type,
            actor,
            metadata,
            created_at
        ) VALUES (
            p_event_id,
            v_session.exam_id,
            p_submission_id,
            p_session_id,
            p_student_reference,
            'student_entered',
            'student',
            jsonb_build_object(
                'studentName', p_student_name,
                'startedAt', p_started_at,
                'deadlineAt', v_deadline_at,
                'examSessionId', v_session.id,
                'enrollmentNumber', trim(p_enrollment_number)
            ),
            p_started_at
        );
    EXCEPTION
        WHEN unique_violation THEN
            GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
            IF v_constraint = 'uq_submission_session_enrollment' THEN
                RETURN jsonb_build_object(
                    'ok', false,
                    'status', 409,
                    'code', 'DUPLICATE_ENROLLMENT',
                    'error', 'This enrollment number has already registered an attempt in this examination session.'
                );
            END IF;
            IF v_constraint ILIKE '%student_reference%' THEN
                RETURN jsonb_build_object(
                    'ok', false,
                    'status', 409,
                    'code', 'REFERENCE_COLLISION',
                    'error', 'Student reference collision encountered. Retrying...'
                );
            END IF;
            RETURN jsonb_build_object(
                'ok', false,
                'status', 409,
                'code', 'UNIQUE_CONFLICT',
                'constraintName', COALESCE(v_constraint, ''),
                'error', SQLERRM
            );
    END;

    RETURN jsonb_build_object(
        'ok', true,
        'existing', false,
        'recoveredSecret', false,
        'submissionId', p_submission_id
    );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_start_exam_session(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_regenerate_exam_session_credentials(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_close_exam_session(TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_start_session_submission(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.fn_start_exam_session(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_regenerate_exam_session_credentials(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_close_exam_session(TEXT, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_start_session_submission(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT) TO service_role;
