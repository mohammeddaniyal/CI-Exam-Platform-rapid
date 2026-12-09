-- ============================================================================
-- CODE IMPACT EXAMINATION PLATFORM — OVERALL INSTRUCTOR FEEDBACK & FOCUS TRIGGER METADATA
-- Migration: 20261209000002_overall_feedback_and_focus_triggers.sql
-- Order: Run AFTER 20261209000001_bca_ai_domain_support.sql
--
-- Description:
--   1. Adds nullable overall_feedback, overall_feedback_updated_at, and
--      overall_feedback_by columns onto public.examination_submissions without
--      touching historical BBA or V1 submissions.
--   2. Adds fn_save_overall_feedback RPC updating ONLY overall feedback metadata
--      without altering marks, practical grades, evaluation status, or result version.
--   3. Enhances fn_record_focus_event metadata to retain trigger details cleanly
--      across focus/visibility/fullscreen events without changing violation policies.
-- ============================================================================

ALTER TABLE public.examination_submissions
    ADD COLUMN IF NOT EXISTS overall_feedback TEXT,
    ADD COLUMN IF NOT EXISTS overall_feedback_updated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS overall_feedback_by TEXT;

CREATE OR REPLACE FUNCTION public.fn_save_overall_feedback(
    p_submission_id TEXT,
    p_overall_feedback TEXT,
    p_instructor_id TEXT,
    p_now TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_sub public.examination_submissions%ROWTYPE;
    v_trimmed TEXT;
BEGIN
    SELECT * INTO v_sub
    FROM public.examination_submissions
    WHERE id = p_submission_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    IF v_sub.status = 'in_progress' THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot save overall instructor feedback before the examination is submitted.');
    END IF;

    v_trimmed := NULLIF(btrim(COALESCE(p_overall_feedback, '')), '');
    IF v_trimmed IS NOT NULL AND char_length(v_trimmed) > 5000 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Overall instructor feedback cannot exceed 5,000 characters.');
    END IF;

    UPDATE public.examination_submissions
    SET
        overall_feedback = v_trimmed,
        overall_feedback_updated_at = p_now,
        overall_feedback_by = COALESCE(p_instructor_id, overall_feedback_by),
        updated_at = p_now
    WHERE id = p_submission_id;

    RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.fn_save_overall_feedback(TEXT, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_save_overall_feedback(TEXT, TEXT, TEXT, TIMESTAMPTZ) TO service_role;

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
    v_meta JSONB;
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

        v_meta := CASE
            WHEN p_type = 'navigation_attempt' THEN jsonb_build_object(
                'trigger', COALESCE(p_trigger, 'browser_navigation'),
                'incidentId', p_incident_id
            )
            WHEN p_trigger IS NOT NULL THEN jsonb_build_object('trigger', p_trigger)
            ELSE '{}'::jsonb
        END;

        INSERT INTO public.examination_session_events (
            id, exam_id, submission_id, session_id, student_reference,
            event_type, actor, counted_as_violation, metadata, created_at
        ) VALUES (
            p_event_id, v_exam.id, v_sub.id, COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
            v_sub.student_reference, p_type, 'student', false, v_meta, p_now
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
        last_activity_at = p_now,
        updated_at = p_now
    WHERE id = p_submission_id;

    v_meta := jsonb_strip_nulls(jsonb_build_object(
        'violationNumber', v_new_count,
        'deduplicated', NOT v_counted,
        'incidentId', p_incident_id,
        'trigger', p_trigger
    ));

    INSERT INTO public.examination_session_events (
        id, exam_id, submission_id, session_id, student_reference,
        event_type, actor, counted_as_violation, metadata, created_at
    ) VALUES (
        p_event_id, v_exam.id, v_sub.id, COALESCE(v_sub.session_id, 'sess-' || v_sub.id),
        v_sub.student_reference, p_type, 'student', v_counted, v_meta, p_now
    );

    RETURN jsonb_build_object(
        'ok', true,
        'countedViolation', v_counted,
        'violationCount', v_new_count,
        'flaggedForReview', v_flagged,
        'autoSubmitRequired', v_auto_submit
    );
END;
$$;
