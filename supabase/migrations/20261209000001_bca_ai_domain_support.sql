-- ============================================================================
-- CODE IMPACT EXAMINATION PLATFORM — BCA AI DOMAIN SUPPORT
-- Migration: 20261209000001_bca_ai_domain_support.sql
-- Order: Run AFTER 20261208000003_student_identity_shuffle_recovery_and_bba_v2.sql
--
-- Description:
--   Additive constraint update permitting 'ai' inside public.questions.domain
--   for the BCA 15-Day Internship Final Examination ('exam-bca-internship-final-v1'),
--   while preserving existing HTML/CSS, BBA ('business'), C, and session data,
--   triggers, RPCs, and strict service_role RLS grants.
-- ============================================================================

ALTER TABLE public.questions
    DROP CONSTRAINT IF EXISTS chk_questions_domain,
    ADD CONSTRAINT chk_questions_domain
        CHECK (domain IN ('html', 'css', 'c', 'ai', 'cpp', 'java', 'python', 'business'));
