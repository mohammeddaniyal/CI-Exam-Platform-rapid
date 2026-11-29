# Code Impact Exam — System Architecture

**Authoritative Technical Architecture & System Design**

---

## 1. Stack Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Vercel / Next.js Host                             │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                     Next.js 15 (App Router)                           │  │
│  │                                                                       │  │
│  │  ┌──────────────────────────────┐    ┌─────────────────────────────┐  │  │
│  │  │  React 19 Frontend           │    │  Server-Side API Routes     │  │  │
│  │  │  - Tailwind CSS              │    │  - /api/exams               │  │  │
│  │  │  - Lucide React Icons        │    │  - /api/submissions         │  │  │
│  │  │  - Native HTML & CSS Editors │    │  - /api/results/verify      │  │  │
│  │  │  - Sandboxed Live Preview    │    │  - /api/reports (jsPDF)     │  │  │
│  │  └──────────────────────────────┘    └─────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                     │                                       │
│                                     ▼                                       │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                     Persistence Layer (Dual-Tier)                     │  │
│  │  ┌──────────────────────────────┐    ┌─────────────────────────────┐  │  │
│  │  │ Local Development Store      │    │ Production Database         │  │  │
│  │  │ - .data/exams.json           │    │ - Supabase PostgreSQL       │  │  │
│  │  │ - .data/submissions.json     │    │ - Row-Level Security (RLS)  │  │  │
│  │  │ - Atomic File Locking        │    │ - pgcrypto + UUID extension │  │  │
│  │  └──────────────────────────────┘    └─────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Core Technologies
- **Framework:** Next.js 15 with App Router (`src/app/`).
- **UI Library:** React 19.
- **Language:** TypeScript 5 (Strict Mode).
- **Styling:** Tailwind CSS with custom theme variables.
- **Code Editor:** Lightweight native HTML/CSS editors paired with `LiveCodePreview` (`sandbox="allow-scripts"`).
- **PDF Generation:** Server-side `jsPDF` for candidate performance reports and instructor audit logs.
- **Cryptographic Security:** Node.js `crypto` (`scrypt`, `timingSafeEqual`) for student credentials + Web Crypto HMAC-SHA256 / SHA-256 constant-time instructor sessions (`src/lib/security/instructor-auth.ts`).
- **Testing:** Vitest with test isolation guards (`process.env.VITEST`).

---

## 2. Directory Structure

```
CI-Exam-Platform/
├── .data/                      # Local JSON persistence (gitignored)
│   ├── exams.json              # Published and draft examination definitions
│   ├── submissions.json        # Candidate submissions, answers, and evaluations
│   └── session-events.json     # Append-only live session activity & violation history
├── docs/                       # Authoritative Technical Documentation
│   ├── ARCHITECTURE.md         # System design and component interactions
│   ├── DATABASE.md             # Persistence schemas (Local file store & Supabase PostgreSQL)
│   ├── API-REFERENCE.md        # REST API endpoints, request/response contracts
│   ├── EXAMINATION-BLUEPRINT.md# 54-question specification, 100 marks, timing model
│   ├── CURRICULUM-COVERAGE.md  # 112 concepts mapped to question IDs
│   ├── CURRICULUM-INVENTORY.md # 18-lesson curriculum syllabus and reference guide
│   └── UI-UX-GUIDELINES.md     # Visual design tokens, typography, and layout rules
├── notes/                      # Authoritative Teaching Curriculum (READ-ONLY)
│   ├── day-00.md to day-15.md  # 18 lesson markdown files (HTML Days 0-4, CSS Days 5-15)
│   └── (Never rename, reorganize, rewrite, or delete files in this folder)
├── public/                     # Static assets and icons
├── scripts/                    # Maintenance & seeding utilities
│   └── seed-test-db.ts         # Deterministic seed script for grading workflows
├── src/
│   ├── app/                    # Next.js App Router routes
│   │   ├── instructor/         # Protected Instructor Portal (/instructor/*)
│   │   │   ├── login/          # Instructor access key sign-in page
│   │   │   └── (portal)/       # Auth-gated Server Component wrappers (exams, monitor, settings, grading, new exam) + loading boundary
│   │   ├── exam/
│   │   │   └── [id]/           # Candidate examination flow
│   │   │       ├── page.tsx    # Server-rendered candidate entry passing ExamSummary to Client Component
│   │   │       ├── take/       # Interactive exam workspace (heartbeats, Focus Mode, dual editors)
│   │   │       └── result/     # Submission status / published scorecard route
│   │   ├── check-result/       # Candidate self-service result portal
│   │   ├── api/                # Server-side REST API handlers
│   │   │   ├── instructor/auth/# Access key verification & session cookie API
│   │   │   ├── exams/          # Exam CRUD, settings, pause/extend & live monitor payload
│   │   │   ├── submissions/    # Start, autosave, finalize, heartbeat/focus, control & grading
│   │   │   ├── results/        # Credential verification endpoint
│   │   │   └── reports/        # jsPDF streaming endpoint
│   │   ├── layout.tsx          # Root HTML skeleton
│   │   └── page.tsx            # Candidate & instructor gateway homepage
│   ├── components/             # Reusable UI component library
│   │   ├── exam/               # Shared LiveCodePreview sandbox component
│   │   ├── instructor/         # Sign Out, Live Monitor status badges & SessionControlPanel
│   │   └── ui/                 # Buttons, cards, badges
│   ├── lib/                    # Core business logic and engines
│   │   ├── data/               # ExamRepository (persistence abstraction)
│   │   ├── evaluation/         # Auto-grader and rubric scoring engine
│   │   ├── preview/            # Sandboxed preview document builder & validator
│   │   ├── security/           # Student credentials & instructor session auth
│   │   ├── session/            # Server-authoritative session state machine & timers
│   │   ├── testing/            # Three-scenario dev seeder (non-production)
│   │   └── pdf/                # jsPDF report generation templates
│   ├── middleware.ts           # Edge route protection for /instructor/**
│   └── types/                  # TypeScript type contracts
│       ├── exam.ts             # Exam, section, session lifecycle & submission interfaces
│       └── question.ts         # Question, rubric, and evaluation interfaces
├── supabase/                   # Supabase database migrations
│   └── migrations/
│       ├── 20261124000001_initial_schema.sql      # Production PostgreSQL core schema
│       └── 20261128000001_live_session_control.sql# Live session monitor & Focus Mode schema
├── tests/                      # Automated test suite
│   ├── credentials.test.ts     # Credential generation and hashing tests
│   ├── evaluation-lifecycle.test.ts # Two-phase grading lifecycle tests
│   ├── evaluation-reporting.test.ts # Auto-grader and report tests
│   ├── exam-workflow.test.ts   # End-to-end exam lifecycle tests
│   └── question-engine.test.ts # 8 question types scoring tests
├── AGENTS.md                   # Permanent AI agent rules and operational protocols
├── DECISIONS.md                # 21 Architectural Decision Records (ADRs)
├── PROJECT-STATE.md            # Live verified system snapshot
├── PROGRESS.md                 # Chronological development tracker
└── README.md                   # Human onboarding guide
```

---

## 3. Two-Phase Examination Lifecycle

The platform enforces a strict two-phase grading and result access model to ensure academic integrity and instructor oversight.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           STAGE 1: CANDIDATE PHASE                          │
├─────────────────────────────────────────────────────────────────────────────┤
│ 1. Registration:                                                            │
│    Candidate enters Name + Email. System generates:                         │
│    - Student Reference Number: CI-XXXX-XXXX (Public identifier)              │
│    - Private Access Code: 8-char secure alphanumeric code                    │
│    - Credentials stored with scrypt hash and unique salt.                   │
│                                                                             │
│ 2. Examination:                                                             │
│    - Candidate receives sanitized payload (answers stripped).               │
│    - Candidate navigates 7 dynamic sections freely.                         │
│    - Autosave via PATCH /api/submissions/[id].                              │
│                                                                             │
│ 3. Final Submission:                                                        │
│    - POST /api/submissions/[id].                                            │
│    - Deterministic auto-grading runs immediately on objective questions.    │
│    - If practical questions exist: status = 'needs_manual_review'.           │
│    - If no practical questions: status = 'ready_to_publish'.                │
│    - Candidate results are NOT published immediately.                       │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          STAGE 2: INSTRUCTOR PHASE                          │
├─────────────────────────────────────────────────────────────────────────────┤
│ 4. Evaluation Queue:                                                        │
│    - Instructor opens /results and selects candidate.                       │
│    - Objective marks and auto-graded results are visible.                   │
│                                                                             │
│ 5. Practical Rubric Assessment:                                             │
│    - Instructor reviews code submissions in dual HTML/CSS tabs.             │
│    - Sandboxed iframe allows interactive verification.                      │
│    - Instructor assigns criterion marks and feedback.                       │
│    - Partial grading can be saved as draft without losing progress.         │
│                                                                             │
│ 6. Finalization & Publication:                                              │
│    - Instructor clicks "Finalize Evaluation" -> status: 'ready_to_publish'. │
│    - Instructor clicks "Publish Result" -> status: 'published'.             │
│    - Result is now unlocked for candidate access.                           │
│                                                                             │
│ 7. Candidate Verification:                                                  │
│    - Candidate visits /results/verify.                                      │
│    - Enters Student Reference Number + Private Access Code.                 │
│    - Rate-limited verification (max 5 failed attempts / 15 min).            │
│    - Candidate downloads official Code Impact Performance Report (PDF).     │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Security Architecture

### 4.1 Credential Derivation & Storage
- **Student Reference Number:** Format `CI-XXXX-XXXX` generated via `crypto.randomBytes()`. Strictly unique across all attempts.
- **Private Access Code:** 8-character cryptographic alphanumeric string (excluding ambiguous characters `0, O, 1, I, l`).
- **Hash Derivation:** Salted password hashing using `scrypt` (`N=16384, r=8, p=1, keylen=64`) with fallback to SHA-256 HMAC where environment restricts scrypt.
- **Plaintext Access Codes:** Never persisted to disk or database. Transmitted to candidate exactly once upon exam commencement.
- **Emergency Regeneration:** Instructors have a privileged action (`action: 'regenerate_access_code'`) to regenerate a candidate's code if lost.

### 4.2 Candidate Payload Sanitization
To prevent client-side inspection vulnerabilities:
- The `/api/exams/[id]` endpoint returns `getStudentExamPayload()`.
- Strips `options.isCorrect` from single-choice and multi-select questions.
- Strips `correctAnswer` and `explanation` from all objective questions.
- Strips hidden unit tests and rubrics.
- Correct answers exist solely on the server and are evaluated server-side.

### 4.3 Brute-Force Rate Limiting
- Both `POST /api/results/verify` and `POST /api/instructor/auth` enforce persistent atomic rate limiting against `public.rate_limit_buckets` (`fn_check_rate_limit`, `fn_record_rate_limit_failure`, `fn_clear_rate_limit`) when the active driver is `supabase`, falling back only in Vitest/non-prod `file`/`memory` mode (`src/lib/security/rate-limiter.ts`).
- Client IP extraction respects Vercel reverse-proxy headers (`x-vercel-forwarded-for` first, then `x-forwarded-for`, `x-real-ip`).
- Candidate verification enforces dual buckets: 5 failed attempts per `(clientIp, reference)` and 20 failed attempts per `clientIp` per 15 minutes (`429 Too Many Requests` + constant-cost dummy `scrypt`).

### 4.4 Server-Verified Instructor Portal Protection
- **Environment-Configured Secret:** `INSTRUCTOR_ACCESS_KEY` is evaluated strictly on the server (never bundled in `NEXT_PUBLIC_*` variables or returned by API responses). Production builds fail closed (`503`) if `INSTRUCTOR_ACCESS_KEY` is missing.
- **Key-Bound Signed Session Cookie:** `POST /api/instructor/auth` validates candidate keys via fixed-length SHA-256 constant-time comparison and sets `ci_instructor_auth` (`HttpOnly`, `SameSite=Lax`, `Secure` in production) signed with HMAC-SHA256 and bound to a key fingerprint (`kf`) so rotating `INSTRUCTOR_ACCESS_KEY` immediately invalidates existing sessions.
- **Defense-in-Depth Enforcement:** Enforced in Next.js Edge middleware (`src/middleware.ts`), Server Component portal layout & `requireInstructorServerSession()` (`src/app/instructor/(portal)/layout.tsx`, `src/lib/security/instructor-server.ts`), and every instructor API endpoint (`/api/exams`, `PUT /api/exams/[id]`, `GET /api/submissions`, `POST /api/submissions/[id]/grade`, `GET /api/reports/[submissionId]?type=instructor`, and privileged fields of `GET /api/submissions/[id]`). Also keeps `SAMPLE_QUESTIONS` strictly server-side (`listApprovedQuestionBankSummaries()`) so `/instructor/exams/new` never ships canonical answer keys or explanations in client bundles.
- **Rate Limiting:** Protects `POST /api/instructor/auth` against brute-force guesses (max 5 failed attempts per 15-minute window per client IP, returning HTTP `429`).

---

## 5. Practical Code Editor & Preview Sandbox

For practical challenges (`practical` question type):
- **Editor:** Dual lightweight native React HTML and CSS editors with functional state updates preserving formatting, line breaks, and sibling tab content plus debounced server persistence.
- **Document Builder (`src/lib/preview/build-preview-document.ts`):** Synchronously produces a complete `<!DOCTYPE html>` document for HTML-only, CSS-only paired with HTML, or combined submissions; escapes `</style>` inside CSS; strips student `<script>` / `on*` handlers; surfaces syntax warnings without crashing the UI; and intercepts preview anchor navigation cleanly.
- **Sandbox Execution (`src/components/exam/live-code-preview.tsx`):** Shared across student taking and instructor grading views inside `<iframe sandbox="allow-scripts">` (isolated opaque origin, no `allow-same-origin`). Explicit "Refresh Preview" increments an iframe remount trigger so identical or edited documents always re-render cleanly.

---

## 6. Official PDF Performance Reporting

Official reports are generated server-side using `jsPDF` (`src/lib/pdf/report-generator.ts`):
- **Brand Compliance:** Strictly branded as **Code Impact**.
- **Student Performance Report:** Includes student credentials, overall score, grade classification, section-by-section breakdown, and category mastery levels.
- **Instructor Audit Log:** Includes complete question-by-question breakdown, candidate answers, rubric criteria marks, and instructor feedback notes.
- **Security Guard:** `/api/reports/[submissionId]?type=student` returns HTTP `401 Unauthorized` without valid `ci_result_auth` or instructor auth, and `403 Forbidden` if `evaluationStatus !== 'published'` or disqualified.

---

## 7. Async Repository Adapter & Fail-Closed Production Architecture

- **Unified Async Facade (`src/lib/data/exam-repository.ts`):** Every method across registration, active session heartbeats/focus events, autosave, finalization, live controls, grading, publication, and reporting is async and routes through `getExamRepositoryAdapter()`.
- **Adapter Implementations:**
  - `SupabasePostgresAdapter` (`src/lib/data/adapters/supabase-postgres-adapter.ts`): Uses server-only `createAdminClient()` (`SUPABASE_SERVICE_ROLE_KEY`), M:N `exam_section_questions` mapping, and 26 transactional PostgreSQL RPCs including optimistic answer-stamp verification (`fn_commit_finalized_submission` with `staleRetry`) so complex 8-type scoring logic stays unified in `evaluator.ts`.
  - `LocalFileExamAdapter` (`src/lib/data/adapters/local-file-adapter.ts`): Dev JSON (`file`) and Vitest (`memory`) adapter that throws immediately if invoked in production.
- **Strict Production Isolation:** `getActivePersistenceDriver()` forces `'supabase'` when `NODE_ENV=production` or `VERCEL=1`, rejects unconfigured/placeholder `SUPABASE_SERVICE_ROLE_KEY`, never falls back silently to `.data/` JSON or `globalThis` on database failures, and is never imported in `'use client'` modules.
