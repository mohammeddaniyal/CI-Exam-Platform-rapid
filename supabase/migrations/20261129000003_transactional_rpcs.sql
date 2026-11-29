-- ============================================================================
-- CODE IMPACT EXAMINATION PLATFORM — TRANSACTIONAL POSTGRESQL RPCs
-- Migration: 20261129000003_transactional_rpcs.sql
-- Order: Run AFTER 20261129000002_production_schema_alignment.sql
--
-- Description:
--   Implements atomic ACID PostgreSQL stored functions (service_role only) for:
--     1. Student submission registration & collision-safe idempotency
--     2. Exam session entry, heartbeats, active-tab claiming & focus events
--     3. Answer autosave with server lock, pause & deadline enforcement
--     4. Atomic submission finalization with answer-freshness guard
--     5. Multi-row global exam pause / resume / extension & config updates
--     6. Individual session interventions, notes & stale heartbeat sweep
--     7. Practical grading, finalization gate, result publish/reopen & audit log
--     8. Distributed atomic rate-limit buckets
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. RATE LIMITING RPCs (Phase 4)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_check_rate_limit(
    p_bucket_key TEXT,
    p_max_attempts INTEGER,
    p_now TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_row public.rate_limit_buckets%ROWTYPE;
    v_retry_seconds INTEGER;
    v_remaining INTEGER;
BEGIN
    SELECT * INTO v_row
    FROM public.rate_limit_buckets
    WHERE bucket_key = p_bucket_key;

    IF NOT FOUND OR p_now > v_row.window_expires_at THEN
        RETURN jsonb_build_object(
            'allowed', true,
            'remainingAttempts', GREATEST(p_max_attempts, 1),
            'retryAfterSeconds', 0
        );
    END IF;

    v_remaining := GREATEST(0, p_max_attempts - v_row.attempts);
    IF v_row.attempts >= p_max_attempts THEN
        v_retry_seconds := GREATEST(
            1,
            CEIL(EXTRACT(EPOCH FROM (v_row.window_expires_at - p_now)))::INTEGER
        );
        RETURN jsonb_build_object(
            'allowed', false,
            'remainingAttempts', 0,
            'retryAfterSeconds', v_retry_seconds
        );
    END IF;

    RETURN jsonb_build_object(
        'allowed', true,
        'remainingAttempts', v_remaining,
        'retryAfterSeconds', 0
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_record_rate_limit_failure(
    p_bucket_key TEXT,
    p_window_ms BIGINT,
    p_now TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_new_expiry TIMESTAMPTZ;
    v_attempts INTEGER;
    v_expires_at TIMESTAMPTZ;
BEGIN
    v_new_expiry := p_now + (GREATEST(p_window_ms, 1000)::NUMERIC / 1000.0) * interval '1 second';

    INSERT INTO public.rate_limit_buckets (bucket_key, attempts, window_expires_at, updated_at)
    VALUES (p_bucket_key, 1, v_new_expiry, p_now)
    ON CONFLICT (bucket_key) DO UPDATE
    SET
        attempts = CASE
            WHEN p_now > public.rate_limit_buckets.window_expires_at THEN 1
            ELSE public.rate_limit_buckets.attempts + 1
        END,
        window_expires_at = CASE
            WHEN p_now > public.rate_limit_buckets.window_expires_at THEN EXCLUDED.window_expires_at
            ELSE public.rate_limit_buckets.window_expires_at
        END,
        updated_at = p_now
    RETURNING attempts, window_expires_at INTO v_attempts, v_expires_at;

    -- Bounded opportunistic cleanup of long-expired buckets
    DELETE FROM public.rate_limit_buckets
    WHERE bucket_key IN (
        SELECT bucket_key
        FROM public.rate_limit_buckets
        WHERE window_expires_at < p_now - interval '1 hour'
        LIMIT 25
    );

    RETURN jsonb_build_object(
        'attempts', v_attempts,
        'windowExpiresAt', v_expires_at
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_clear_rate_limit(p_bucket_key TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    DELETE FROM public.rate_limit_buckets WHERE bucket_key = p_bucket_key;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. STUDENT REGISTRATION & ATTEMPT START (Phase 3A)
-- ----------------------------------------------------------------------------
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
    p_event_id TEXT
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

    -- Serialize concurrent registration retries sharing the same (exam, clientAttemptKey)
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

    -- Availability window validation inside lock
    IF NOT COALESCE(v_exam.access_enabled, true) THEN
        RETURN jsonb_build_object(
            'ok', false,
            'status', 400,
            'code', 'EXAM_DISABLED',
            'error', 'Entry is currently locked by the instructor.'
        );
    END IF;

    IF v_exam.starts_at IS NOT NULL AND p_started_at < v_exam.starts_at THEN
        RETURN jsonb_build_object(
            'ok', false,
            'status', 400,
            'code', 'NOT_STARTED',
            'error', 'Examination window has not opened yet.'
        );
    END IF;

    IF v_exam.ends_at IS NOT NULL AND p_started_at > v_exam.ends_at THEN
        RETURN jsonb_build_object(
            'ok', false,
            'status', 400,
            'code', 'WINDOW_ENDED',
            'error', 'Examination entry window has closed.'
        );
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
            jsonb_build_object('studentName', p_student_name),
            p_started_at
        );
    EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
        RETURN jsonb_build_object(
            'ok', false,
            'status', 409,
            'code', CASE
                WHEN v_constraint ILIKE '%student_reference%' THEN 'REFERENCE_COLLISION'
                WHEN v_constraint ILIKE '%client_attempt%' THEN 'CLIENT_ATTEMPT_CONFLICT'
                ELSE 'UNIQUE_CONFLICT'
            END,
            'constraintName', COALESCE(v_constraint, ''),
            'error', SQLERRM
        );
    END;

    RETURN jsonb_build_object(
        'ok', true,
        'existing', false,
        'submissionId', p_submission_id
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. STUDENT EXAM ENTRY & ACTIVE TAB CLAIM (Phase 3B)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_enter_session(
    p_submission_id TEXT,
    p_tab_id TEXT,
    p_rules_acknowledged BOOLEAN,
    p_fullscreen_active BOOLEAN,
    p_now TIMESTAMPTZ,
    p_event_rules_id TEXT,
    p_event_main_id TEXT,
    p_event_dup_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_exam public.exams%ROWTYPE;
    v_cur_status TEXT;
    v_expected_status TEXT;
    v_target_status TEXT;
    v_deadline TIMESTAMPTZ;
    v_is_same_tab BOOLEAN;
    v_fullscreen_matches BOOLEAN;
    v_rules_ok BOOLEAN;
    v_was_waiting BOOLEAN;
    v_was_disconnected BOOLEAN;
BEGIN
    SELECT * INTO v_sub
    FROM public.examination_submissions
    WHERE id = p_submission_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    SELECT * INTO v_exam
    FROM public.exams
    WHERE id = v_sub.exam_id
    FOR SHARE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination ' || v_sub.exam_id || ' not found.');
    END IF;

    v_cur_status := COALESCE(
        v_sub.session_status,
        CASE WHEN v_sub.status IN ('submitted', 'evaluated') THEN 'submitted' ELSE 'waiting' END
    );

    IF v_cur_status IN ('submitted', 'force_submitted', 'expired', 'disqualified') THEN
        RETURN jsonb_build_object(
            'ok', false,
            'status', CASE WHEN v_cur_status = 'disqualified' THEN 403 ELSE 409 END,
            'error', CASE
                WHEN v_cur_status = 'disqualified' THEN 'This examination attempt has been disqualified by the instructor.'
                ELSE 'This examination session has already ended.'
            END
        );
    END IF;

    -- Auto-expire check
    v_deadline := COALESCE(v_sub.effective_deadline_at, v_sub.deadline_at);
    IF NOT COALESCE(v_exam.is_paused, false)
       AND v_cur_status <> 'suspended'
       AND v_deadline IS NOT NULL
       AND p_now > v_deadline + interval '60 seconds' THEN
        RETURN jsonb_build_object('ok', false, 'needsExpire', true);
    END IF;

    v_expected_status := CASE
        WHEN v_cur_status = 'suspended' THEN 'suspended'
        WHEN COALESCE(v_exam.is_paused, false) THEN 'paused'
        ELSE 'active'
    END;

    v_is_same_tab := (
        (p_tab_id IS NULL AND v_sub.active_tab_token IS NULL)
        OR (p_tab_id IS NOT NULL AND v_sub.active_tab_token = p_tab_id)
    );
    v_fullscreen_matches := (
        p_fullscreen_active IS NULL
        OR COALESCE(v_sub.fullscreen_active, false) = p_fullscreen_active
    );
    v_rules_ok := (NOT COALESCE(p_rules_acknowledged, false) OR v_sub.rules_acknowledged_at IS NOT NULL);

    -- 5-second idempotency fast path
    IF v_cur_status = v_expected_status
       AND v_sub.connection_status = 'connected'
       AND v_is_same_tab
       AND v_fullscreen_matches
       AND v_rules_ok
       AND v_sub.last_heartbeat_at IS NOT NULL
       AND (p_now - v_sub.last_heartbeat_at) < interval '5 seconds' THEN
        RETURN jsonb_build_object('ok', true, 'idempotent', true);
    END IF;

    IF v_sub.active_tab_token IS NOT NULL THEN
        IF p_tab_id IS NULL OR length(trim(p_tab_id)) = 0 THEN
            RETURN jsonb_build_object(
                'ok', false,
                'status', 403,
                'error', 'Active tab token is required to enter an active examination session.'
            );
        END IF;

        IF v_sub.active_tab_token <> p_tab_id THEN
            INSERT INTO public.examination_session_events (
                id, exam_id, submission_id, session_id, student_reference,
                event_type, actor, counted_as_violation, metadata, created_at
            ) VALUES (
                p_event_dup_id, v_exam.id, v_sub.id, COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
                v_sub.student_reference, 'duplicate_tab_detected', 'student', false,
                jsonb_build_object('reason', 'enter_blocked_active_tab_owned'), p_now
            );

            RETURN jsonb_build_object(
                'ok', false,
                'status', 409,
                'error', 'Session is active in another tab. Reclaim session explicitly to continue here.'
            );
        END IF;
    END IF;

    v_was_waiting := (v_cur_status = 'waiting');
    v_was_disconnected := (v_cur_status = 'disconnected');

    IF COALESCE(p_rules_acknowledged, false) AND v_sub.rules_acknowledged_at IS NULL THEN
        INSERT INTO public.examination_session_events (
            id, exam_id, submission_id, session_id, student_reference,
            event_type, actor, metadata, created_at
        ) VALUES (
            p_event_rules_id, v_exam.id, v_sub.id, COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
            v_sub.student_reference, 'rules_acknowledged', 'student', '{}'::jsonb, p_now
        );
    END IF;

    v_target_status := CASE
        WHEN v_cur_status = 'suspended' THEN 'suspended'
        WHEN COALESCE(v_exam.is_paused, false) THEN 'paused'
        ELSE 'active'
    END;

    UPDATE public.examination_submissions
    SET
        rules_acknowledged_at = CASE
            WHEN COALESCE(p_rules_acknowledged, false) AND rules_acknowledged_at IS NULL THEN p_now
            ELSE rules_acknowledged_at
        END,
        active_tab_token = COALESCE(active_tab_token, p_tab_id),
        fullscreen_active = COALESCE(p_fullscreen_active, fullscreen_active),
        session_status = v_target_status,
        connection_status = 'connected',
        last_heartbeat_at = p_now,
        last_activity_at = p_now,
        updated_at = p_now
    WHERE id = v_sub.id;

    IF v_was_waiting THEN
        INSERT INTO public.examination_session_events (
            id, exam_id, submission_id, session_id, student_reference,
            event_type, actor, metadata, created_at
        ) VALUES (
            p_event_main_id, v_exam.id, v_sub.id, COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
            v_sub.student_reference, 'exam_started', 'student',
            jsonb_build_object('fullscreenActive', COALESCE(p_fullscreen_active, v_sub.fullscreen_active, false)),
            p_now
        );
    ELSIF v_was_disconnected THEN
        INSERT INTO public.examination_session_events (
            id, exam_id, submission_id, session_id, student_reference,
            event_type, actor, metadata, created_at
        ) VALUES (
            p_event_main_id, v_exam.id, v_sub.id, COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
            v_sub.student_reference, 'connection_restored', 'student', '{}'::jsonb, p_now
        );
    END IF;

    RETURN jsonb_build_object('ok', true, 'idempotent', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_claim_session_tab(
    p_submission_id TEXT,
    p_tab_id TEXT,
    p_now TIMESTAMPTZ,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_cur_status TEXT;
    v_prev_tab TEXT;
BEGIN
    SELECT * INTO v_sub
    FROM public.examination_submissions
    WHERE id = p_submission_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    v_cur_status := COALESCE(v_sub.session_status, 'waiting');
    IF v_cur_status IN ('submitted', 'force_submitted', 'expired', 'disqualified') THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot reclaim a session that has already ended.');
    END IF;

    v_prev_tab := v_sub.active_tab_token;

    UPDATE public.examination_submissions
    SET
        active_tab_token = p_tab_id,
        last_heartbeat_at = p_now,
        connection_status = 'connected',
        updated_at = p_now
    WHERE id = p_submission_id;

    IF v_prev_tab IS NOT NULL AND v_prev_tab <> p_tab_id THEN
        INSERT INTO public.examination_session_events (
            id, exam_id, submission_id, session_id, student_reference,
            event_type, actor, counted_as_violation, metadata, created_at
        ) VALUES (
            p_event_id, v_sub.exam_id, v_sub.id, COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
            v_sub.student_reference, 'duplicate_tab_detected', 'student', false,
            jsonb_build_object('reason', 'student_claimed_active_tab', 'previousTab', v_prev_tab, 'newTab', p_tab_id),
            p_now
        );
    END IF;

    RETURN jsonb_build_object('ok', true);
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. HEARTBEATS & FOCUS EVENTS (Phase 4)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_record_heartbeat(
    p_submission_id TEXT,
    p_tab_id TEXT,
    p_now TIMESTAMPTZ,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_exam public.exams%ROWTYPE;
    v_cur_status TEXT;
    v_deadline TIMESTAMPTZ;
    v_stale_threshold INTERVAL;
    v_was_disconnected BOOLEAN;
    v_is_initial BOOLEAN;
BEGIN
    SELECT * INTO v_sub
    FROM public.examination_submissions
    WHERE id = p_submission_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    SELECT * INTO v_exam
    FROM public.exams
    WHERE id = v_sub.exam_id
    FOR SHARE;

    v_cur_status := COALESCE(v_sub.session_status, 'waiting');
    v_deadline := COALESCE(v_sub.effective_deadline_at, v_sub.deadline_at);

    IF NOT COALESCE(v_exam.is_paused, false)
       AND v_cur_status NOT IN ('submitted', 'force_submitted', 'expired', 'disqualified', 'suspended', 'paused')
       AND v_deadline IS NOT NULL
       AND p_now > v_deadline + interval '60 seconds' THEN
        RETURN jsonb_build_object('ok', false, 'needsExpire', true);
    END IF;

    IF v_cur_status IN ('submitted', 'force_submitted', 'expired', 'disqualified', 'suspended')
       OR COALESCE(v_exam.is_paused, false) THEN
        RETURN jsonb_build_object('ok', true, 'noOp', true);
    END IF;

    IF v_sub.active_tab_token IS NOT NULL THEN
        IF p_tab_id IS NULL OR length(trim(p_tab_id)) = 0 THEN
            RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Active tab token is required to send a session heartbeat.');
        END IF;
        IF v_sub.active_tab_token <> p_tab_id THEN
            RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Session is active in another tab. Reclaim session to send a session heartbeat.');
        END IF;
    END IF;

    v_stale_threshold := (GREATEST(COALESCE(v_exam.stale_threshold_seconds, 65), 20)) * interval '1 second';
    v_is_initial := (v_sub.last_heartbeat_at IS NULL);
    v_was_disconnected := (
        v_cur_status = 'disconnected'
        OR v_sub.connection_status = 'disconnected'
        OR (v_sub.last_heartbeat_at IS NOT NULL AND (p_now - v_sub.last_heartbeat_at) > v_stale_threshold)
    );

    UPDATE public.examination_submissions
    SET
        session_status = CASE WHEN v_cur_status IN ('waiting', 'disconnected') THEN 'active' ELSE session_status END,
        connection_status = 'connected',
        last_heartbeat_at = p_now,
        active_tab_token = COALESCE(active_tab_token, p_tab_id),
        updated_at = p_now
    WHERE id = p_submission_id;

    IF v_was_disconnected THEN
        INSERT INTO public.examination_session_events (
            id, exam_id, submission_id, session_id, student_reference,
            event_type, actor, metadata, created_at
        ) VALUES (
            p_event_id, v_sub.exam_id, v_sub.id, COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
            v_sub.student_reference, 'connection_restored', 'student', '{}'::jsonb, p_now
        );
    ELSIF v_is_initial THEN
        INSERT INTO public.examination_session_events (
            id, exam_id, submission_id, session_id, student_reference,
            event_type, actor, metadata, created_at
        ) VALUES (
            p_event_id, v_sub.exam_id, v_sub.id, COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
            v_sub.student_reference, 'heartbeat_received', 'student', '{}'::jsonb, p_now
        );
    END IF;

    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_record_focus_event(
    p_submission_id TEXT,
    p_type TEXT,
    p_tab_id TEXT,
    p_incident_id TEXT,
    p_trigger TEXT,
    p_now TIMESTAMPTZ,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_exam public.exams%ROWTYPE;
    v_cur_status TEXT;
    v_deadline TIMESTAMPTZ;
    v_counted BOOLEAN := false;
    v_new_count INTEGER;
    v_max_warnings INTEGER;
    v_focus_enabled BOOLEAN;
    v_violation_policy TEXT;
    v_auto_submit BOOLEAN := false;
    v_flagged BOOLEAN;
BEGIN
    SELECT * INTO v_sub
    FROM public.examination_submissions
    WHERE id = p_submission_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    SELECT * INTO v_exam
    FROM public.exams
    WHERE id = v_sub.exam_id
    FOR SHARE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination ' || v_sub.exam_id || ' not found.');
    END IF;

    v_cur_status := COALESCE(v_sub.session_status, 'waiting');
    v_deadline := COALESCE(v_sub.effective_deadline_at, v_sub.deadline_at);

    IF NOT COALESCE(v_exam.is_paused, false)
       AND v_cur_status NOT IN ('submitted', 'force_submitted', 'expired', 'disqualified', 'suspended', 'paused')
       AND v_deadline IS NOT NULL
       AND p_now > v_deadline + interval '60 seconds' THEN
        RETURN jsonb_build_object('ok', false, 'needsExpire', true);
    END IF;

    IF v_cur_status IN ('submitted', 'force_submitted', 'expired', 'disqualified', 'suspended')
       OR COALESCE(v_exam.is_paused, false) THEN
        RETURN jsonb_build_object('ok', true, 'countedViolation', false, 'autoSubmitRequired', false);
    END IF;

    IF v_sub.active_tab_token IS NOT NULL THEN
        IF p_tab_id IS NULL OR length(trim(p_tab_id)) = 0 THEN
            RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Active tab token is required to record session focus events.');
        END IF;
        IF v_sub.active_tab_token <> p_tab_id THEN
            RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Session is active in another tab. Reclaim session to record session focus events.');
        END IF;
    END IF;

    IF p_type IN ('fullscreen_entered', 'tab_visible', 'navigation_attempt') THEN
        UPDATE public.examination_submissions
        SET
            fullscreen_active = CASE WHEN p_type = 'fullscreen_entered' THEN true ELSE fullscreen_active END,
            last_activity_at = p_now,
            updated_at = p_now
        WHERE id = p_submission_id;

        INSERT INTO public.examination_session_events (
            id, exam_id, submission_id, session_id, student_reference,
            event_type, actor, counted_as_violation, metadata, created_at
        ) VALUES (
            p_event_id, v_exam.id, v_sub.id, COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
            v_sub.student_reference, p_type, 'student', false,
            CASE
                WHEN p_type = 'navigation_attempt' THEN jsonb_build_object(
                    'trigger', COALESCE(p_trigger, 'browser_navigation'),
                    'incidentId', p_incident_id
                )
                ELSE '{}'::jsonb
            END,
            p_now
        );

        RETURN jsonb_build_object('ok', true, 'countedViolation', false, 'autoSubmitRequired', false);
    END IF;

    -- Violation candidate: fullscreen_exited | tab_hidden
    v_counted := NOT (
        (p_incident_id IS NOT NULL AND v_sub.last_violation_incident_key = p_incident_id)
        OR (v_sub.last_violation_at IS NOT NULL AND (p_now - v_sub.last_violation_at) < interval '2500 milliseconds')
    );

    v_max_warnings := COALESCE((v_exam.focus_mode_config->>'maxWarningsBeforeFlag')::INTEGER, 2);
    v_focus_enabled := COALESCE((v_exam.focus_mode_config->>'enabled')::BOOLEAN, true);
    v_violation_policy := COALESCE(v_exam.focus_mode_config->>'violationPolicy', 'warn_and_flag');

    v_new_count := COALESCE(v_sub.violation_count, 0) + CASE WHEN v_counted THEN 1 ELSE 0 END;
    v_flagged := COALESCE(v_sub.flagged_for_review, false) OR (v_counted AND v_new_count >= v_max_warnings);

    IF v_counted AND v_focus_enabled AND v_violation_policy = 'auto_submit_on_second' AND v_new_count >= 2 THEN
        v_auto_submit := true;
    END IF;

    UPDATE public.examination_submissions
    SET
        fullscreen_active = CASE WHEN p_type = 'fullscreen_exited' THEN false ELSE fullscreen_active END,
        violation_count = v_new_count,
        last_violation_at = CASE WHEN v_counted THEN p_now ELSE last_violation_at END,
        last_violation_incident_key = CASE WHEN v_counted AND p_incident_id IS NOT NULL THEN p_incident_id ELSE last_violation_incident_key END,
        flagged_for_review = v_flagged,
        auto_submitted_reason = CASE WHEN v_auto_submit THEN 'violation_policy' ELSE auto_submitted_reason END,
        updated_at = p_now
    WHERE id = p_submission_id;

    INSERT INTO public.examination_session_events (
        id, exam_id, submission_id, session_id, student_reference,
        event_type, actor, counted_as_violation, metadata, created_at
    ) VALUES (
        p_event_id, v_exam.id, v_sub.id, COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
        v_sub.student_reference, p_type, 'student', v_counted,
        jsonb_build_object(
            'violationNumber', v_new_count,
            'deduplicated', NOT v_counted,
            'incidentId', p_incident_id
        ),
        p_now
    );

    RETURN jsonb_build_object(
        'ok', true,
        'countedViolation', v_counted,
        'autoSubmitRequired', v_auto_submit
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. ANSWER SAVING (Phase 3C)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_save_student_answer(
    p_submission_id TEXT,
    p_question_id TEXT,
    p_value JSONB,
    p_marked_for_review BOOLEAN,
    p_tab_id TEXT,
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_exam public.exams%ROWTYPE;
    v_cur_status TEXT;
    v_deadline TIMESTAMPTZ;
BEGIN
    SELECT * INTO v_sub
    FROM public.examination_submissions
    WHERE id = p_submission_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    SELECT * INTO v_exam
    FROM public.exams
    WHERE id = v_sub.exam_id
    FOR SHARE;

    v_cur_status := COALESCE(v_sub.session_status, 'waiting');
    v_deadline := COALESCE(v_sub.effective_deadline_at, v_sub.deadline_at);

    IF NOT COALESCE(v_exam.is_paused, false)
       AND v_cur_status NOT IN ('submitted', 'force_submitted', 'expired', 'disqualified', 'suspended', 'paused')
       AND v_deadline IS NOT NULL
       AND p_now > v_deadline + interval '60 seconds' THEN
        RETURN jsonb_build_object('ok', false, 'needsExpire', true);
    END IF;

    IF v_cur_status = 'disqualified' THEN
        RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Your examination attempt has been disqualified.');
    END IF;
    IF v_cur_status = 'suspended' THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Your examination session is currently suspended by the instructor.');
    END IF;
    IF v_cur_status = 'paused' OR COALESCE(v_exam.is_paused, false) THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Examination is currently paused by the instructor.');
    END IF;
    IF v_sub.status <> 'in_progress' OR v_cur_status IN ('submitted', 'force_submitted', 'expired') THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot update answers for an already submitted examination.');
    END IF;

    IF v_sub.active_tab_token IS NOT NULL THEN
        IF p_tab_id IS NULL OR length(trim(p_tab_id)) = 0 THEN
            RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Active tab token is required to save answers.');
        END IF;
        IF v_sub.active_tab_token <> p_tab_id THEN
            RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Session is active in another tab. Reclaim session to save answers.');
        END IF;
    END IF;

    IF v_deadline IS NOT NULL AND p_now > v_deadline + interval '60 seconds' THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Examination submission deadline has elapsed.');
    END IF;

    INSERT INTO public.student_answers (
        submission_id,
        question_id,
        value,
        marked_for_review,
        created_at,
        updated_at
    ) VALUES (
        p_submission_id,
        p_question_id,
        p_value,
        COALESCE(p_marked_for_review, false),
        p_now,
        p_now
    )
    ON CONFLICT (submission_id, question_id) DO UPDATE
    SET
        value = EXCLUDED.value,
        marked_for_review = COALESCE(p_marked_for_review, false),
        updated_at = p_now;

    UPDATE public.examination_submissions
    SET
        last_activity_at = p_now,
        last_heartbeat_at = p_now,
        connection_status = 'connected',
        session_status = CASE WHEN v_cur_status IN ('waiting', 'disconnected') THEN 'active' ELSE session_status END,
        updated_at = p_now
    WHERE id = p_submission_id;

    RETURN jsonb_build_object('ok', true);
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. ATOMIC FINALIZATION WITH ANSWER-FRESHNESS GUARD (Phase 3D)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_commit_finalized_submission(
    p_submission_id TEXT,
    p_tab_id TEXT,
    p_enforce_tab_ownership BOOLEAN,
    p_reject_if_already_submitted BOOLEAN,
    p_expected_answer_stamp TEXT,
    p_target_session_status TEXT,
    p_event_type TEXT,
    p_actor TEXT,
    p_submitted_at TIMESTAMPTZ,
    p_time_used_seconds INTEGER,
    p_evaluation_status TEXT,
    p_is_pending_review BOOLEAN,
    p_marks_obtained NUMERIC,
    p_auto_marks_obtained NUMERIC,
    p_manual_marks_obtained NUMERIC,
    p_percentage NUMERIC,
    p_passed BOOLEAN,
    p_reason TEXT,
    p_intervention_id TEXT,
    p_intervention_type TEXT,
    p_event_id TEXT,
    p_event_metadata JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_exam public.exams%ROWTYPE;
    v_cur_status TEXT;
    v_current_stamp TEXT;
BEGIN
    SELECT * INTO v_sub
    FROM public.examination_submissions
    WHERE id = p_submission_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    SELECT * INTO v_exam
    FROM public.exams
    WHERE id = v_sub.exam_id
    FOR SHARE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination ' || v_sub.exam_id || ' not found.');
    END IF;

    v_cur_status := COALESCE(v_sub.session_status, 'waiting');

    IF p_enforce_tab_ownership AND v_sub.active_tab_token IS NOT NULL THEN
        IF p_tab_id IS NULL OR length(trim(p_tab_id)) = 0 THEN
            RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Active tab token is required to submit this examination.');
        END IF;
        IF v_sub.active_tab_token <> p_tab_id THEN
            RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Session is active in another tab. Reclaim session to submit this examination.');
        END IF;
    END IF;

    IF v_cur_status = 'disqualified' THEN
        IF p_target_session_status = 'disqualified' THEN
            RETURN jsonb_build_object('ok', true, 'alreadySubmitted', true);
        ELSIF p_intervention_type = 'force_submit' THEN
            RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot force-submit a disqualified attempt.');
        ELSE
            RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'This examination attempt has been disqualified.');
        END IF;
    END IF;

    IF v_sub.status IN ('submitted', 'evaluated')
       OR v_cur_status IN ('submitted', 'force_submitted', 'expired') THEN
        IF p_reject_if_already_submitted THEN
            RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'This examination has already been submitted.');
        END IF;
        RETURN jsonb_build_object('ok', true, 'alreadySubmitted', true);
    END IF;

    -- Student self-submit cannot occur while globally paused or individually suspended
    IF p_actor = 'student' AND p_target_session_status = 'submitted' THEN
        IF v_cur_status = 'paused' OR COALESCE(v_exam.is_paused, false) THEN
            RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot submit while the examination is paused by the instructor.');
        END IF;
        IF v_cur_status = 'suspended' THEN
            RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot submit while your session is suspended by the instructor.');
        END IF;
    END IF;

    -- Answer freshness check under submission row lock: prevents lost updates from simultaneous autosaves
    IF p_expected_answer_stamp IS NOT NULL THEN
        SELECT COALESCE(MAX(updated_at)::TEXT, '') || ':' || COUNT(*)::TEXT
        INTO v_current_stamp
        FROM public.student_answers
        WHERE submission_id = p_submission_id;

        IF v_current_stamp <> p_expected_answer_stamp THEN
            RETURN jsonb_build_object('ok', false, 'staleRetry', true);
        END IF;
    END IF;

    UPDATE public.examination_submissions
    SET
        submitted_at = COALESCE(submitted_at, p_submitted_at),
        status = 'evaluated',
        session_status = p_target_session_status,
        connection_status = 'disconnected',
        last_activity_at = p_submitted_at,
        evaluation_status = p_evaluation_status,
        is_pending_review = p_is_pending_review,
        time_used_seconds = p_time_used_seconds,
        marks_obtained = p_marks_obtained,
        auto_marks_obtained = p_auto_marks_obtained,
        manual_marks_obtained = p_manual_marks_obtained,
        percentage = p_percentage,
        passed = CASE WHEN p_target_session_status = 'disqualified' THEN false ELSE p_passed END,
        paused_at = CASE WHEN p_target_session_status IN ('force_submitted', 'disqualified') THEN NULL ELSE paused_at END,
        force_submitted_reason = CASE WHEN p_target_session_status = 'force_submitted' THEN p_reason ELSE force_submitted_reason END,
        force_submitted_at = CASE WHEN p_target_session_status = 'force_submitted' THEN p_submitted_at ELSE force_submitted_at END,
        force_submitted_by = CASE WHEN p_target_session_status = 'force_submitted' THEN 'instructor' ELSE force_submitted_by END,
        disqualified_reason = CASE WHEN p_target_session_status = 'disqualified' THEN p_reason ELSE disqualified_reason END,
        disqualified_at = CASE WHEN p_target_session_status = 'disqualified' THEN p_submitted_at ELSE disqualified_at END,
        disqualified_by = CASE WHEN p_target_session_status = 'disqualified' THEN 'instructor' ELSE disqualified_by END,
        auto_submitted_reason = CASE WHEN p_event_type = 'auto_submitted_violation' THEN 'violation_policy' ELSE auto_submitted_reason END,
        updated_at = p_submitted_at
    WHERE id = p_submission_id;

    IF p_intervention_id IS NOT NULL AND p_intervention_type IS NOT NULL THEN
        INSERT INTO public.session_interventions (
            id, exam_id, submission_id, intervention_type, actor, instructor_id, reason, created_at
        ) VALUES (
            p_intervention_id, v_exam.id, p_submission_id, p_intervention_type, p_actor, p_actor, COALESCE(p_reason, ''), p_submitted_at
        );
    END IF;

    INSERT INTO public.examination_session_events (
        id, exam_id, submission_id, session_id, student_reference,
        event_type, actor, metadata, created_at
    ) VALUES (
        p_event_id, v_exam.id, p_submission_id, COALESCE(v_sub.session_id, 'sess-' || p_submission_id),
        v_sub.student_reference, p_event_type, p_actor, COALESCE(p_event_metadata, '{}'::jsonb), p_submitted_at
    );

    INSERT INTO public.audit_log (submission_id, action, actor, details, created_at)
    VALUES (
        p_submission_id,
        'finalize',
        p_actor,
        jsonb_build_object(
            'sessionStatus', p_target_session_status,
            'evaluationStatus', p_evaluation_status,
            'marksObtained', p_marks_obtained
        ),
        p_submitted_at
    );

    RETURN jsonb_build_object('ok', true, 'alreadySubmitted', false);
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. GLOBAL EXAM LIVE CONTROLS (Pause, Resume, Global Extend, Close)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_pause_exam(
    p_exam_id TEXT,
    p_reason TEXT,
    p_now TIMESTAMPTZ,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_exam public.exams%ROWTYPE;
    v_sub RECORD;
    v_affected INTEGER := 0;
    v_trimmed_reason TEXT := COALESCE(NULLIF(trim(p_reason), ''), 'Global examination pause');
    v_int_id TEXT;
BEGIN
    SELECT * INTO v_exam FROM public.exams WHERE id = p_exam_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination ' || p_exam_id || ' not found.');
    END IF;

    IF COALESCE(v_exam.is_paused, false) THEN
        RETURN jsonb_build_object('ok', true, 'affectedCount', 0);
    END IF;

    UPDATE public.exams
    SET is_paused = true, paused_at = p_now, updated_at = p_now
    WHERE id = p_exam_id;

    FOR v_sub IN
        SELECT id, session_status, paused_at
        FROM public.examination_submissions
        WHERE exam_id = p_exam_id
          AND COALESCE(session_status, 'waiting') IN ('waiting', 'active', 'disconnected')
        FOR UPDATE
    LOOP
        UPDATE public.examination_submissions
        SET
            session_status = 'paused',
            paused_at = COALESCE(paused_at, p_now),
            updated_at = p_now
        WHERE id = v_sub.id;

        v_int_id := 'int-' || replace(gen_random_uuid()::TEXT, '-', '');
        INSERT INTO public.session_interventions (
            id, exam_id, submission_id, intervention_type, actor, instructor_id, reason, created_at
        ) VALUES (
            v_int_id, p_exam_id, v_sub.id, 'pause_exam', 'instructor', 'instructor', v_trimmed_reason, p_now
        );

        v_affected := v_affected + 1;
    END LOOP;

    INSERT INTO public.examination_session_events (
        id, exam_id, event_type, actor, metadata, created_at
    ) VALUES (
        p_event_id, p_exam_id, 'instructor_paused_exam', 'instructor',
        jsonb_build_object('reason', v_trimmed_reason, 'affectedCount', v_affected),
        p_now
    );

    RETURN jsonb_build_object('ok', true, 'affectedCount', v_affected);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_resume_exam(
    p_exam_id TEXT,
    p_reason TEXT,
    p_now TIMESTAMPTZ,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_exam public.exams%ROWTYPE;
    v_sub RECORD;
    v_affected INTEGER := 0;
    v_trimmed_reason TEXT := COALESCE(NULLIF(trim(p_reason), ''), 'Global examination resume');
    v_pause_delta_ms BIGINT := 0;
    v_policy TEXT;
    v_next_status TEXT;
    v_prev_deadline TIMESTAMPTZ;
    v_next_deadline TIMESTAMPTZ;
    v_has_answers BOOLEAN;
    v_int_id TEXT;
BEGIN
    SELECT * INTO v_exam FROM public.exams WHERE id = p_exam_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination ' || p_exam_id || ' not found.');
    END IF;

    IF NOT COALESCE(v_exam.is_paused, false) THEN
        RETURN jsonb_build_object('ok', true, 'affectedCount', 0);
    END IF;

    v_policy := COALESCE(v_exam.pause_policy, 'freeze_timer');
    IF v_exam.paused_at IS NOT NULL THEN
        v_pause_delta_ms := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (p_now - v_exam.paused_at)) * 1000)::BIGINT);
    END IF;

    UPDATE public.exams
    SET
        is_paused = false,
        paused_at = NULL,
        total_paused_ms = COALESCE(total_paused_ms, 0) + CASE WHEN v_policy = 'freeze_timer' THEN v_pause_delta_ms ELSE 0 END,
        updated_at = p_now
    WHERE id = p_exam_id;

    FOR v_sub IN
        SELECT id, last_heartbeat_at, effective_deadline_at, deadline_at, paused_accumulated_ms
        FROM public.examination_submissions
        WHERE exam_id = p_exam_id
          AND session_status = 'paused'
        FOR UPDATE
    LOOP
        SELECT EXISTS (SELECT 1 FROM public.student_answers WHERE submission_id = v_sub.id) INTO v_has_answers;
        v_next_status := CASE WHEN v_sub.last_heartbeat_at IS NOT NULL OR v_has_answers THEN 'active' ELSE 'waiting' END;

        v_prev_deadline := COALESCE(v_sub.effective_deadline_at, v_sub.deadline_at);
        v_next_deadline := v_prev_deadline;
        IF v_policy = 'freeze_timer' AND v_pause_delta_ms > 0 AND v_prev_deadline IS NOT NULL THEN
            v_next_deadline := v_prev_deadline + (v_pause_delta_ms::NUMERIC / 1000.0) * interval '1 second';
        END IF;

        UPDATE public.examination_submissions
        SET
            session_status = v_next_status,
            paused_at = NULL,
            effective_deadline_at = v_next_deadline,
            deadline_at = v_next_deadline,
            paused_accumulated_ms = COALESCE(paused_accumulated_ms, 0) + CASE WHEN v_policy = 'freeze_timer' THEN v_pause_delta_ms ELSE 0 END,
            last_heartbeat_at = CASE WHEN v_sub.last_heartbeat_at IS NOT NULL THEN p_now ELSE NULL END,
            updated_at = p_now
        WHERE id = v_sub.id;

        v_int_id := 'int-' || replace(gen_random_uuid()::TEXT, '-', '');
        INSERT INTO public.session_interventions (
            id, exam_id, submission_id, intervention_type, actor, instructor_id,
            reason, previous_deadline, new_deadline, created_at
        ) VALUES (
            v_int_id, p_exam_id, v_sub.id, 'resume_exam', 'instructor', 'instructor',
            v_trimmed_reason, v_prev_deadline, v_next_deadline, p_now
        );

        v_affected := v_affected + 1;
    END LOOP;

    INSERT INTO public.examination_session_events (
        id, exam_id, event_type, actor, metadata, created_at
    ) VALUES (
        p_event_id, p_exam_id, 'instructor_resumed_exam', 'instructor',
        jsonb_build_object(
            'reason', v_trimmed_reason,
            'pausePolicy', v_policy,
            'pauseDeltaSeconds', ROUND(v_pause_delta_ms / 1000.0),
            'affectedCount', v_affected
        ),
        p_now
    );

    RETURN jsonb_build_object('ok', true, 'affectedCount', v_affected);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_extend_exam_global(
    p_exam_id TEXT,
    p_additional_minutes INTEGER,
    p_reason TEXT,
    p_now TIMESTAMPTZ,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_exam public.exams%ROWTYPE;
    v_sub RECORD;
    v_affected INTEGER := 0;
    v_trimmed_reason TEXT := COALESCE(NULLIF(trim(p_reason), ''), 'Global time extension granted by instructor');
    v_delta INTERVAL := p_additional_minutes * interval '1 minute';
    v_prev_deadline TIMESTAMPTZ;
    v_new_deadline TIMESTAMPTZ;
    v_int_id TEXT;
BEGIN
    IF p_additional_minutes IS NULL OR p_additional_minutes <= 0 OR p_additional_minutes > 240 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Additional time must be between 1 and 240 minutes.');
    END IF;
    IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'A reason is required when extending examination time.');
    END IF;

    SELECT * INTO v_exam FROM public.exams WHERE id = p_exam_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination ' || p_exam_id || ' not found.');
    END IF;

    UPDATE public.exams
    SET
        duration_minutes = duration_minutes + p_additional_minutes,
        global_extension_minutes = COALESCE(global_extension_minutes, 0) + p_additional_minutes,
        updated_at = p_now
    WHERE id = p_exam_id;

    FOR v_sub IN
        SELECT id, effective_deadline_at, deadline_at
        FROM public.examination_submissions
        WHERE exam_id = p_exam_id
          AND COALESCE(session_status, 'waiting') NOT IN ('submitted', 'force_submitted', 'expired', 'disqualified')
        FOR UPDATE
    LOOP
        v_prev_deadline := COALESCE(v_sub.effective_deadline_at, v_sub.deadline_at);
        v_new_deadline := v_prev_deadline + v_delta;

        UPDATE public.examination_submissions
        SET
            effective_deadline_at = v_new_deadline,
            deadline_at = v_new_deadline,
            updated_at = p_now
        WHERE id = v_sub.id;

        v_int_id := 'int-' || replace(gen_random_uuid()::TEXT, '-', '');
        INSERT INTO public.session_interventions (
            id, exam_id, submission_id, intervention_type, actor, instructor_id,
            reason, additional_minutes, previous_deadline, new_deadline, created_at
        ) VALUES (
            v_int_id, p_exam_id, v_sub.id, 'global_extend_time', 'instructor', 'instructor',
            v_trimmed_reason, p_additional_minutes, v_prev_deadline, v_new_deadline, p_now
        );

        v_affected := v_affected + 1;
    END LOOP;

    INSERT INTO public.examination_session_events (
        id, exam_id, event_type, actor, metadata, created_at
    ) VALUES (
        p_event_id, p_exam_id, 'instructor_extended_time', 'instructor',
        jsonb_build_object(
            'scope', 'global',
            'additionalMinutes', p_additional_minutes,
            'reason', v_trimmed_reason,
            'affectedCount', v_affected
        ),
        p_now
    );

    RETURN jsonb_build_object('ok', true, 'affectedCount', v_affected);
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. INDIVIDUAL SESSION CONTROLS & STALE HEARTBEAT SWEEP
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_extend_session_time(
    p_submission_id TEXT,
    p_additional_minutes INTEGER,
    p_reason TEXT,
    p_now TIMESTAMPTZ,
    p_int_id TEXT,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_cur_status TEXT;
    v_prev_deadline TIMESTAMPTZ;
    v_new_deadline TIMESTAMPTZ;
    v_trimmed_reason TEXT := COALESCE(trim(p_reason), '');
BEGIN
    IF p_additional_minutes IS NULL OR p_additional_minutes <= 0 OR p_additional_minutes > 240 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Additional time must be between 1 and 240 minutes.');
    END IF;
    IF length(v_trimmed_reason) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'A reason is required to extend individual time.');
    END IF;

    SELECT * INTO v_sub FROM public.examination_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    v_cur_status := COALESCE(v_sub.session_status, 'waiting');
    IF v_cur_status IN ('submitted', 'force_submitted', 'expired', 'disqualified') THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot extend time for a ' || v_cur_status || ' attempt.');
    END IF;

    v_prev_deadline := COALESCE(v_sub.effective_deadline_at, v_sub.deadline_at);
    v_new_deadline := v_prev_deadline + (p_additional_minutes * interval '1 minute');

    UPDATE public.examination_submissions
    SET effective_deadline_at = v_new_deadline, deadline_at = v_new_deadline, updated_at = p_now
    WHERE id = p_submission_id;

    INSERT INTO public.session_interventions (
        id, exam_id, submission_id, intervention_type, actor, instructor_id,
        reason, additional_minutes, previous_deadline, new_deadline, created_at
    ) VALUES (
        p_int_id, v_sub.exam_id, p_submission_id, 'extend_time', 'instructor', 'instructor',
        v_trimmed_reason, p_additional_minutes, v_prev_deadline, v_new_deadline, p_now
    );

    INSERT INTO public.examination_session_events (
        id, exam_id, submission_id, session_id, student_reference,
        event_type, actor, metadata, created_at
    ) VALUES (
        p_event_id, v_sub.exam_id, p_submission_id, COALESCE(v_sub.session_id, 'sess-' || p_submission_id),
        v_sub.student_reference, 'instructor_extended_time', 'instructor',
        jsonb_build_object(
            'scope', 'individual',
            'additionalMinutes', p_additional_minutes,
            'previousDeadline', v_prev_deadline,
            'newDeadline', v_new_deadline,
            'reason', v_trimmed_reason
        ),
        p_now
    );

    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_suspend_session(
    p_submission_id TEXT,
    p_reason TEXT,
    p_now TIMESTAMPTZ,
    p_int_id TEXT,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_cur_status TEXT;
    v_trimmed_reason TEXT := COALESCE(trim(p_reason), '');
BEGIN
    IF length(v_trimmed_reason) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'A reason is required when suspending a student session.');
    END IF;

    SELECT * INTO v_sub FROM public.examination_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    v_cur_status := COALESCE(v_sub.session_status, 'waiting');
    IF v_cur_status NOT IN ('waiting', 'active', 'paused', 'disconnected', 'suspended') THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Invalid session transition for suspend student session: ' || v_cur_status || ' -> suspended');
    END IF;

    UPDATE public.examination_submissions
    SET
        session_status = 'suspended',
        suspension_reason = v_trimmed_reason,
        paused_at = COALESCE(paused_at, p_now),
        updated_at = p_now
    WHERE id = p_submission_id;

    INSERT INTO public.session_interventions (
        id, exam_id, submission_id, intervention_type, actor, instructor_id, reason, created_at
    ) VALUES (
        p_int_id, v_sub.exam_id, p_submission_id, 'suspend', 'instructor', 'instructor', v_trimmed_reason, p_now
    );

    INSERT INTO public.examination_session_events (
        id, exam_id, submission_id, session_id, student_reference,
        event_type, actor, metadata, created_at
    ) VALUES (
        p_event_id, v_sub.exam_id, p_submission_id, COALESCE(v_sub.session_id, 'sess-' || p_submission_id),
        v_sub.student_reference, 'instructor_suspended_session', 'instructor',
        jsonb_build_object('reason', v_trimmed_reason),
        p_now
    );

    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_resume_session(
    p_submission_id TEXT,
    p_reason TEXT,
    p_now TIMESTAMPTZ,
    p_int_id TEXT,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_exam public.exams%ROWTYPE;
    v_cur_status TEXT;
    v_prev_deadline TIMESTAMPTZ;
    v_new_deadline TIMESTAMPTZ;
    v_pause_delta_ms BIGINT := 0;
    v_trimmed_reason TEXT := COALESCE(NULLIF(trim(p_reason), ''), 'Resumed by instructor');
BEGIN
    SELECT * INTO v_sub FROM public.examination_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    v_cur_status := COALESCE(v_sub.session_status, 'waiting');
    IF v_cur_status IN ('submitted', 'force_submitted', 'expired', 'disqualified') THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot resume an attempt with status "' || v_cur_status || '".');
    END IF;
    IF v_cur_status NOT IN ('suspended', 'paused', 'disconnected') THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Session is already ' || v_cur_status || ' and cannot be resumed from that state.');
    END IF;

    SELECT * INTO v_exam FROM public.exams WHERE id = v_sub.exam_id FOR SHARE;
    IF COALESCE(v_exam.is_paused, false) THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot resume an individual session while the examination is paused globally.');
    END IF;

    v_prev_deadline := COALESCE(v_sub.effective_deadline_at, v_sub.deadline_at);
    v_new_deadline := v_prev_deadline;
    IF v_cur_status = 'suspended' AND v_sub.paused_at IS NOT NULL THEN
        v_pause_delta_ms := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (p_now - v_sub.paused_at)) * 1000)::BIGINT);
        v_new_deadline := v_prev_deadline + (v_pause_delta_ms::NUMERIC / 1000.0) * interval '1 second';
    END IF;

    UPDATE public.examination_submissions
    SET
        session_status = 'active',
        paused_at = NULL,
        suspension_reason = NULL,
        effective_deadline_at = v_new_deadline,
        deadline_at = v_new_deadline,
        paused_accumulated_ms = COALESCE(paused_accumulated_ms, 0) + v_pause_delta_ms,
        connection_status = 'connected',
        last_heartbeat_at = p_now,
        updated_at = p_now
    WHERE id = p_submission_id;

    INSERT INTO public.session_interventions (
        id, exam_id, submission_id, intervention_type, actor, instructor_id,
        previous_deadline, new_deadline, reason, created_at
    ) VALUES (
        p_int_id, v_sub.exam_id, p_submission_id, 'resume_session', 'instructor', 'instructor',
        v_prev_deadline, v_new_deadline, v_trimmed_reason, p_now
    );

    INSERT INTO public.examination_session_events (
        id, exam_id, submission_id, session_id, student_reference,
        event_type, actor, metadata, created_at
    ) VALUES (
        p_event_id, v_sub.exam_id, p_submission_id, COALESCE(v_sub.session_id, 'sess-' || p_submission_id),
        v_sub.student_reference, 'instructor_resumed_session', 'instructor',
        jsonb_build_object('reason', v_trimmed_reason, 'previousDeadline', v_prev_deadline, 'newDeadline', v_new_deadline),
        p_now
    );

    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_add_session_note(
    p_submission_id TEXT,
    p_note_id TEXT,
    p_note_text TEXT,
    p_now TIMESTAMPTZ,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_trimmed TEXT := COALESCE(trim(p_note_text), '');
BEGIN
    IF length(v_trimmed) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Note text cannot be empty.');
    END IF;

    SELECT * INTO v_sub FROM public.examination_submissions WHERE id = p_submission_id FOR SHARE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    INSERT INTO public.instructor_session_notes (id, submission_id, note_text, instructor_id, created_at)
    VALUES (p_note_id, p_submission_id, v_trimmed, 'instructor', p_now);

    INSERT INTO public.examination_session_events (
        id, exam_id, submission_id, session_id, student_reference,
        event_type, actor, metadata, created_at
    ) VALUES (
        p_event_id, v_sub.exam_id, p_submission_id, COALESCE(v_sub.session_id, 'sess-' || p_submission_id),
        v_sub.student_reference, 'instructor_added_note', 'instructor',
        jsonb_build_object('noteId', p_note_id),
        p_now
    );

    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_sweep_stale_sessions(
    p_exam_id TEXT,
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_exam public.exams%ROWTYPE;
    v_threshold INTERVAL;
    v_sub RECORD;
    v_marked INTEGER := 0;
BEGIN
    SELECT * INTO v_exam FROM public.exams WHERE id = p_exam_id;
    IF NOT FOUND OR COALESCE(v_exam.is_paused, false) THEN
        RETURN jsonb_build_object('markedDisconnected', 0);
    END IF;

    v_threshold := GREATEST(COALESCE(v_exam.stale_threshold_seconds, 65), 20) * interval '1 second';

    FOR v_sub IN
        UPDATE public.examination_submissions
        SET
            session_status = 'disconnected',
            connection_status = 'disconnected',
            updated_at = p_now
        WHERE exam_id = p_exam_id
          AND session_status = 'active'
          AND last_heartbeat_at IS NOT NULL
          AND (p_now - last_heartbeat_at) > v_threshold
        RETURNING id, session_id, student_reference, last_heartbeat_at
    LOOP
        INSERT INTO public.examination_session_events (
            id, exam_id, submission_id, session_id, student_reference,
            event_type, actor, metadata, created_at
        ) VALUES (
            'evt-' || replace(gen_random_uuid()::TEXT, '-', ''),
            p_exam_id,
            v_sub.id,
            COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
            v_sub.student_reference,
            'connection_lost',
            'system',
            jsonb_build_object('lastHeartbeatAt', v_sub.last_heartbeat_at),
            p_now
        );
        v_marked := v_marked + 1;
    END LOOP;

    RETURN jsonb_build_object('markedDisconnected', v_marked);
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. PRACTICAL GRADING, PUBLICATION GATE & CREDENTIAL REGENERATION (Phase 3E)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_grade_practical_and_update_totals(
    p_submission_id TEXT,
    p_question_id TEXT,
    p_criteria_marks JSONB,
    p_marks_awarded NUMERIC,
    p_max_marks NUMERIC,
    p_feedback TEXT,
    p_now TIMESTAMPTZ,
    p_marks_obtained NUMERIC,
    p_auto_marks_obtained NUMERIC,
    p_manual_marks_obtained NUMERIC,
    p_percentage NUMERIC,
    p_passed BOOLEAN,
    p_evaluation_status TEXT,
    p_is_pending_review BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
BEGIN
    SELECT * INTO v_sub FROM public.examination_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    INSERT INTO public.practical_grades (
        submission_id, question_id, criteria_marks, marks_awarded, max_marks, feedback, graded_by, graded_at
    ) VALUES (
        p_submission_id, p_question_id, COALESCE(p_criteria_marks, '{}'::jsonb), p_marks_awarded, p_max_marks, p_feedback, 'instructor', p_now
    )
    ON CONFLICT (submission_id, question_id) DO UPDATE
    SET
        criteria_marks = EXCLUDED.criteria_marks,
        marks_awarded = EXCLUDED.marks_awarded,
        max_marks = EXCLUDED.max_marks,
        feedback = EXCLUDED.feedback,
        graded_by = 'instructor',
        graded_at = p_now;

    UPDATE public.examination_submissions
    SET
        marks_obtained = p_marks_obtained,
        auto_marks_obtained = p_auto_marks_obtained,
        manual_marks_obtained = p_manual_marks_obtained,
        percentage = p_percentage,
        passed = p_passed,
        evaluation_status = p_evaluation_status,
        is_pending_review = p_is_pending_review,
        updated_at = p_now
    WHERE id = p_submission_id;

    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_finalize_grading(
    p_submission_id TEXT,
    p_required_practical_ids TEXT[],
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_unreviewed_count INTEGER := 0;
BEGIN
    SELECT * INTO v_sub FROM public.examination_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    IF p_required_practical_ids IS NOT NULL AND array_length(p_required_practical_ids, 1) > 0 THEN
        SELECT COUNT(*) INTO v_unreviewed_count
        FROM unnest(p_required_practical_ids) AS req(q_id)
        WHERE NOT EXISTS (
            SELECT 1 FROM public.practical_grades pg
            WHERE pg.submission_id = p_submission_id AND pg.question_id = req.q_id
        );
    END IF;

    IF v_unreviewed_count > 0 THEN
        RETURN jsonb_build_object(
            'ok', false,
            'status', 400,
            'error', 'Cannot finalize evaluation. ' || v_unreviewed_count || ' practical challenge(s) remain unreviewed.'
        );
    END IF;

    UPDATE public.examination_submissions
    SET
        evaluation_status = 'ready_to_publish',
        is_pending_review = false,
        finalized_at = p_now,
        updated_at = p_now
    WHERE id = p_submission_id;

    INSERT INTO public.audit_log (submission_id, action, actor, details, created_at)
    VALUES (p_submission_id, 'finalize_grading', 'instructor', '{}'::jsonb, p_now);

    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_publish_result(
    p_submission_id TEXT,
    p_has_practicals BOOLEAN,
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_next_version INTEGER;
BEGIN
    SELECT * INTO v_sub FROM public.examination_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    IF v_sub.session_status = 'disqualified' THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot publish a standard scorecard for a disqualified examination attempt.');
    END IF;

    IF COALESCE(v_sub.is_pending_review, false) THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Cannot publish result while practical questions are pending review.');
    END IF;

    IF p_has_practicals
       AND v_sub.evaluation_status NOT IN ('ready_to_publish', 'published', 'finalized') THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Practical evaluation must be finalized before publishing.');
    END IF;

    v_next_version := COALESCE(NULLIF(v_sub.result_version, 0), 1);

    UPDATE public.examination_submissions
    SET
        evaluation_status = 'published',
        published_at = p_now,
        result_version = v_next_version,
        updated_at = p_now
    WHERE id = p_submission_id;

    INSERT INTO public.audit_log (submission_id, action, actor, details, created_at)
    VALUES (
        p_submission_id,
        'publish',
        'instructor',
        jsonb_build_object('resultVersion', v_next_version),
        p_now
    );

    RETURN jsonb_build_object('ok', true, 'resultVersion', v_next_version);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_reopen_result(
    p_submission_id TEXT,
    p_reason TEXT,
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_next_version INTEGER;
BEGIN
    SELECT * INTO v_sub FROM public.examination_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    v_next_version := COALESCE(NULLIF(v_sub.result_version, 0), 1) + 1;

    UPDATE public.examination_submissions
    SET
        evaluation_status = 'under_review',
        result_version = v_next_version,
        updated_at = p_now
    WHERE id = p_submission_id;

    INSERT INTO public.audit_log (submission_id, action, actor, details, created_at)
    VALUES (
        p_submission_id,
        'reopen',
        'instructor',
        jsonb_build_object('resultVersion', v_next_version, 'reason', p_reason),
        p_now
    );

    RETURN jsonb_build_object('ok', true, 'resultVersion', v_next_version);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_regenerate_access_code(
    p_submission_id TEXT,
    p_new_hash TEXT,
    p_new_salt TEXT,
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
BEGIN
    SELECT * INTO v_sub FROM public.examination_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    UPDATE public.result_access_credentials
    SET
        access_code_hash = p_new_hash,
        access_code_salt = p_new_salt,
        failed_attempts = 0,
        last_failed_at = NULL,
        regenerated_at = p_now,
        updated_at = p_now
    WHERE submission_id = p_submission_id;

    INSERT INTO public.audit_log (submission_id, action, actor, details, created_at)
    VALUES (p_submission_id, 'regenerate_access_code', 'instructor', '{}'::jsonb, p_now);

    RETURN jsonb_build_object('ok', true);
END;
$$;

-- Restrict RPC execution strictly to backend service_role
REVOKE ALL ON FUNCTION public.fn_check_rate_limit(TEXT, INTEGER, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_check_rate_limit(TEXT, INTEGER, TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.fn_record_rate_limit_failure(TEXT, BIGINT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_record_rate_limit_failure(TEXT, BIGINT, TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.fn_clear_rate_limit(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_clear_rate_limit(TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_start_submission(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_start_submission(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, NUMERIC, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_enter_session(TEXT, TEXT, BOOLEAN, BOOLEAN, TIMESTAMPTZ, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_enter_session(TEXT, TEXT, BOOLEAN, BOOLEAN, TIMESTAMPTZ, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_claim_session_tab(TEXT, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_claim_session_tab(TEXT, TEXT, TIMESTAMPTZ, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_record_heartbeat(TEXT, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_record_heartbeat(TEXT, TEXT, TIMESTAMPTZ, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_record_focus_event(TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_record_focus_event(TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_save_student_answer(TEXT, TEXT, JSONB, BOOLEAN, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_save_student_answer(TEXT, TEXT, JSONB, BOOLEAN, TEXT, TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.fn_commit_finalized_submission(TEXT, TEXT, BOOLEAN, BOOLEAN, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER, TEXT, BOOLEAN, NUMERIC, NUMERIC, NUMERIC, NUMERIC, BOOLEAN, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_commit_finalized_submission(TEXT, TEXT, BOOLEAN, BOOLEAN, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER, TEXT, BOOLEAN, NUMERIC, NUMERIC, NUMERIC, NUMERIC, BOOLEAN, TEXT, TEXT, TEXT, TEXT, JSONB) TO service_role;

REVOKE ALL ON FUNCTION public.fn_pause_exam(TEXT, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_pause_exam(TEXT, TEXT, TIMESTAMPTZ, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_resume_exam(TEXT, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_resume_exam(TEXT, TEXT, TIMESTAMPTZ, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_extend_exam_global(TEXT, INTEGER, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_extend_exam_global(TEXT, INTEGER, TEXT, TIMESTAMPTZ, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_extend_session_time(TEXT, INTEGER, TEXT, TIMESTAMPTZ, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_extend_session_time(TEXT, INTEGER, TEXT, TIMESTAMPTZ, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_suspend_session(TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_suspend_session(TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_resume_session(TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_resume_session(TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_add_session_note(TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_add_session_note(TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fn_sweep_stale_sessions(TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_sweep_stale_sessions(TEXT, TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.fn_grade_practical_and_update_totals(TEXT, TEXT, JSONB, NUMERIC, NUMERIC, TEXT, TIMESTAMPTZ, NUMERIC, NUMERIC, NUMERIC, NUMERIC, BOOLEAN, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_grade_practical_and_update_totals(TEXT, TEXT, JSONB, NUMERIC, NUMERIC, TEXT, TIMESTAMPTZ, NUMERIC, NUMERIC, NUMERIC, NUMERIC, BOOLEAN, TEXT, BOOLEAN) TO service_role;

REVOKE ALL ON FUNCTION public.fn_finalize_grading(TEXT, TEXT[], TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_finalize_grading(TEXT, TEXT[], TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.fn_publish_result(TEXT, BOOLEAN, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_publish_result(TEXT, BOOLEAN, TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.fn_reopen_result(TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_reopen_result(TEXT, TEXT, TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.fn_regenerate_access_code(TEXT, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_regenerate_access_code(TEXT, TEXT, TEXT, TIMESTAMPTZ) TO service_role;

-- ----------------------------------------------------------------------------
-- 10. ATOMIC EXAM DEFINITION UPSERT, PUBLISH & CLOSE
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_upsert_exam_definition(
    p_exam JSONB,
    p_sections JSONB,
    p_links JSONB,
    p_require_structural_lock_check BOOLEAN DEFAULT false,
    p_confirm_structural_change BOOLEAN DEFAULT false,
    p_structural_reason TEXT DEFAULT NULL,
    p_event JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_exam_id TEXT := p_exam->>'id';
    v_existing public.exams%ROWTYPE;
    v_has_attempts BOOLEAN := false;
    v_sec JSONB;
    v_lnk JSONB;
    v_keep_sec_ids TEXT[] := ARRAY[]::TEXT[];
BEGIN
    IF p_require_structural_lock_check THEN
        SELECT * INTO v_existing FROM public.exams WHERE id = v_exam_id FOR UPDATE;
        IF NOT FOUND THEN
            RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination ' || v_exam_id || ' not found.');
        END IF;

        IF p_sections IS NOT NULL THEN
            SELECT EXISTS (SELECT 1 FROM public.examination_submissions WHERE exam_id = v_exam_id) INTO v_has_attempts;
            IF v_has_attempts AND (
                NOT COALESCE(v_existing.is_paused, false)
                OR NOT COALESCE(p_confirm_structural_change, false)
                OR length(trim(COALESCE(p_structural_reason, ''))) = 0
            ) THEN
                RETURN jsonb_build_object(
                    'ok', false,
                    'status', 409,
                    'error', 'Structural edits (questions, options, marks, sections) are locked after students start. Pause the examination globally and provide explicit confirmation and reason.'
                );
            END IF;
        END IF;
    END IF;

    INSERT INTO public.exams (
        id, title, description, instructions, duration_minutes, total_marks,
        passing_percentage, allow_partial_credit, status, published_at, closed_at,
        access_enabled, starts_at, ends_at, is_paused, paused_at, total_paused_ms,
        pause_policy, global_extension_minutes, heartbeat_interval_seconds, stale_threshold_seconds,
        focus_mode_config, created_at, updated_at
    ) VALUES (
        v_exam_id,
        p_exam->>'title',
        p_exam->>'description',
        p_exam->>'instructions',
        (p_exam->>'durationMinutes')::INTEGER,
        (p_exam->>'totalMarks')::NUMERIC,
        COALESCE((p_exam->>'passingPercentage')::NUMERIC, 60.00),
        COALESCE((p_exam->>'allowPartialCredit')::BOOLEAN, false),
        p_exam->>'status',
        (p_exam->>'publishedAt')::TIMESTAMPTZ,
        (p_exam->>'closedAt')::TIMESTAMPTZ,
        COALESCE((p_exam->>'accessEnabled')::BOOLEAN, true),
        (p_exam->>'startsAt')::TIMESTAMPTZ,
        (p_exam->>'endsAt')::TIMESTAMPTZ,
        COALESCE((p_exam->>'isPaused')::BOOLEAN, false),
        (p_exam->>'pausedAt')::TIMESTAMPTZ,
        COALESCE((p_exam->>'totalPausedMs')::BIGINT, 0),
        COALESCE(p_exam->>'pausePolicy', 'freeze_timer'),
        COALESCE((p_exam->>'globalExtensionMinutes')::INTEGER, 0),
        COALESCE((p_exam->>'heartbeatIntervalSeconds')::INTEGER, 25),
        COALESCE((p_exam->>'staleThresholdSeconds')::INTEGER, 65),
        COALESCE(p_exam->'focusMode', '{"enabled":true,"requireFullscreen":true,"violationPolicy":"warn_and_flag","allowReentry":true,"maxWarningsBeforeFlag":2}'::jsonb),
        COALESCE((p_exam->>'createdAt')::TIMESTAMPTZ, timezone('utc'::text, now())),
        COALESCE((p_exam->>'updatedAt')::TIMESTAMPTZ, timezone('utc'::text, now()))
    )
    ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        description = EXCLUDED.description,
        instructions = EXCLUDED.instructions,
        duration_minutes = EXCLUDED.duration_minutes,
        total_marks = EXCLUDED.total_marks,
        passing_percentage = EXCLUDED.passing_percentage,
        allow_partial_credit = EXCLUDED.allow_partial_credit,
        status = EXCLUDED.status,
        published_at = EXCLUDED.published_at,
        closed_at = EXCLUDED.closed_at,
        access_enabled = EXCLUDED.access_enabled,
        starts_at = EXCLUDED.starts_at,
        ends_at = EXCLUDED.ends_at,
        pause_policy = EXCLUDED.pause_policy,
        heartbeat_interval_seconds = EXCLUDED.heartbeat_interval_seconds,
        stale_threshold_seconds = EXCLUDED.stale_threshold_seconds,
        focus_mode_config = EXCLUDED.focus_mode_config,
        updated_at = EXCLUDED.updated_at;

    IF p_sections IS NOT NULL THEN
        DELETE FROM public.exam_section_questions WHERE exam_id = v_exam_id;

        FOR v_sec IN SELECT * FROM jsonb_array_elements(p_sections)
        LOOP
            v_keep_sec_ids := array_append(v_keep_sec_ids, v_sec->>'dbSectionId');
            INSERT INTO public.exam_sections (
                id, exam_id, section_key, title, description, instructions,
                order_num, questions_count, marks_available
            ) VALUES (
                v_sec->>'dbSectionId',
                v_exam_id,
                v_sec->>'sectionKey',
                v_sec->>'title',
                v_sec->>'description',
                v_sec->>'instructions',
                (v_sec->>'order')::INTEGER,
                COALESCE((v_sec->>'questionsCount')::INTEGER, 0),
                COALESCE((v_sec->>'marks')::NUMERIC, 0.00)
            )
            ON CONFLICT (id) DO UPDATE SET
                section_key = EXCLUDED.section_key,
                title = EXCLUDED.title,
                description = EXCLUDED.description,
                instructions = EXCLUDED.instructions,
                order_num = EXCLUDED.order_num,
                questions_count = EXCLUDED.questions_count,
                marks_available = EXCLUDED.marks_available;
        END LOOP;

        DELETE FROM public.exam_sections
        WHERE exam_id = v_exam_id
          AND NOT (id = ANY(v_keep_sec_ids));

        IF p_links IS NOT NULL THEN
            FOR v_lnk IN SELECT * FROM jsonb_array_elements(p_links)
            LOOP
                INSERT INTO public.exam_section_questions (
                    exam_id, db_section_id, question_id, order_num
                ) VALUES (
                    v_exam_id,
                    v_lnk->>'dbSectionId',
                    v_lnk->>'questionId',
                    (v_lnk->>'orderNum')::INTEGER
                )
                ON CONFLICT (exam_id, db_section_id, question_id) DO UPDATE SET
                    order_num = EXCLUDED.order_num;
            END LOOP;
        END IF;
    END IF;

    IF p_event IS NOT NULL THEN
        INSERT INTO public.examination_session_events (
            id, exam_id, event_type, actor, metadata, created_at
        ) VALUES (
            p_event->>'id',
            v_exam_id,
            p_event->>'type',
            COALESCE(p_event->>'actor', 'instructor'),
            COALESCE(p_event->'metadata', '{}'::jsonb),
            COALESCE((p_event->>'timestamp')::TIMESTAMPTZ, timezone('utc'::text, now()))
        );
    END IF;

    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_publish_exam(p_exam_id TEXT, p_now TIMESTAMPTZ)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_exam public.exams%ROWTYPE;
    v_q_count INTEGER;
BEGIN
    SELECT * INTO v_exam FROM public.exams WHERE id = p_exam_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination ' || p_exam_id || ' not found.');
    END IF;

    SELECT COUNT(*) INTO v_q_count FROM public.exam_section_questions WHERE exam_id = p_exam_id;
    IF v_q_count = 0 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Cannot publish an examination with no questions.');
    END IF;

    UPDATE public.exams
    SET
        status = 'published',
        access_enabled = COALESCE(access_enabled, true),
        published_at = p_now,
        updated_at = p_now
    WHERE id = p_exam_id;

    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_close_exam(
    p_exam_id TEXT,
    p_reason TEXT,
    p_now TIMESTAMPTZ,
    p_event_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_exam public.exams%ROWTYPE;
BEGIN
    SELECT * INTO v_exam FROM public.exams WHERE id = p_exam_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Examination ' || p_exam_id || ' not found.');
    END IF;

    UPDATE public.exams
    SET
        status = 'closed',
        access_enabled = false,
        closed_at = p_now,
        updated_at = p_now
    WHERE id = p_exam_id;

    INSERT INTO public.examination_session_events (
        id, exam_id, event_type, actor, metadata, created_at
    ) VALUES (
        p_event_id,
        p_exam_id,
        'instructor_updated_exam_config',
        'instructor',
        jsonb_build_object('status', 'closed', 'accessEnabled', false, 'reason', COALESCE(p_reason, 'Examination closed by instructor')),
        p_now
    );

    RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.fn_upsert_exam_definition(JSONB, JSONB, JSONB, BOOLEAN, BOOLEAN, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_upsert_exam_definition(JSONB, JSONB, JSONB, BOOLEAN, BOOLEAN, TEXT, JSONB) TO service_role;

REVOKE ALL ON FUNCTION public.fn_publish_exam(TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_publish_exam(TEXT, TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.fn_close_exam(TEXT, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_close_exam(TEXT, TEXT, TIMESTAMPTZ, TEXT) TO service_role;

