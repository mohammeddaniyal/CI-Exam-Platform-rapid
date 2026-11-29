# Code Impact Exam — Database & Persistence Specification

**Authoritative Specification: Dual-Tier Persistence Architecture (Local File Store & Supabase PostgreSQL)**

---

## 1. Persistence Strategy Overview

The **Code Impact Exam** platform implements a fail-closed persistence architecture mediated by async `ExamRepository` (`src/lib/data/exam-repository.ts`) and `getActivePersistenceDriver()` (`src/utils/supabase/admin.ts`):

1. **Production Cloud Tier (`supabase` — `SupabasePostgresAdapter`):**
   - Mandatory in `NODE_ENV=production` or `VERCEL=1` (rejects `file`/`memory` overrides and fails loudly without `.data/` fallback on missing `SUPABASE_SERVICE_ROLE_KEY` or DB errors).
   - Server-only `service_role` client (`src/utils/supabase/admin.ts`) calling Supabase PostgREST + 26 transactional PostgreSQL RPCs (`supabase/migrations/20261124000001` through `20261129000003`).
   - Distributed atomic rate limiting backed by `public.rate_limit_buckets`.

2. **Local Development & Vitest Tier (`file` / `memory` — `LocalFileExamAdapter`):**
   - Zero-dependency local file store under `.data/` (`file` in non-prod local dev when `SUPABASE_SERVICE_ROLE_KEY` is absent) or purely in-memory (`memory` during Vitest runs).
   - Thread-safe atomic file writing with `.tmp` staging.
   - Hard-blocked from ever instantiating in production.

---

## 2. Local File Persistence (.data/)

### 2.1 File Storage Location
- `.data/exams.json`: Stores all examination definitions, section distributions, passing thresholds, live availability windows, pause policies, Focus Mode settings, and status.
- `.data/submissions.json`: Stores all candidate attempts, session states (`waiting`, `active`, `paused`, `disconnected`, `suspended`, `submitted`, `force_submitted`, `expired`, `disqualified`), server deadlines, interventions, private instructor notes, answers, auto-graded marks, practical rubric grades, and evaluation lifecycle states.
- `.data/session-events.json`: Stores chronological session lifecycle, heartbeat drop/restore, Focus Mode violation, and instructor intervention events.

### 2.2 Atomic Write Protocol
To prevent data corruption during simultaneous autosaves or abrupt server termination:
```typescript
const tempPath = `${filePath}.${Date.now()}.tmp`;
fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
fs.renameSync(tempPath, filePath);
```

### 2.3 Test Suite Isolation
When running automated tests via Vitest:
- `ExamRepository.persistExams()` and `ExamRepository.persistSubmissions()` check `process.env.VITEST`.
- When `VITEST` is true, write operations to `.data/` are skipped, operating purely in memory.
- Development and seed data in `.data/` remain 100% untampered.

---

## 3. Production PostgreSQL Schema (Supabase)

The production schema is defined across five ordered additive SQL migrations under `supabase/migrations/`:
1. `20261124000001_initial_schema.sql` — Base tables (`exams`, `exam_sections`, `questions`, `examination_submissions`, `result_access_credentials`, `student_answers`, `practical_grades`, `audit_log`).
2. `20261128000001_live_session_control.sql` — Live timing, pauses, Focus Mode, `examination_session_events`, `session_interventions`, and `instructor_session_notes`.
3. `20261129000001_security_hardening_columns.sql` — `attempt_secret_hash`, `uq_submissions_active_client_attempt`, and `public.rate_limit_buckets`.
4. `20261129000002_production_schema_alignment.sql` — Aligns `exams` (`status = 'closed'`, `published_at`, `closed_at`, `allow_partial_credit`), `exam_sections` (`section_key`, `instructions`, `uq_exam_sections_exam_key`), M:N `public.exam_section_questions` join table (`db_section_id`), relaxed `questions` metadata/CHECK constraints, `examination_submissions` (`deadline_at`, `total_marks`, expanded `evaluation_status` values), and tightens RLS (`REVOKE ALL` from `anon, authenticated` on private tables; `exam_sections` public SELECT restricted to published exams).
5. `20261129000003_transactional_rpcs.sql` — 26 `service_role`-only PL/pgSQL RPCs (`SET search_path = public, pg_temp`) for atomic registration (`fn_start_submission` with advisory locking), session/focus/tab transitions, answer upserts, optimistic answer-stamp finalization (`fn_commit_finalized_submission`), exam/session controls, practical rubric totals, result publish/reopen, access-code rotation, exam definition upserts, and distributed rate limiting (`fn_check_rate_limit`, `fn_record_rate_limit_failure`, `fn_clear_rate_limit`).

### 3.2 Live Session Control Schema Additions (`20261128000001_live_session_control.sql`)
- **`public.exams` extensions:** `access_enabled`, `starts_at`, `ends_at`, `is_paused`, `paused_at`, `total_paused_ms`, `pause_policy` (`freeze_timer` | `keep_running`), `global_extension_minutes`, `heartbeat_interval_seconds`, `stale_threshold_seconds`, `focus_mode_config` JSONB.
- **`public.examination_submissions` extensions:** `session_id`, `session_status` CHECK constraint over 9 states, `original_deadline_at`, `effective_deadline_at`, `last_heartbeat_at`, `paused_at`, `paused_accumulated_ms`, `connection_status`, `violation_count`, `flagged_for_review`, `rules_acknowledged_at`, `fullscreen_active`, `active_tab_token`, `suspension_reason`, `force_submitted_*`, `disqualified_*`, `auto_submitted_reason`.
- **`public.examination_session_events`:** Chronological event history (`event_type`, `actor`, `counted_as_violation`, `metadata`). Protected by `service_role`-only RLS.
- **`public.session_interventions`:** Timestamped extension, pause, resume, suspend, force-submit, and disqualify records (`previous_deadline`, `new_deadline`, `reason`). Protected by `service_role`-only RLS.
- **`public.instructor_session_notes`:** Strictly internal instructor notes linked to `submission_id`. Protected by `service_role`-only RLS (`REVOKE ALL` from `anon, authenticated`).

### 3.1 Entity Relationship Diagram

```
┌─────────────────┐       1:N       ┌──────────────────────┐
│     exams       ├────────────────►│    exam_sections     │
└────────┬────────┘                 └──────────┬───────────┘
         │                                     │
         │ 1:N                                 │ 1:N
         ▼                                     ▼
┌─────────────────┐       1:N       ┌──────────────────────┐
│  examinations_  ├────────────────►│      questions       │
│   submissions   │                 └──────────┬───────────┘
└────────┬────────┘                            │
         │                                     │
         ├──────────────────┬──────────────────┤
         │ 1:N              │ 1:N              │ 1:N
         ▼                  ▼                  ▼
┌─────────────────┐ ┌───────────────┐ ┌────────────────────┐
│ student_answers │ │practical_grade│ │  result_access_   │
│                 │ │               │ │   credentials      │
└─────────────────┘ └───────────────┘ └────────────────────┘
```

---

## 4. Table Definitions

### 4.1 `exams`
Stores master examination records.

```sql
CREATE TABLE public.exams (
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
```

### 4.2 `exam_sections`
Organizes questions into 7 dynamic examination sections.

```sql
CREATE TABLE public.exam_sections (
    id TEXT PRIMARY KEY,
    exam_id TEXT NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    order_num INTEGER NOT NULL,
    description TEXT,
    questions_count INTEGER NOT NULL DEFAULT 0,
    marks_available NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
```

### 4.3 `questions`
Question bank repository supporting all 8 question types.

```sql
CREATE TABLE public.questions (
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
```

### 4.4 `examination_submissions`
Tracks candidate attempts, timing, scores, and two-phase lifecycle states.

```sql
CREATE TABLE public.examination_submissions (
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
```

### 4.5 `result_access_credentials`
Isolated cryptographic credential store for candidate result access.

```sql
CREATE TABLE public.result_access_credentials (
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
```

### 4.6 `student_answers`
Stores candidate answers, review flags, and time spent per question.

```sql
CREATE TABLE public.student_answers (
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
```

### 4.7 `practical_grades`
Stores rubric evaluation criteria marks and instructor feedback.

```sql
CREATE TABLE public.practical_grades (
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
```

### 4.8 `audit_log`
Chronological audit trail for result modifications and access code regenerations.

```sql
CREATE TABLE public.audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT REFERENCES public.examination_submissions(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    actor TEXT NOT NULL DEFAULT 'instructor',
    details JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
```

---

## 5. Row-Level Security (RLS) Policies

All tables in the production Supabase database have RLS enabled and explicit privilege revocation (`REVOKE ALL ON ... FROM anon, authenticated`):

- **Exams & Exam Sections:** Anonymous/public `SELECT` allowed only where `exams.status = 'published'` (`exam_sections` policy verifies parent exam is published). All mutations require `service_role`.
- **Questions, Answers, Submissions, Credentials, Live Control & Rate Limits:** Strictly restricted to `service_role` (`CREATE POLICY ... TO service_role` + `REVOKE ALL` from `anon, authenticated`). No canonical keys, answers, session telemetry, or rate-limit counters are directly readable from browser Supabase clients.

---

## 6. Sync, Import & Maintenance Utilities

- `npm run db:sync:supabase` (`scripts/sync-questions-and-default-exam.ts`): Idempotently syncs the 59 curriculum questions and default 100-mark exam (`exam-html-css-foundations`) to Supabase PostgreSQL via `service_role`.
- `npm run db:import:supabase` (`scripts/import-local-json-to-supabase.ts`): Snapshots `.data/*.json` into `.data/backup/pre-supabase-import-<timestamp>/` and defaults to `--dry-run` validation; pass `--apply` to migrate local JSON exams, submissions, hashed credentials (`result_access_credentials`), answers, practical grades, interventions, notes, and events idempotently into Supabase.
- `ALLOW_SUPABASE_TEST_RESET=1 npx tsx scripts/verify-live-supabase-concurrency.ts`: Live 30-student concurrent load & RPC smoke verification runner against live Supabase PostgreSQL.
- `npm run db:seed:test` / `npm run db:reset:test`: Local non-production development test seeding (generates 3 intentional scenarios and `.test-credentials.json`).
