-- ============================================================================
-- CODE IMPACT EXAMINATION PLATFORM — DESCRIPTIVE TYPE & BBA DOMAIN SUPPORT
-- Migration: 20261208000001_descriptive_and_bba_support.sql
-- Order: Run AFTER 20261203000001_sec01_answer_and_publish_hardening.sql
--
-- Description:
--   Additive migration enabling the `descriptive` question type and `business`
--   question domain while preserving all SEC-01 answer validation and grading
--   publication gates:
--     1. Updates questions.type CHECK constraint to allow 'descriptive'.
--     2. Updates questions.domain CHECK constraint to allow 'business'.
--     3. Updates fn_save_student_answer to enforce string payload validation
--        on 'descriptive' questions (max 50,000 chars, within 64 KB cap) while
--        retaining all SEC-01 checks for 'practical' and objective types.
--     4. Updates fn_finalize_grading and fn_publish_result to enforce manual
--        grading records in public.practical_grades for both 'practical' and
--        'descriptive' questions.
-- ============================================================================

DO $$
DECLARE
    c RECORD;
BEGIN
    FOR c IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
        WHERE nsp.nspname = 'public'
          AND rel.relname = 'questions'
          AND con.contype = 'c'
          AND (
            pg_get_constraintdef(con.oid) ~* '(^|[^a-z0-9_])type([^a-z0-9_]|$)'
            OR pg_get_constraintdef(con.oid) ~* '(^|[^a-z0-9_])domain([^a-z0-9_]|$)'
          )
    LOOP
        EXECUTE format('ALTER TABLE public.questions DROP CONSTRAINT IF EXISTS %I', c.conname);
    END LOOP;
END $$;

ALTER TABLE public.questions
    DROP CONSTRAINT IF EXISTS chk_questions_type,
    ADD CONSTRAINT chk_questions_type
        CHECK (type IN (
            'single-choice',
            'multi-select',
            'predict-output',
            'find-error',
            'code-completion',
            'matching',
            'ordering',
            'practical',
            'descriptive'
        ));

ALTER TABLE public.questions
    DROP CONSTRAINT IF EXISTS chk_questions_domain,
    ADD CONSTRAINT chk_questions_domain
        CHECK (domain IN ('html', 'css', 'c', 'cpp', 'java', 'python', 'business'));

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
    v_question_type TEXT;
    v_sanitized_value JSONB := p_value;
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

    IF p_question_id IS NULL OR length(trim(p_question_id)) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Question ID is required.');
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.exam_section_questions esq
        WHERE esq.exam_id = v_sub.exam_id
          AND esq.question_id = p_question_id
    ) THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Question does not belong to this examination.');
    END IF;

    SELECT q.type INTO v_question_type
    FROM public.questions q
    WHERE q.id = p_question_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Examination question definition not found.');
    END IF;

    IF p_value IS NOT NULL AND jsonb_typeof(p_value) <> 'null' THEN
        IF pg_column_size(p_value) > 65536 THEN
            RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Submitted answer exceeds the maximum allowed payload size.');
        END IF;

        IF v_question_type = 'practical' THEN
            IF jsonb_typeof(p_value) <> 'object' THEN
                RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Practical answer must be an object containing html and css fields.');
            END IF;

            IF EXISTS (
                SELECT 1
                FROM jsonb_object_keys(p_value) AS k(key_name)
                WHERE k.key_name NOT IN ('html', 'css')
            ) THEN
                RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Unexpected field in practical answer payload. Only html and css are permitted.');
            END IF;

            IF (p_value ? 'html' AND jsonb_typeof(p_value->'html') NOT IN ('string', 'null'))
               OR (p_value ? 'css' AND jsonb_typeof(p_value->'css') NOT IN ('string', 'null')) THEN
                RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Practical answer html and css fields must be strings.');
            END IF;

            v_sanitized_value := jsonb_build_object(
                'html', COALESCE(p_value->>'html', ''),
                'css', COALESCE(p_value->>'css', '')
            );
        ELSIF v_question_type = 'descriptive' THEN
            IF jsonb_typeof(p_value) <> 'string' OR length(p_value #>> '{}') > 50000 THEN
                RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Invalid descriptive answer format.');
            END IF;
        ELSIF v_question_type IN ('single-choice', 'predict-output', 'find-error', 'code-completion') THEN
            IF jsonb_typeof(p_value) <> 'string' THEN
                RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Invalid text answer format.');
            END IF;
        ELSIF v_question_type = 'multi-select' THEN
            IF jsonb_typeof(p_value) NOT IN ('array', 'string') THEN
                RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Invalid multi-select answer format.');
            END IF;
        ELSIF v_question_type = 'ordering' THEN
            IF jsonb_typeof(p_value) <> 'array' THEN
                RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Invalid ordering answer sequence.');
            END IF;
        ELSIF v_question_type = 'matching' THEN
            IF jsonb_typeof(p_value) <> 'object' THEN
                RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Invalid matching answer payload.');
            END IF;
        END IF;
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
        v_sanitized_value,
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

    SELECT COUNT(*) INTO v_unreviewed_count
    FROM (
        SELECT esq.question_id AS q_id
        FROM public.exam_section_questions esq
        JOIN public.questions q ON q.id = esq.question_id
        WHERE esq.exam_id = v_sub.exam_id
          AND q.type IN ('practical', 'descriptive')
        UNION
        SELECT req.q_id
        FROM unnest(COALESCE(p_required_practical_ids, ARRAY[]::TEXT[])) AS req(q_id)
    ) AS required_manual
    WHERE NOT EXISTS (
        SELECT 1 FROM public.practical_grades pg
        WHERE pg.submission_id = p_submission_id
          AND pg.question_id = required_manual.q_id
    );

    IF v_unreviewed_count > 0 THEN
        RETURN jsonb_build_object(
            'ok', false,
            'status', 400,
            'error', 'Cannot finalize evaluation. ' || v_unreviewed_count || ' manual rubric question(s) remain unreviewed.'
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
    v_has_db_manual BOOLEAN := false;
    v_missing_grades_count INTEGER := 0;
BEGIN
    SELECT * INTO v_sub FROM public.examination_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Submission ' || p_submission_id || ' not found.');
    END IF;

    IF v_sub.session_status = 'disqualified' THEN
        RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Cannot publish a standard scorecard for a disqualified examination attempt.');
    END IF;

    IF COALESCE(v_sub.is_pending_review, false) THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Cannot publish result while manual grading questions are pending review.');
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.exam_section_questions esq
        JOIN public.questions q ON q.id = esq.question_id
        WHERE esq.exam_id = v_sub.exam_id
          AND q.type IN ('practical', 'descriptive')
    ) INTO v_has_db_manual;

    IF COALESCE(p_has_practicals, false) OR v_has_db_manual THEN
        SELECT COUNT(*) INTO v_missing_grades_count
        FROM public.exam_section_questions esq
        JOIN public.questions q ON q.id = esq.question_id
        WHERE esq.exam_id = v_sub.exam_id
          AND q.type IN ('practical', 'descriptive')
          AND NOT EXISTS (
              SELECT 1 FROM public.practical_grades pg
              WHERE pg.submission_id = p_submission_id
                AND pg.question_id = q.id
          );

        IF v_missing_grades_count > 0 THEN
            RETURN jsonb_build_object(
                'ok', false,
                'status', 400,
                'error', 'Cannot publish result: ' || v_missing_grades_count || ' manual grading question(s) lack instructor grading records.'
            );
        END IF;

        IF v_sub.evaluation_status NOT IN ('ready_to_publish', 'published') THEN
            RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Manual evaluation must be finalized before publishing.');
        END IF;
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

REVOKE ALL ON FUNCTION public.fn_save_student_answer(TEXT, TEXT, JSONB, BOOLEAN, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_save_student_answer(TEXT, TEXT, JSONB, BOOLEAN, TEXT, TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.fn_finalize_grading(TEXT, TEXT[], TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_finalize_grading(TEXT, TEXT[], TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.fn_publish_result(TEXT, BOOLEAN, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_publish_result(TEXT, BOOLEAN, TIMESTAMPTZ) TO service_role;
