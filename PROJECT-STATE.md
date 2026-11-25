# Code Impact Exam — Authoritative Project State

**Verification Date:** November 25, 2026  
**Status:** Feature-Complete Core Lifecycle (100% Verified)  
**Repository Branch:** `main`  
**Automated Tests:** 68/68 Passed | **TypeScript Typecheck:** 0 Errors | **Production Build:** 17/17 Routes Compiled Cleanly

---

## 1. Executive Summary

The **Code Impact Exam** platform has completed all foundational and advanced development milestones for its core examination lifecycle. The system provides complete, end-to-end functionality for:
- Anonymous candidate registration with cryptographic credentials.
- Examination taking with synchronized countdown timers, free section navigation, autosave, and dual HTML/CSS editors with live preview.
- Deterministic objective auto-scoring across 8 question types.
- Two-stage instructor practical grading, rubric draft saving, finalization, and publication gating.
- Secure, rate-limited Student Result Access Portal (`/check-result`).
- High-fidelity server-side binary PDF generation for Student Diagnostic Reports and Instructor Audit Sheets.
- Repeatable, idempotent database seeding with 10 realistic Indian student attempts across Scenarios A, B, C, and D.

---

## 2. Feature Implementation Status

### 2.1 Question & Examination Engine (100% Complete)
- [x] **54 Pre-Seeded Authoritative Questions:** Fully verified against the 18 lesson notes in `notes/`.
- [x] **7 Dynamic Sections:** Grouped pedagogically into HTML Fundamentals, Semantics & Forms, CSS Selectors, Box Model, Flexbox & Grid, Positioning & Modern Features, and Practical Challenges.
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
- [x] **Dual Practical Code Editors:** Dedicated HTML and CSS syntax containers with live sandboxed `<iframe>` preview (`sandbox="allow-scripts"`).
- [x] **In-Page Submission Confirmation Screen:** Replaces provisional score leakage with a clean confirmation banner, Reference Number, copy button, timestamp, and clear notice that practical coding challenges require instructor grading.

### 2.4 Instructor Workspace & Grading Suite (100% Complete)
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
- [x] **Verified Published Scorecard:** Displays total score, percentage, passed/revision status badge, objective vs practical breakdown, section performance bar chart, and practical criteria feedback.
- [x] **Official PDF Download:** Direct 1-click download of the official performance report.

### 2.6 PDF Report Generation (100% Complete)
- [x] **Student Performance Report:** Candidate name, Student Reference Number, exam metadata, score cards, topic breakdown table, diagnostic insights (strengths $\ge 80\%$, revision areas $< 50\%$), curriculum-traced revision recommendations, and question evaluation sheet.
- [x] **Instructor Audit Sheet:** Candidate metadata, submission audit, marks breakdown (auto vs manual), and full question/answer audit sheet.
- [x] **Publication Security Gate:** `/api/reports/[submissionId]?type=student` returns `403 Forbidden` if the exam is not yet published.
- [x] **Layout & Pagination Guards:** Dynamic height calculation (`checkPageBreak`) prevents multi-section tables and feedback text from bleeding over page margins.

### 2.7 Database Seeding & Testing Tooling (100% Complete)
- [x] **Safe Reset Command:** `npm run db:reset:test` creates automated backups in `.data/backup/` and cleans submission stores (enforces non-production).
- [x] **Repeatable Seed Command:** `npm run db:seed:test` generates 10 realistic Indian student attempts across Scenarios A, B, C, and D.
- [x] **Local Credentials Storage:** Generates `.test-credentials.json` and `TEST-DATA-GUIDE.md` (Git-ignored).
- [x] **Vitest Test Isolation:** `ExamRepository` automatically isolates automated tests to in-memory stores, preventing test runs from polluting development JSON files.

---

## 3. Database & Persistence Architecture

### 3.1 Local Development Mode (Currently Active)
- **Engine:** In-Memory store (`globalThis.__codeImpactExamStores`) backed by local JSON files in `.data/`.
- **Files:**
  - `.data/exams.json`: Stores active examinations.
  - `.data/submissions.json`: Stores candidate submissions, answers, and rubric grades.
- **Environment:** Node.js development server (`NODE_ENV !== 'production'`).

### 3.2 Production Mode (Ready for Deployment)
- **Engine:** Supabase PostgreSQL with Row-Level Security (RLS).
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
| **Vitest Test Suites** | 7 / 7 suites passed | 7 suites | ✅ 100% Pass |
| **Individual Unit Tests** | 68 / 68 tests passed | 68 tests | ✅ 100% Pass |
| **TypeScript Typecheck** | 0 errors (`tsc --noEmit`) | 0 errors | ✅ 100% Clean |
| **Next.js Production Build** | Compiled in 1.5s (17/17 routes) | 17 routes | ✅ 100% Clean |
| **Known Bugs** | 0 known defects | 0 defects | ✅ Verified Clean |

---

## 5. Immediate Next Priorities (Backlog / Future Enhancements)

1. **Priority 4 — Advanced Analytics (Future Milestone):**
   - Cohort-level performance dashboards (item difficulty index, discrimination index, most frequently missed concepts).
2. **Priority 5 — Cloud Database Deployment (When Ready to Ship to Vercel):**
   - Apply `supabase/migrations/20261124000001_initial_schema.sql` to live hosted Supabase instance.
   - Configure Supabase environment variables in Vercel.
3. **Multi-Instructor Authentication (Optional Future):**
   - Transition instructor portal from simple password authentication to Supabase Auth if multiple instructor accounts are required.

---

## 6. Authoritative Documentation Index

All technical and architectural documentation is organized cleanly in root and `docs/`:
- [README.md](README.md) — Developer onboarding & local environment setup.
- [AGENTS.md](AGENTS.md) — Operational guidelines and session protocols for AI coding agents.
- [DECISIONS.md](DECISIONS.md) — Permanent record of 21 ratified architectural decisions.
- [PROGRESS.md](PROGRESS.md) — Chronological milestone tracker and test results.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design, two-phase grading lifecycle, and security model.
- [docs/DATABASE.md](docs/DATABASE.md) — Dual persistence architecture: local file store and Supabase schema.
- [docs/API-REFERENCE.md](docs/API-REFERENCE.md) — Complete REST API reference, request/response formats, and security rules.
- [docs/EXAMINATION-BLUEPRINT.md](docs/EXAMINATION-BLUEPRINT.md) — 54 questions, 7 sections, 100 marks, and timing specifications.
- [docs/CURRICULUM-COVERAGE.md](docs/CURRICULUM-COVERAGE.md) — 112 concepts mapped to syllabus notes and question IDs.
- [docs/CURRICULUM-INVENTORY.md](docs/CURRICULUM-INVENTORY.md) — 18-lesson curriculum inventory and pedagogical boundaries.
- [docs/UI-UX-GUIDELINES.md](docs/UI-UX-GUIDELINES.md) — Design tokens, color system, typography, and component standards.
