-- ============================================================================
-- CODE IMPACT EXAMINATION PLATFORM — STUDENT IDENTITY, SHUFFLE & RECOVERY
-- Migration: 20261208000003_student_identity_shuffle_recovery_and_bba_v2.sql
-- Order: Run AFTER 20261208000002_exam_sessions_and_instructors.sql
--
-- Description:
--   100% additive, non-destructive migration introducing:
--     1. public.students — canonical permanent student identity profile table
--        keyed by UUID and deduplicated by normalized_enrollment_number, with
--        instructor verification status ('pending' | 'verified').
--     2. Nullable foreign key student_profile_id + persisted per-attempt
--        shuffle columns (question_order, option_order) + instructor attempt
--        recovery columns (recovery_authorized_at, recovery_authorized_by)
--        on public.examination_submissions.
--     3. Strict server-only RLS & REVOKE/GRANT hardening (service_role only).
--     4. Transactional RPCs for student profile lookup/creation, instructor
--        verification, instructor-authorized cross-device attempt recovery,
--        and atomic session attempt creation with persisted shuffle orderings.
--
-- Safety Guarantee:
--   Does NOT modify, drop, or backfill legacy examination_submissions.student_id
--   or any historical HTML/CSS or BBA-041 submission rows.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CANONICAL STUDENT IDENTITY TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    enrollment_number TEXT NOT NULL,
    normalized_enrollment_number TEXT NOT NULL UNIQUE,
    verification_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (verification_status IN ('pending', 'verified')),
    verified_by TEXT NULL REFERENCES public.instructors(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_students_verification_status
    ON public.students(verification_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_students_created_at
    ON public.students(created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. ADDITIVE SUBMISSION COLUMNS (IDENTITY, SHUFFLING, RECOVERY)
-- ----------------------------------------------------------------------------
ALTER TABLE public.examination_submissions
    ADD COLUMN IF NOT EXISTS student_profile_id UUID NULL REFERENCES public.students(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS question_order JSONB NULL,
    ADD COLUMN IF NOT EXISTS option_order JSONB NULL,
    ADD COLUMN IF NOT EXISTS recovery_authorized_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS recovery_authorized_by TEXT NULL REFERENCES public.instructors(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_submissions_student_profile
    ON public.examination_submissions(student_profile_id, started_at DESC)
    WHERE student_profile_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. RLS & STRICT SERVER-ONLY GRANTS FOR public.students
-- ----------------------------------------------------------------------------
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.students FROM anon, authenticated;
GRANT ALL ON public.students TO service_role;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'students'
          AND policyname = 'Service role full access on students'
    ) THEN
        CREATE POLICY "Service role full access on students" ON public.students
            FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. RPC: FIND OR CREATE CANONICAL STUDENT PROFILE BY ENROLLMENT NUMBER
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_find_or_create_student_profile(
    p_full_name TEXT,
    p_enrollment_number TEXT,
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_trimmed_name TEXT;
    v_trimmed_enrollment TEXT;
    v_norm_enrollment TEXT;
    v_student public.students%ROWTYPE;
BEGIN
    v_trimmed_name := trim(COALESCE(p_full_name, ''));
    v_trimmed_enrollment := trim(regexp_replace(COALESCE(p_enrollment_number, ''), '\s+', ' ', 'g'));
    v_norm_enrollment := upper(v_trimmed_enrollment);

    IF length(v_trimmed_name) < 2 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Student full name is required.');
    END IF;

    IF length(v_norm_enrollment) < 2 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Enrollment number is required.');
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('student::' || v_norm_enrollment));

    SELECT * INTO v_student
    FROM public.students
    WHERE normalized_enrollment_number = v_norm_enrollment
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
        INSERT INTO public.students (
            full_name,
            enrollment_number,
            normalized_enrollment_number,
            verification_status,
            created_at,
            updated_at
        ) VALUES (
            v_trimmed_name,
            v_trimmed_enrollment,
            v_norm_enrollment,
            'pending',
            p_now,
            p_now
        )
        RETURNING * INTO v_student;
    ELSE
        -- Preserve verified full_name; only update pending profiles if name changed
        IF v_student.verification_status <> 'verified' AND v_student.full_name <> v_trimmed_name THEN
            UPDATE public.students
            SET full_name = v_trimmed_name,
                updated_at = p_now
            WHERE id = v_student.id
            RETURNING * INTO v_student;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'student', jsonb_build_object(
            'id', v_student.id::text,
            'fullName', v_student.full_name,
            'enrollmentNumber', v_student.enrollment_number,
            'normalizedEnrollmentNumber', v_student.normalized_enrollment_number,
            'verificationStatus', v_student.verification_status,
            'verifiedBy', v_student.verified_by,
            'verifiedAt', v_student.verified_at,
            'createdAt', v_student.created_at,
            'updatedAt', v_student.updated_at
        )
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. RPC: INSTRUCTOR VERIFICATION OF STUDENT IDENTITY
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_verify_student_identity(
    p_student_id UUID,
    p_instructor_id TEXT,
    p_status TEXT,
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_instructor public.instructors%ROWTYPE;
    v_student public.students%ROWTYPE;
BEGIN
    IF p_status NOT IN ('pending', 'verified') THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Invalid verification status.');
    END IF;

    SELECT * INTO v_instructor
    FROM public.instructors
    WHERE id = p_instructor_id AND is_active = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Instructor identity not authorized.');
    END IF;

    UPDATE public.students
    SET verification_status = p_status,
        verified_by = CASE WHEN p_status = 'verified' THEN p_instructor_id ELSE NULL END,
        verified_at = CASE WHEN p_status = 'verified' THEN p_now ELSE NULL END,
        updated_at = p_now
    WHERE id = p_student_id
    RETURNING * INTO v_student;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Student profile not found.');
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'student', jsonb_build_object(
            'id', v_student.id::text,
            'fullName', v_student.full_name,
            'enrollmentNumber', v_student.enrollment_number,
            'normalizedEnrollmentNumber', v_student.normalized_enrollment_number,
            'verificationStatus', v_student.verification_status,
            'verifiedBy', v_student.verified_by,
            'verifiedAt', v_student.verified_at,
            'createdAt', v_student.created_at,
            'updatedAt', v_student.updated_at
        )
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. RPC: INSTRUCTOR AUTHORIZATION FOR CROSS-DEVICE ATTEMPT RECOVERY
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_authorize_attempt_recovery(
    p_submission_id TEXT,
    p_instructor_id TEXT,
    p_now TIMESTAMPTZ,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_instructor public.instructors%ROWTYPE;
    v_sub public.examination_submissions%ROWTYPE;
    v_session public.exam_sessions%ROWTYPE;
    v_cur_status TEXT;
BEGIN
    SELECT * INTO v_instructor
    FROM public.instructors
    WHERE id = p_instructor_id AND is_active = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Instructor identity not authorized.');
    END IF;

    SELECT * INTO v_sub
    FROM public.examination_submissions
    WHERE id = p_submission_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission not found.');
    END IF;

    IF v_sub.exam_session_id IS NOT NULL THEN
        SELECT * INTO v_session
        FROM public.exam_sessions
        WHERE id = v_sub.exam_session_id
        FOR SHARE;

        IF FOUND AND v_session.instructor_id <> p_instructor_id THEN
            RETURN jsonb_build_object(
                'ok', false,
                'status', 403,
                'error', 'You cannot authorize recovery for another instructor''s session.'
            );
        END IF;
    END IF;

    v_cur_status := COALESCE(v_sub.session_status, 'waiting');
    IF v_sub.status <> 'in_progress' OR v_cur_status IN ('submitted', 'force_submitted', 'expired', 'disqualified', 'suspended') THEN
        RETURN jsonb_build_object(
            'ok', false,
            'status', 409,
            'error', 'Recovery can only be authorized for an active in-progress attempt that has not been submitted or suspended.'
        );
    END IF;

    UPDATE public.examination_submissions
    SET recovery_authorized_at = p_now,
        recovery_authorized_by = p_instructor_id,
        updated_at = p_now
    WHERE id = v_sub.id;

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
        v_sub.exam_id,
        v_sub.id,
        COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
        v_sub.student_reference,
        'instructor_authorized_recovery',
        'instructor',
        jsonb_build_object(
            'instructorId', p_instructor_id,
            'authorizedAt', p_now,
            'enrollmentNumber', v_sub.enrollment_number
        ),
        p_now
    );

    RETURN jsonb_build_object(
        'ok', true,
        'submissionId', v_sub.id,
        'recoveryAuthorizedAt', p_now
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. UPDATE SESSION & STANDALONE START RPCs WITH STUDENT PROFILE + SHUFFLE
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.fn_start_session_submission(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT
);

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
    p_event_id TEXT,
    p_question_order JSONB DEFAULT NULL,
    p_option_order JSONB DEFAULT NULL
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
    v_student public.students%ROWTYPE;
    v_trimmed_name TEXT;
    v_trimmed_enrollment TEXT;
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

    v_trimmed_name := trim(COALESCE(p_student_name, ''));
    v_trimmed_enrollment := trim(regexp_replace(COALESCE(p_enrollment_number, ''), '\s+', ' ', 'g'));
    v_norm_enrollment := upper(v_trimmed_enrollment);

    IF length(v_norm_enrollment) < 2 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'code', 'INVALID_ENROLLMENT', 'error', 'Enrollment number is required.');
    END IF;

    -- Resolve or create permanent canonical student identity record
    PERFORM pg_advisory_xact_lock(hashtext('student::' || v_norm_enrollment));

    SELECT * INTO v_student
    FROM public.students
    WHERE normalized_enrollment_number = v_norm_enrollment
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
        INSERT INTO public.students (
            full_name,
            enrollment_number,
            normalized_enrollment_number,
            verification_status,
            created_at,
            updated_at
        ) VALUES (
            v_trimmed_name,
            v_trimmed_enrollment,
            v_norm_enrollment,
            'pending',
            p_started_at,
            p_started_at
        )
        RETURNING * INTO v_student;
    ELSIF v_student.verification_status <> 'verified' AND v_student.full_name <> v_trimmed_name THEN
        UPDATE public.students
        SET full_name = v_trimmed_name,
            updated_at = p_started_at
        WHERE id = v_student.id
        RETURNING * INTO v_student;
    END IF;

    -- Serialize concurrent registrations for the same enrollment within this session
    PERFORM pg_advisory_xact_lock(hashtext(p_exam_session_id || '::' || v_norm_enrollment));

    SELECT * INTO v_existing
    FROM public.examination_submissions
    WHERE exam_session_id = p_exam_session_id
      AND (
        upper(trim(regexp_replace(COALESCE(enrollment_number, ''), '\s+', ' ', 'g'))) = v_norm_enrollment
        OR upper(trim(enrollment_number)) = upper(trim(p_enrollment_number))
      )
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
        -- Same authorized browser session cookie resuming active attempt
        IF p_authorized_attempt_submission_id IS NOT NULL
           AND p_authorized_attempt_submission_id = v_existing.id
           AND v_existing.status = 'in_progress'
           AND COALESCE(v_existing.session_status, 'waiting') NOT IN ('submitted', 'force_submitted', 'expired', 'disqualified') THEN
            IF v_existing.student_profile_id IS NULL THEN
                UPDATE public.examination_submissions
                SET student_profile_id = v_student.id,
                    updated_at = p_started_at
                WHERE id = v_existing.id;
            END IF;
            RETURN jsonb_build_object(
                'ok', true,
                'existing', true,
                'recoveredSecret', false,
                'submissionId', v_existing.id,
                'studentProfileId', v_student.id::text
            );
        END IF;

        -- Same browser retry before rules acknowledgement / tab claim
        IF v_existing.status = 'in_progress'
           AND COALESCE(v_existing.session_status, 'waiting') = 'waiting'
           AND v_existing.active_tab_token IS NULL
           AND v_existing.rules_acknowledged_at IS NULL
           AND p_client_attempt_key IS NOT NULL
           AND length(trim(p_client_attempt_key)) >= 12
           AND v_existing.client_attempt_key = p_client_attempt_key THEN
            UPDATE public.examination_submissions
            SET attempt_secret_hash = p_recovery_attempt_secret_hash,
                student_profile_id = COALESCE(student_profile_id, v_student.id),
                updated_at = p_started_at
            WHERE id = v_existing.id;

            RETURN jsonb_build_object(
                'ok', true,
                'existing', true,
                'recoveredSecret', true,
                'submissionId', v_existing.id,
                'studentProfileId', v_student.id::text
            );
        END IF;

        -- Instructor-authorized cross-device / post-crash attempt recovery
        IF v_existing.recovery_authorized_at IS NOT NULL
           AND v_existing.status = 'in_progress'
           AND COALESCE(v_existing.session_status, 'waiting') NOT IN ('submitted', 'force_submitted', 'expired', 'disqualified', 'suspended') THEN
            UPDATE public.examination_submissions
            SET attempt_secret_hash = p_recovery_attempt_secret_hash,
                recovery_authorized_at = NULL,
                connection_status = 'connected',
                student_profile_id = COALESCE(student_profile_id, v_student.id),
                updated_at = p_started_at
            WHERE id = v_existing.id;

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
                v_existing.id,
                COALESCE(v_existing.session_id, 'sess-' || v_existing.id),
                v_existing.student_reference,
                'student_recovered_attempt',
                'student',
                jsonb_build_object(
                    'enrollmentNumber', v_existing.enrollment_number,
                    'recoveryAuthorizedBy', v_existing.recovery_authorized_by,
                    'recoveredAt', p_started_at
                ),
                p_started_at
            );

            RETURN jsonb_build_object(
                'ok', true,
                'existing', true,
                'recoveredSecret', true,
                'submissionId', v_existing.id,
                'studentProfileId', v_student.id::text
            );
        END IF;

        RETURN jsonb_build_object(
            'ok', false,
            'status', 409,
            'code', 'DUPLICATE_ENROLLMENT',
            'error', 'This enrollment number has already registered an attempt in this examination session. If your browser restarted or you switched computers, ask your instructor to authorize recovery.'
        );
    END IF;

    v_deadline_at := p_started_at + (v_session.duration_minutes::text || ' minutes')::interval;

    BEGIN
        INSERT INTO public.examination_submissions (
            id,
            exam_id,
            exam_session_id,
            student_profile_id,
            student_name,
            student_email,
            student_id,
            enrollment_number,
            student_reference,
            client_attempt_key,
            attempt_secret_hash,
            question_order,
            option_order,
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
            v_student.id,
            v_student.full_name,
            NULL,
            v_trimmed_enrollment,
            v_trimmed_enrollment,
            p_student_reference,
            p_client_attempt_key,
            p_attempt_secret_hash,
            p_question_order,
            p_option_order,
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
                'studentName', v_student.full_name,
                'studentProfileId', v_student.id::text,
                'startedAt', p_started_at,
                'deadlineAt', v_deadline_at,
                'examSessionId', v_session.id,
                'enrollmentNumber', v_trimmed_enrollment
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
                    'error', 'This enrollment number has already registered an attempt in this examination session. If your browser restarted or you switched computers, ask your instructor to authorize recovery.'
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
        'submissionId', p_submission_id,
        'studentProfileId', v_student.id::text
    );
END;
$$;

-- Extend standalone fn_start_submission to optionally store persisted shuffle orders
DROP FUNCTION IF EXISTS public.fn_start_submission(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT
);

CREATE OR REPLACE FUNCTION public.fn_start_submission(
    p_submission_id TEXT,
    p_exam_id TEXT,
    p_student_reference TEXT,
    p_student_name TEXT,
    p_student_email TEXT,
    p_client_attempt_key TEXT,
    p_authorized_attempt_submission_id TEXT,
    p_access_code_hash TEXT,
    p_access_code_salt TEXT,
    p_attempt_secret_hash TEXT,
    p_recovery_attempt_secret_hash TEXT,
    p_started_at TIMESTAMPTZ,
    p_deadline_at TIMESTAMPTZ,
    p_session_id TEXT,
    p_session_status TEXT,
    p_total_marks NUMERIC,
    p_event_id TEXT,
    p_question_order JSONB DEFAULT NULL,
    p_option_order JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_exam public.exams%ROWTYPE;
    v_existing public.examination_submissions%ROWTYPE;
    v_constraint TEXT;
BEGIN
    SELECT * INTO v_exam
    FROM public.exams
    WHERE id = p_exam_id
    FOR SHARE;

    IF NOT FOUND OR v_exam.status <> 'published' THEN
        RETURN jsonb_build_object(
            'ok', false,
            'status', 400,
            'code', 'EXAM_UNAVAILABLE',
            'error', 'Examination is not available for submission.'
        );
    END IF;

    IF p_client_attempt_key IS NOT NULL AND length(trim(p_client_attempt_key)) > 0 THEN
        PERFORM pg_advisory_xact_lock(hashtext(p_exam_id || '::' || p_client_attempt_key));

        SELECT * INTO v_existing
        FROM public.examination_submissions
        WHERE exam_id = p_exam_id
          AND client_attempt_key = p_client_attempt_key
          AND status = 'in_progress'
          AND session_status NOT IN ('submitted', 'force_submitted', 'expired', 'disqualified')
        ORDER BY started_at DESC
        LIMIT 1
        FOR UPDATE;

        IF FOUND THEN
            IF p_authorized_attempt_submission_id IS NOT NULL
               AND p_authorized_attempt_submission_id = v_existing.id THEN
                RETURN jsonb_build_object(
                    'ok', true,
                    'existing', true,
                    'recoveredSecret', false,
                    'submissionId', v_existing.id
                );
            END IF;

            IF v_existing.session_status = 'waiting'
               AND v_existing.active_tab_token IS NULL
               AND v_existing.rules_acknowledged_at IS NULL
               AND length(trim(p_client_attempt_key)) >= 12 THEN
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
                'code', 'ACTIVE_ATTEMPT_EXISTS',
                'error', 'An active examination session already exists for this attempt. Please resume from your original browser session.'
            );
        END IF;
    END IF;

    IF NOT COALESCE(v_exam.access_enabled, true) THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'code', 'EXAM_DISABLED', 'error', 'Entry is currently locked by the instructor.');
    END IF;
    IF v_exam.starts_at IS NOT NULL AND p_started_at < v_exam.starts_at THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'code', 'NOT_STARTED', 'error', 'Examination window has not opened yet.');
    END IF;
    IF v_exam.ends_at IS NOT NULL AND p_started_at > v_exam.ends_at THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'code', 'WINDOW_ENDED', 'error', 'Examination entry window has closed.');
    END IF;

    BEGIN
        INSERT INTO public.examination_submissions (
            id,
            exam_id,
            student_name,
            student_email,
            student_id,
            student_reference,
            client_attempt_key,
            attempt_secret_hash,
            question_order,
            option_order,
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
            p_exam_id,
            p_student_name,
            p_student_email,
            p_student_reference,
            p_student_reference,
            p_client_attempt_key,
            p_attempt_secret_hash,
            p_question_order,
            p_option_order,
            'in_progress',
            'in_progress',
            p_started_at,
            p_deadline_at,
            p_deadline_at,
            p_deadline_at,
            p_session_id,
            p_session_status,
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
            p_exam_id,
            p_submission_id,
            p_session_id,
            p_student_reference,
            'student_entered',
            'student',
            jsonb_build_object(
                'studentName', p_student_name,
                'startedAt', p_started_at,
                'deadlineAt', p_deadline_at
            ),
            p_started_at
        );
    EXCEPTION
        WHEN unique_violation THEN
            GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
            IF v_constraint ILIKE '%client_attempt_key%' THEN
                RETURN jsonb_build_object('ok', false, 'status', 409, 'code', 'CLIENT_ATTEMPT_CONFLICT', 'error', 'Concurrent duplicate attempt detected.');
            END IF;
            RETURN jsonb_build_object('ok', false, 'status', 409, 'code', 'REFERENCE_COLLISION', 'error', 'Student reference collision encountered. Retrying...');
    END;

    RETURN jsonb_build_object(
        'ok', true,
        'existing', false,
        'recoveredSecret', false,
        'submissionId', p_submission_id
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. STRICT EXECUTE PERMISSIONS
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.fn_find_or_create_student_profile(TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_verify_student_identity(UUID, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_authorize_attempt_recovery(TEXT, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_start_session_submission(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT, JSONB, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_start_submission(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT, JSONB, JSONB) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.fn_find_or_create_student_profile(TEXT, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_verify_student_identity(UUID, TEXT, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_authorize_attempt_recovery(TEXT, TEXT, TIMESTAMPTZ, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_start_session_submission(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT, JSONB, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_start_submission(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT, JSONB, JSONB) TO service_role;
