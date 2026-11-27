# Code Impact Exam — Database & Persistence Specification

**Authoritative Specification: Dual-Tier Persistence Architecture (Local File Store & Supabase PostgreSQL)**

---

## 1. Persistence Strategy Overview

The **Code Impact Exam** platform implements an environment-aware dual-tier persistence strategy:

1. **Local Development & Testing Tier:**
   - Zero-dependency local file-based repository located in `.data/`.
   - Thread-safe atomic file writing with `.tmp` staging.
   - Built-in test isolation guards (`process.env.VITEST`) preventing test pollution of development data.
   - Used by default during local development, CLI scripts, and automated CI tests.

2. **Production Cloud Tier (Supabase PostgreSQL):**
   - Initial SSR client infrastructure (`src/utils/supabase/config.ts`, `client.ts`, `server.ts`, `health.ts`) and read-only health verification endpoint (`GET /api/health/supabase`) are configured using `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - Hosted PostgreSQL database with Row-Level Security (RLS) enabled (pending schema migration approval).
   - Declarative migration script prepared at `supabase/migrations/20261124000001_initial_schema.sql`.
   - Cryptographic extensions (`pgcrypto`, `uuid-ossp`).
   - Foreign keys, collision-resistant unique indexes, and audit logs.

---

## 2. Local File Persistence (.data/)

### 2.1 File Storage Location
- `.data/exams.json`: Stores all examination definitions, section distributions, passing thresholds, and status.
- `.data/submissions.json`: Stores all candidate attempts, answers, timing, auto-graded marks, practical rubric grades, and evaluation lifecycle states.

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

The production schema is managed via `supabase/migrations/20261124000001_initial_schema.sql`.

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

All tables in the production Supabase database have RLS enabled:

- **Exams & Sections:** Public `SELECT` allowed for exams with `status = 'published'`. All mutations require `service_role`.
- **Questions:** Read access to prompts restricted to active examination sessions via backend API; correct answers strictly restricted to `service_role`.
- **Result Access Credentials:** Strictly restricted to `service_role`. Never accessible through the anonymous public client.
- **Submissions & Answers:** Read and write operations managed through backend API route handlers under `service_role`.

---

## 6. Seed & Maintenance Utilities

To reset or seed test data for local verification:
```bash
npm run seed:test-db
```
This utility:
1. Verifies that the official examination exists in `.data/exams.json`.
2. Generates realistic student attempts with varying completion statuses (`needs_manual_review`, `ready_to_publish`, `published`).
3. Outputs candidate references and access codes to `.test-credentials.json` for manual end-to-end testing.
