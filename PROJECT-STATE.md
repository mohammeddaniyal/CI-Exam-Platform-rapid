# Code Impact Exam — Authoritative Project State

**Verification Date:** November 27, 2026  
**Status:** Feature-Complete Core Lifecycle + Pre-Deployment Security, Preview & Official Report Authorization Ready  
**Repository Branch:** `main`  
**Automated Tests:** 106/106 Passed (13/13 Suites) | **TypeScript Typecheck:** 0 Errors | **Production Build:** 21 Routes + Middleware Compiled Cleanly

---

## 1. Executive Summary

The **Code Impact Exam** platform has completed all foundational and advanced development milestones for its core examination lifecycle. The system provides complete, end-to-end functionality for:
- Anonymous candidate registration with cryptographic credentials.
- Examination taking with synchronized countdown timers, free section navigation, autosave, and dual HTML/CSS editors with live preview.
- Deterministic objective auto-scoring across 8 question types.
- Two-stage instructor practical grading, rubric draft saving, finalization, and publication gating.
- Secure, rate-limited Student Result Access Portal (`/check-result`).
- High-fidelity server-side binary PDF generation for Student Diagnostic Reports and Instructor Audit Sheets.
- Server-verified Instructor Access Key authentication (`ci_instructor_auth` HttpOnly cookie) gating all `/instructor/**` routes and instructor APIs.
- Repeatable, idempotent development database seeding with 3 intentional test scenarios (Completed Student, Pending Practical Evaluation, and Mixed Performance).

---

## 2. Feature Implementation Status

### 2.1 Question & Examination Engine (100% Complete — 60-Minute / 100-Mark Blueprint)
- [x] **59-Question Bank + 60-Minute / 100-Mark Active Exam:** Full bank preserved as `status: 'approved'` in `src/data/sample-questions.ts`, partitioned by `src/data/exam-blueprint.ts` into the beginner **60-minute, 100-mark** active exam (`exam-html-css-foundations`): **30 selected objective questions** (**70 marks**, ~31.4 min active / ~35 min paced) across Sections 1–6 plus **5 beginner concept-based practical challenges** (**30 marks**, 25 min paced: `HTML-D02-S04-001`, `HTML-D04-S02-002`, `CSS-D06-S03-003`, `CSS-D09-S04-003`, `CSS-D12-S02-002`), while **21 unused objective questions** and **3 retired legacy practicals** (`HTML-D04-S01-001`, `CSS-D12-S02-001`, `CSS-D09-S01-001`) remain in the bank for custom exams and backward compatibility.
- [x] **7 Dynamic Sections:** HTML Fundamentals (5 Qs, 10m), Semantics & Forms (4 Qs, 11m), CSS Selectors (4 Qs, 10m), Box Model & Display (5 Qs, 13m), Layout Systems Flex & Grid (6 Qs, 13m), Positioning & Modern CSS (6 Qs, 13m), and Practical Coding Challenges (5 Qs, 30m).
- [x] **Dual Starter Scaffolding & Practical Evaluation Distinction:** Added `starterHtml` / `starterCss` support across `Question`, `SanitizedQuestion`, `getStudentExamPayload()`, and `/exam/[id]/take` so beginners get pre-populated HTML and CSS in the right tabs; updated `evaluator.ts` so unattempted practical challenges remain pending instructor review (`isPendingReview: true`) without being treated as finalized zero and stay cleanly distinguishable under `unansweredCount` vs. `incorrectCount`.
- [x] **Code-Completion Leak Remediation:** Fixed 4 excluded bank `code-completion` items whose `starterCode` previously leaked exact `correctAnswer` text.
- [x] **8 Supported Question Types:**
  1. `single-choice` (Exact match)
  2. `multi-select` (All-or-nothing scoring)
  3. `predict-output` (Exact match / normalized code output)
  4. `find-error` (Diagnostic code inspection)
  5. `code-completion` (Normalized string comparison)
  6. `matching` (Proportional matching)
  7. `ordering` (Exact procedural sequence match)
  8. `practical` (Criteria rubric with instructor evaluation)
- [x] **Curriculum Traceability Validator:** Enforces source note existence and section heading mapping (`src/lib/curriculum/curriculum-validator.ts`).
- [x] **Extensible Question Domains:** Core `html` and `css` domains with architectural extensibility for future programming languages.

### 2.2 Student Identity & Security (100% Complete)
- [x] **Cryptographic Student Reference Number:** `CI-{YEAR}-{XXXXX}` using 32-character unambiguous alphabet (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ`) with collision retry loop (up to 15 attempts).
- [x] **Private Access Code:** `XXXX-XXXX` (~40 bits entropy) generated from unambiguous alphabet.
- [x] **Memory-Hard RFC 7914 scrypt Hashing:** $N=16384, r=8, p=1$ with fresh 16-byte random salt. Constant-time verification using `crypto.timingSafeEqual`.
- [x] **Zero Plaintext Access Code Persistence:** Plaintext code is returned strictly once upon generation; only hash and salt are saved in database or persistence.
- [x] **Dedicated Credential Display Screen:** Renders dual cards with Reference Number, Private Access Code, individual copy buttons, "Copy Both" shortcut, acknowledgment checkbox, and tab-scoped session recovery.

### 2.3 Student Examination Experience (100% Complete)
- [x] **Synchronized Countdown Timer:** Server deadline calculation (`deadlineAt = startedAt + duration`) with visual red pulse warning when $< 5$ minutes remain.
- [x] **Question Navigator Grid:** Bidirectional navigation with visual status badges (Answered, Unanswered, Marked for Review, Current Question).
- [x] **Debounced Autosave:** Answers automatically synced to `/api/submissions/[id]` on change.
- [x] **Dual Practical Code Editors & Reliable Sandboxed Preview:** Dedicated HTML and CSS native editors paired with shared `<LiveCodePreview />` (`src/components/exam/live-code-preview.tsx`) and `buildPreviewDocument()` (`src/lib/preview/build-preview-document.ts`) rendering complete non-empty `srcDoc` documents inside `<iframe sandbox="allow-scripts">` (zero initial blank-frame mount bug, live debounced updates across HTML/CSS tabs without state loss, forced iframe refresh trigger, CSS `</style>` escaping, and non-blocking syntax diagnostics).
- [x] **In-Page Submission Confirmation Screen:** Replaces provisional score leakage with a clean confirmation banner, Reference Number, copy button, timestamp, and clear notice that practical coding challenges require instructor grading.

### 2.4 Instructor Workspace & Grading Suite (100% Complete)
- [x] **Server-Verified Access Key Protection:** Dedicated sign-in portal (`/instructor/login`) backed by `POST /api/instructor/auth` with fixed-length SHA-256 constant-time key verification against server-only `INSTRUCTOR_ACCESS_KEY` (fail-closed `503` in production if unset), key-rotation-bound HMAC-SHA256 `ci_instructor_auth` `HttpOnly` cookie, brute-force IP rate limiting (`429`), Next.js Edge middleware + Server Component portal guards, Sign Out (`DELETE /api/instructor/auth`), fail-closed `401` enforcement across all instructor API endpoints, and strict scoping of `GET /api/submissions/[id]` so non-instructor callers cannot access exam answer keys or unpublished scores.
- [x] **Submissions Dashboard (`/instructor/submissions`):** Filter by status (`All`, `Pending Practical`, `Ready to Publish`, `Published`), search by candidate name, email, ID, or Reference Number.
- [x] **Instructor Grading Portal (`/instructor/submissions/[id]`):** Candidate metadata audit, side-by-side HTML/CSS review, sandboxed preview, and collapsible objective question audit sheet.
- [x] **Predefined Rubric Criteria Form:** Numerical input per criterion bounded strictly by `maxMarks` (rejects negative numbers and marks exceeding maximum).
- [x] **Rubric Draft Saving:** Instructors can grade individual practical questions, save drafts, navigate away, and resume grading later without losing work.
- [x] **Finalization Gate:** Enforces that all practical challenges have received rubric marks before transitioning status to `ready_to_publish`.
- [x] **Publication Gate:** Transitions status to `published`, records `publishedAt`, and sets `resultVersion = 1`.
- [x] **Reopen for Correction:** Transitions published result back to `under_review` and increments `resultVersion`.
- [x] **One-Time Access Code Regeneration:** Generates a new access code with a prominent golden modal banner and copy button for direct candidate communication.

### 2.5 Student Result Access Portal (100% Complete)
- [x] **Standalone Portal (`/check-result`):** Clean credential entry form for Student Reference Number and Private Access Code.
- [x] **Brute-Force Rate Limiting:** Maximum 5 failed attempts per 15 minutes per IP/reference.
- [x] **Secure "Under Evaluation" State:** For unfinalized or unpublished exams, displays student details and status notice with zero score leakage.
- [x] **Verified Published Scorecard:** Displays total score, percentage, passed/revision status badge, objective vs practical breakdown, section performance table (with questions, attempted, correct, incorrect, marks, and accuracy percentages), and practical criteria feedback.
- [x] **Official PDF Download:** Direct 1-click download of the official performance report with reference-coded filename.

### 2.6 PDF Report Generation (100% Complete)
- [x] **Student Examination Report (`generateStudentReportPDF`):** Structured 3-page A4 scorecard with reconciled `summary.objective` (30 questions, 70 marks) vs `summary.practical` (5 challenges, 30 marks) counts (`src/lib/evaluation/evaluator.ts`), plain-language narrative and topic diagnostics (`src/lib/pdf/student-report-diagnostics.ts`) merging genuine curriculum aliases under 3 modules with disjoint strengths ($\ge 80\%$) and revision areas ($< 65\%$), atomic short recommendation list placement preventing orphaned Page 3 items, subtle rounded panel cards (~4–6 pt major / ~3–4 pt supporting corners), crisp tabular data, full wrapped rubric criteria and instructor feedback, and uncached pending-review protection (never showing `0 / 30`).
- [x] **Instructor Audit Sheet:** Candidate metadata, submission audit, marks breakdown (auto vs manual), section audit table, and full question/answer audit sheet with official logo.
- [x] **Publication Security Gate:** `/api/reports/[submissionId]?type=student` returns `403 Forbidden` if the exam is not yet published.
- [x] **Official Instructor Authorization Block:** Final authorization card rendered consistently on Page 3 of Student Reports and at the end of Instructor PDFs via `addAuthorizationSection()` reading the root-level `signature.png` (`1536x1024`, exact `3:2` proportions) freshly at generation time without stale caching, displaying **Mohammed Daniyal**, **Lead Instructor & Examination Coordinator**, and **Code Impact**; traced for Next.js deployment in `next.config.js` (`outputFileTracingIncludes`).
- [x] **Layout & Pagination Guards:** Dynamic height calculation (`checkPageBreak`) prevents multi-section tables, feedback text, short recommendation groups, and authorization blocks from splitting across page margins, with metadata title wrapping preventing overlap on Page 1.

### 2.7 Brand Identity & UI/UX Refinement (100% Complete)
- [x] **Official Brand Identity:** Canonical palette `#05192F` (Prussian Navy), `#FF5800` (Electric Impact Orange), `#005075` (Oceanic Steel).
- [x] **Official Vector & Raster Assets:** Embedded authentic 479×478 logo into `public/brand/logo.png`, `public/favicon.png`, and base64 embedded in PDF generator.
- [x] **Instructor Code Review Suite:** Native `CodeReviewViewer` component featuring syntax highlighting, line numbers, word-wrap toggle, and non-destructive code formatting.
- [x] **Section Performance Audit:** Complete question count calculation (`attemptedCount`, `unansweredCount`, `correctCount`, `incorrectCount`, `marksAwarded`, `marksAvailable`, `percentage`) across all 7 examination sections.

### 2.8 Database Seeding & Testing Tooling (100% Complete)
- [x] **Safe Reset Command:** `npm run db:reset:test` creates automated backups in `.data/backup/` and cleans submission stores (enforces non-production).
- [x] **Repeatable 3-Scenario Seed Command:** `npm run db:seed:test` (`src/lib/testing/dev-scenarios.ts` + `scripts/seed-test-db.ts`) removes stale fixtures and seeds **3 intentional test scenarios** matching the 100-mark exam: Scenario A (Completed Student, published), Scenario B (Pending Practical Evaluation with mixed correct/incorrect/unanswered objective items, unpublished), and Scenario C (Mixed Performance with partial practical marks, published). Never auto-seeds dummy student submissions in production (`NODE_ENV === 'production'`).
- [x] **Local Credentials Storage:** Generates `.test-credentials.json` (Git-ignored).
- [x] **Vitest Test Isolation:** `ExamRepository` automatically isolates automated tests to in-memory stores, preventing test runs from polluting development JSON files.

---

## 3. Database & Persistence Architecture

### 3.1 Local Development Mode (Currently Active)
- **Engine:** In-Memory store (`globalThis.__codeImpactExamStores`) backed by local JSON files in `.data/`.
- **Files:**
  - `.data/exams.json`: Stores active examinations.
  - `.data/submissions.json`: Stores candidate submissions, answers, and rubric grades.
- **Environment:** Node.js development server (`NODE_ENV !== 'production'`).

### 3.2 Supabase Client Infrastructure (Initialized) & Production Schema (Pending Migration)
- **Client Packages:** `@supabase/supabase-js` (`^2.119.2`) and `@supabase/ssr` (`^0.12.7`) installed.
- **SSR Helpers (`src/utils/supabase/`):**
  - `config.ts`: Non-secret environment configuration validation (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
  - `client.ts`: Reusable browser client (`createBrowserClient` with singleton caching) for Client Components.
  - `server.ts`: Per-request Next.js 15 async server client (`createServerClient` with `await cookies()` `getAll`/`setAll`).
  - `health.ts` + `src/app/api/health/supabase/route.ts` (`GET /api/health/supabase`): Safe 4-stage connection verifier distinguishing configuration detection, client initialization, live service reachability, and table query execution without creating tables or exposing secrets.
- **Middleware Decision:** Preserved `src/middleware.ts` strictly for the existing instructor access-key guard; Supabase Auth and session-refresh middleware are not used.
- **Live Verification Status:** Verified against the configured Supabase project (`service_reachable_no_tables` — configuration detected, client initialized, Supabase service reachable, `databaseQueryExecuted: false` with `PGRST205` because no schema tables have been created yet).
- **Production Engine (Planned Migration):** Supabase PostgreSQL with Row-Level Security (RLS).
- **Migration:** `supabase/migrations/20261124000001_initial_schema.sql`.
- **Tables Defined:**
  - `exams` (id, title, duration, marks, passing_percentage, status, timestamps)
  - `exam_sections` (id, exam_id, title, order_num, questions_count, marks_available)
  - `questions` (id, exam_id, section_id, type, domain, topic, concept, marks, grading_type, content, correct_answer, explanation, practical_criteria)
  - `examination_submissions` (id, exam_id, student_name, student_email, student_reference, status, evaluation_status, marks_obtained, auto_marks, manual_marks, percentage, passed, is_pending_review, finalized_at, published_at, result_version)
  - `result_access_credentials` (id, submission_id, student_reference, access_code_hash, access_code_salt, failed_attempts, last_failed_at)
  - `student_answers` (id, submission_id, question_id, value, marked_for_review, time_spent_seconds)
  - `practical_grades` (id, submission_id, question_id, criteria_marks, marks_awarded, max_marks, feedback, graded_by)
  - `audit_log` (id, submission_id, action, actor, details, created_at)
- **RLS Policies:** Public can read published exams; candidates manage own attempts via backend API; credentials table is strictly restricted to `service_role`.

---

## 4. Quality Assurance & Verification Metrics

| Metric | Result | Target | Status |
|---|---|---|---|
| **Vitest Test Suites** | 13 / 13 suites passed | 13 suites | ✅ 100% Pass |
| **Individual Unit Tests** | 106 / 106 tests passed | 106 tests | ✅ 100% Pass |
| **TypeScript Typecheck** | 0 errors (`tsc --noEmit`) | 0 errors | ✅ 100% Clean |
| **Next.js Production Build** | Compiled cleanly (21 routes + Middleware) | All routes | ✅ 100% Clean |
| **Live Security & Preview Audit** | 10 / 10 live HTTP & headless Chromium checks passed | All checks | ✅ Verified Clean |

---

## 5. Immediate Next Priorities (Backlog / Future Enhancements)

1. **Priority 4 — Advanced Analytics (Future Milestone):**
   - Cohort-level performance dashboards (item difficulty index, discrimination index, most frequently missed concepts).
2. **Priority 5 — Cloud Database Deployment (When Ready to Ship to Vercel):**
   - Apply `supabase/migrations/20261124000001_initial_schema.sql` to live hosted Supabase instance.
   - Configure Supabase environment variables and `INSTRUCTOR_ACCESS_KEY` in Vercel.
3. **Multi-Instructor Authentication (Optional Future):**
   - Transition instructor portal from single server-configured access-key authentication to Supabase Auth if multiple instructor accounts are required.

---

## 6. Authoritative Documentation Index

All technical and architectural documentation is organized cleanly in root and `docs/`:
- [README.md](README.md) — Developer onboarding & local environment setup.
- [AGENTS.md](AGENTS.md) — Operational guidelines and session protocols for AI coding agents.
- [DECISIONS.md](DECISIONS.md) — Permanent record of 26 ratified architectural decisions.
- [PROGRESS.md](PROGRESS.md) — Chronological milestone tracker and test results.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design, two-phase grading lifecycle, and security model.
- [docs/DATABASE.md](docs/DATABASE.md) — Dual persistence architecture: local file store and Supabase schema.
- [docs/API-REFERENCE.md](docs/API-REFERENCE.md) — Complete REST API reference, request/response formats, and security rules.
- [docs/EXAMINATION-BLUEPRINT.md](docs/EXAMINATION-BLUEPRINT.md) — 60-minute / 100-mark exam blueprint (30 objective Qs / 70m / ~35 min + 5 practicals / 30m / ~25 min).
- [docs/CURRICULUM-COVERAGE.md](docs/CURRICULUM-COVERAGE.md) — Active exam vs. reusable bank curriculum traceability across all 18 `notes/` files.
- [docs/CURRICULUM-INVENTORY.md](docs/CURRICULUM-INVENTORY.md) — 18-lesson curriculum inventory and pedagogical boundaries.
- [docs/UI-UX-GUIDELINES.md](docs/UI-UX-GUIDELINES.md) — Design tokens, color system, typography, and component standards.
