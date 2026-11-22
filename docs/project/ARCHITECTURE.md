# Code Impact Exam — Architecture

---

## 1. Stack Overview

```
┌──────────────────────────────────────────────────────────────┐
│                        Vercel                                │
│  ┌────────────────────────────────────────────────────────┐  │
│  │                   Next.js (App Router)                 │  │
│  │  ┌─────────────────┐    ┌──────────────────────────┐  │  │
│  │  │  React Frontend │    │  Server Actions /         │  │  │
│  │  │  (Tailwind +    │    │  API Routes               │  │  │
│  │  │   shadcn/ui)    │    │  (TypeScript)             │  │  │
│  │  └─────────────────┘    └──────────────────────────┘  │  │
│  └────────────────────────────────────────────────────────┘  │
│                              │                               │
│                              ▼                               │
│                    ┌──────────────────┐                      │
│                    │  Supabase        │                      │
│                    │  (PostgreSQL +   │                      │
│                    │   Auth + RLS)    │                      │
│                    └──────────────────┘                      │
└──────────────────────────────────────────────────────────────┘
```

## 2. Application Structure

```
exam-application/
├── notes copy/              # Teaching notes (READ-ONLY)
├── docs/
│   └── project/             # Project documentation
├── src/
│   ├── app/                 # Next.js App Router
│   │   ├── (instructor)/    # Instructor route group
│   │   │   ├── dashboard/
│   │   │   ├── questions/
│   │   │   ├── exams/
│   │   │   └── results/
│   │   ├── exam/
│   │   │   └── [examId]/    # Student examination routes
│   │   │       ├── page.tsx       # Landing page
│   │   │       ├── take/          # Examination interface
│   │   │       └── result/        # Result page
│   │   ├── api/             # API routes (if needed beyond Server Actions)
│   │   ├── layout.tsx
│   │   └── page.tsx         # Home / redirect
│   ├── components/
│   │   ├── ui/              # shadcn/ui components
│   │   ├── exam/            # Examination-specific components
│   │   ├── questions/       # Question management components
│   │   ├── reports/         # Report-related components
│   │   └── editor/          # Code editor components
│   ├── lib/
│   │   ├── supabase/        # Supabase client, types, queries
│   │   ├── evaluation/      # Answer evaluation engine
│   │   ├── pdf/             # PDF generation
│   │   ├── questions/       # Question utilities
│   │   └── utils.ts
│   ├── types/               # TypeScript type definitions
│   └── styles/              # Global styles
├── public/                  # Static assets, branding
├── supabase/
│   └── migrations/          # Database migrations
├── tailwind.config.ts
├── next.config.ts
├── package.json
└── tsconfig.json
```

## 3. Database Schema

### Core Tables

```sql
-- Examinations
CREATE TABLE exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  instructions TEXT,
  duration_minutes INTEGER NOT NULL,
  passing_percentage NUMERIC(5,2),
  allow_partial_credit BOOLEAN DEFAULT false,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'closed')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  published_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ
);

-- Questions
CREATE TABLE questions (
  id TEXT PRIMARY KEY,  -- e.g. "HTML-D01-S08-001"
  version INTEGER NOT NULL DEFAULT 1,
  domain TEXT NOT NULL CHECK (domain IN ('html', 'css')),
  topic TEXT NOT NULL,
  concept TEXT NOT NULL,
  learning_objective TEXT NOT NULL,
  source_file TEXT NOT NULL,
  source_section TEXT NOT NULL,
  additional_sources TEXT[],
  type TEXT NOT NULL CHECK (type IN (
    'single-choice', 'multi-select', 'predict-output',
    'find-error', 'code-completion', 'matching', 'practical'
  )),
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  marks INTEGER NOT NULL CHECK (marks > 0),
  time_estimate_seconds INTEGER,
  statement TEXT NOT NULL,
  code_snippet TEXT,
  code_language TEXT,
  options JSONB,          -- Array of {id, text, isCorrect}
  matching_pairs JSONB,   -- Array of {left, right}
  correct_answer JSONB NOT NULL,  -- String or string array
  starter_code TEXT,
  evaluation_criteria JSONB,
  explanation TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'rejected', 'archived')),
  created_by TEXT NOT NULL DEFAULT 'manual'
    CHECK (created_by IN ('ai', 'manual')),
  rejection_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  approved_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Exam-Question assignments
CREATE TABLE exam_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id),
  question_order INTEGER NOT NULL,
  UNIQUE (exam_id, question_id)
);

-- Student submissions
CREATE TABLE submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES exams(id),
  student_name TEXT NOT NULL,
  student_email TEXT,
  student_id TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ,
  time_used_seconds INTEGER,
  total_marks INTEGER,
  marks_obtained NUMERIC(10,2),
  percentage NUMERIC(5,2),
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'submitted', 'evaluated')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Individual answers
CREATE TABLE answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id),
  answer JSONB,                      -- Student's answer
  code_submission TEXT,              -- For practical/code-completion
  is_correct BOOLEAN,
  marks_awarded NUMERIC(10,2) DEFAULT 0,
  time_spent_seconds INTEGER,
  marked_for_review BOOLEAN DEFAULT false,
  evaluation_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (submission_id, question_id)
);
```

### Indexes

```sql
CREATE INDEX idx_exam_questions_exam ON exam_questions(exam_id);
CREATE INDEX idx_submissions_exam ON submissions(exam_id);
CREATE INDEX idx_answers_submission ON answers(submission_id);
CREATE INDEX idx_questions_status ON questions(status);
CREATE INDEX idx_questions_domain ON questions(domain);
CREATE INDEX idx_exams_status ON exams(status);
```

## 4. Server-Side Operations

| Operation | Method | Protection |
|---|---|---|
| Question CRUD | Server Actions | Instructor auth required |
| Exam CRUD | Server Actions | Instructor auth required |
| Exam publishing | Server Action | Instructor auth required |
| Start submission | API route | Validates exam is published |
| Save answer | API route | Validates submission belongs to student session |
| Submit examination | API route | Server validates, prevents duplicates |
| Evaluate answers | Server Action | Triggered on submission, deterministic |
| Generate PDF | API route | Validates access rights |
| Get correct answers | Never exposed | Correct answers never sent to client during exam |

## 5. Security Model

### Instructor access

- Simple password-based authentication for the initial internal version.
- Password stored as a hashed environment variable.
- Server-side session validation on all instructor routes and actions.
- Consider Supabase Auth if multi-instructor support is needed later.

### Student data protection

- **During examination:** Client receives question statements and options but NOT `isCorrect` flags or `explanation` fields. Correct answers are evaluated server-side only.
- **Row Level Security (RLS):** 
  - Students can only read/write their own submission and answers.
  - Questions' correct answers are never exposed through client queries.
- **After submission:** Student can view their own results. Cannot access other students' data.

### General security

- All sensitive operations are server-side (Server Actions / API routes).
- Environment variables for: Supabase URL, Supabase service role key, instructor password, AI API key (optional).
- No secrets in client-side code.
- CSRF protection via Next.js defaults.
- Rate limiting on submission endpoints (basic).
- Sandboxed iframe for code preview (no access to parent context).

## 6. Code Editor & Preview

### Editor

- **Monaco Editor** (same engine as VS Code) embedded in React.
- Configured for HTML and CSS language support.
- Simple toolbar: no need for a full IDE experience.
- Syntax highlighting, basic autocomplete.

### Preview

- Sandboxed `<iframe>` with `sandbox="allow-scripts"` (minimal permissions).
- Student's HTML/CSS is injected into the iframe via `srcdoc` or blob URL.
- Refresh button to update preview.
- Preview is display-only — no interaction with the main application context.

## 7. PDF Generation

- Use a library like `@react-pdf/renderer` (React-based PDF construction) or `jsPDF` + `jspdf-autotable`.
- PDFs generated server-side to avoid client-side complexity.
- Pre-designed templates for student and instructor reports.
- Code Impact branding applied via template.

## 8. Deployment

### Vercel

- Next.js deployed to Vercel.
- Environment variables configured in Vercel dashboard.
- Serverless functions for API routes.
- Edge functions for static pages if beneficial.

### Supabase

- Hosted Supabase project.
- PostgreSQL database with RLS enabled.
- Connection via Supabase JS client.
- Migrations managed in `supabase/migrations/`.

### Domain

- Initially uses Vercel's default domain or a custom subdomain configured later.
