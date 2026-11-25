# Code Impact Exam — Chronological Progress & Milestone Tracker

This document records the chronological development history, completed engineering milestones, bug fixes, architectural refactors, and test verification results for **Code Impact Exam**.

---

## 1. Milestone Status Overview

| Phase / Milestone | Description & Focus | Verification Status |
|---|---|:---:|
| **Phase 0** | Workspace discovery, syllabus inventory across 18 lesson notes | ✅ **COMPLETED** |
| **Priority 1 (M1)** | Question engine, curriculum validator, and question approval state machine | ✅ **COMPLETED** |
| **Priority 2 (M2.1–M2.4)** | Design system, instructor exam wizard, student taking UI, timer, autosave | ✅ **COMPLETED** |
| **Priority 3 (M3.1–M3.3)** | Deterministic evaluation engine, instructor practical grading, PDF reports | ✅ **COMPLETED** |
| **Architecture Redesign (R1–R6)** | 7-section dynamic exam model, 54 curriculum questions, `ordering` question type | ✅ **COMPLETED** |
| **UI/UX Master Audit & Repair** | Custom XSS-safe code renderer, option backticks cleanup, pagination overflow guards | ✅ **COMPLETED** |
| **Lifecycle & Security Refactor** | Anonymous cryptographic credentials, scrypt hashing, Result Access Portal, Supabase DDL | ✅ **COMPLETED** |
| **Testing Dataset & Seeding Tooling** | Idempotent database reset & seed scripts with 10 realistic Indian student attempts (Scenarios A–D) | ✅ **COMPLETED** |
| **Priority 4** | Advanced Cohort Analytics (Item difficulty index, discrimination index) | ⏳ Backlog |
| **Priority 5** | Cloud Database Migration to Live Supabase Instance (When deploying to Vercel) | Planned |

---

## 2. Chronological Development History

### Phase 0 — Project Discovery & Curriculum Audit ✅
- Inspected the repository and cataloged all 18 teaching lesson files in `notes/`.
- Audited 112 discrete learning concepts spanning HTML Foundations (Days 00–04) and Modern CSS (Days 05–15).
- Established strict brand compliance: **Code Impact** only (never "Code Impact Academy").
- Confirmed that JavaScript is strictly excluded from the initial examination scope.

### Priority 1 — Question Engine & Validation ✅
- Authored strict TypeScript type contracts in `src/types/question.ts`.
- Implemented `src/lib/curriculum/curriculum-validator.ts` verifying that every question maps directly to a valid markdown file and section heading in `notes/`.
- Implemented question workflow state machine (`draft` $\rightarrow$ `approved` / `rejected` $\rightarrow$ `archived`).
- Built initial deterministic evaluation logic for single-choice, multi-select, predict-output, find-error, code-completion, and matching questions.
- Added 28 unit tests passing under Vitest.

### Priority 2 — Examination Experience & State Management ✅
- **M2.1: Foundation & Design System:** Next.js App Router, React 19, TypeScript 5, Tailwind CSS with design tokens, vector SVG logo assets in `public/brand/`.
- **M2.2: Instructor Examination Creation:** Wizard interface at `/instructor/exams/new` supporting draft/published status, custom durations, and question assignment.
- **M2.3: Student Taking Experience:** Examination player at `/exam/[id]/take` with real-time countdown timer synchronized with server deadline, visual red pulse warning when $< 5$ minutes remain, question status grid (Answered, Unanswered, Marked for Review), and dual HTML/CSS code editors with sandboxed live preview.
- **M2.4: State & Submission:** Server-authoritative submission deadline enforcement, debounced autosave pipeline, duplicate submission prevention, and automatic evaluation trigger.

### Priority 3 — Evaluation & Reporting ✅
- **M3.1: Automatic Evaluation Engine:** Deterministic auto-scoring for all objective questions, topic-wise strength ($\ge 80\%$) and revision ($< 50\%$) calculations, and curriculum-traced revision recommendations.
- **M3.2: Instructor Grading Suite:** `/instructor/submissions/[id]` portal with candidate metadata audit, side-by-side HTML/CSS review, sandboxed live preview, rubric scoring, and finalized result locking.
- **M3.3: Professional Downloadable PDF Reports:** Server-side binary PDF generation via `jsPDF` for both Student Performance Reports and confidential Instructor Audit Sheets. Direct API streaming at `/api/reports/[submissionId]`.

### Architecture Redesign (R1–R6) ✅
- **R1: Extensible Domain & Type System:** Added the `ordering` question type, dynamic `ExamSection` model, and multi-language `QuestionDomain` union (`html`, `css`, `c`, `cpp`, `java`, `python`).
- **R2: Data Layer Adapter:** Updated `ExamRepository` with backward compatibility wrapping legacy flat exams into dynamic sections.
- **R3: Question Bank Expansion:** Expanded the question bank from 20 to 54 authoritative questions, achieving 100% curriculum coverage across all 18 lesson notes.
- **R4: Free Section Navigation:** Enabled free bidirectional section switching with section pacing targets and question status badges.
- **R5: Evaluation & Section Breakdown:** Added section-by-section marks tallying in reports and PDF header banners.
- **R6: Automated Verification:** 51 passing unit tests and 0 TypeScript errors.

### UI/UX Master Audit & Quality Hardening ✅
- **Custom Native Content Pipeline:** Replaced vulnerable third-party markdown renderers with native React `<QuestionContent>`, `<CodeBlock>`, and `<InlineContent>` with HTML/CSS token styling and zero external runtime dependencies.
- **Code Fences Fix (DEF-01):** Fixed multi-block markdown code parsing on Question 47 (`CSS-D11-S04-001`).
- **Option Backticks Stripped (DEF-02):** Formatted raw backtick strings into styled inline code badges across 65+ question choices.
- **Duplicate Code Suppression (DEF-03):** Intelligently suppressed redundant code block display when the question statement already embed syntax.
- **PDF Page Overflow Guard (DEF-04):** Added dynamic height calculation and automated page breaks (`checkPageBreak`) to prevent table headers overlapping margins.
- **Mobile Question Navigator (DEF-05):** Added collapsible toggle button for screen widths $< 1024$px.
- **Touch Targets Enhanced (DEF-06):** Guaranteed minimum 36px touch targets on reordering buttons with explicit focus-visible rings for WCAG 2.1 AA compliance.
- **Branded 404 Route:** Custom 404 handler in `src/app/not-found.tsx`.

### Lifecycle & Security Architecture Refactor ✅
- **Cryptographic Anonymous Credentials:** Student Reference Number (`CI-YYYY-XXXXX`, 32-char alphabet, collision retry loop) and Private Access Code (`XXXX-XXXX`, 40-bit entropy).
- **Password Hashing & Constant-Time Auth:** RFC 7914 memory-hard `scrypt` hashing with unique 16-byte cryptographic salt; constant-time `crypto.timingSafeEqual` authentication. Plaintext access code is never stored in DB or local persistence.
- **Dedicated Credential Screen:** On exam start, displays dedicated credential screen with dual copy buttons, "Copy Both" shortcut, and acknowledgment checkbox before taking exam.
- **Submission Confirmation Screen:** Upon finishing exam, displays in-page confirmation screen with Student Reference Number, submission receipt timestamp, and clear notice that results require instructor grading. Eliminates provisional score leaks.
- **Instructor Rubric Assessment & Lifecycle:**
  - Rubric draft saving per practical question.
  - Finalization gate: requires all practical questions to have rubric grades before `evaluationStatus: 'ready_to_publish'`.
  - Publishing gate: `publishResult` transitions status to `'published'`, records timestamp, and sets `resultVersion: 1`.
  - Reopen for correction: transitions back to `'under_review'` and increments `resultVersion`.
  - Access code regeneration: instructor can generate fresh access code with 1-time display modal banner and auto-copy.
- **Student Result Access Portal (`/check-result`):**
  - Secure entry form for Student Reference Number + Private Access Code.
  - Rate limiting (5 attempts per 15 min per IP/reference).
  - Clear "Under Evaluation" state if exam is unpublished.
  - Official Scorecard with metrics, practical rubric criteria feedback, section breakdown, and PDF download when published.
- **PDF Report Security & Format Polish:**
  - Enforced 403 Forbidden gate on student PDF route if exam is unpublished.
  - Student and instructor PDF headers prominently feature Student Reference Number.
  - Clean pagination guards for instructor feedback and multi-section tables.
- **Production Supabase / PostgreSQL Migration Schema:**
  - Full declarative SQL schema in `supabase/migrations/20261124000001_initial_schema.sql` covering `exams`, `exam_sections`, `questions`, `examination_submissions`, `result_access_credentials`, `student_answers`, `practical_grades`, and `audit_log`.
  - Strict Row-Level Security (RLS) policies completely isolating access credentials from public anon key.
  - `.env.example` documenting Supabase credentials and security secrets.

### Testing Dataset & Seeding Tooling ✅
- **Safe Reset Script (`npm run db:reset:test`):** Creates timestamped archives in `.data/backup/` before clearing test attempts.
- **Repeatable Seed Script (`npm run db:seed:test`):** Generates 10 realistic Indian student attempts across 4 grading scenarios:
  - Scenario A: Aarav Sharma, Aditi Verma, Rahul Patel (Awaiting practical evaluation).
  - Scenario B: Priya Singh, Arjun Mehta (Partially graded drafts).
  - Scenario C: Sneha Gupta, Rohan Jain (Finalized, unpublished).
  - Scenario D: Ananya Mishra (98% Pass), Karan Yadav (76% Pass), Neha Tiwari (44% Needs Revision) (Published results).
- **Automated Workflow Verification (`scripts/verify-testing-workflow.ts`):** 15-step integration test validating rubric draft saving, reload persistence, publishing gates, candidate verification, and PDF generation.

---

## 3. Automated Test Verification Results

All 68 unit, integration, and lifecycle tests pass:
- `tests/question-engine.test.ts`: **31 passed**
- `tests/credentials.test.ts`: **16 passed**
- `tests/question-content.test.ts`: **8 passed**
- `tests/evaluation-reporting.test.ts`: **6 passed**
- `tests/exam-workflow.test.ts`: **5 passed**
- `tests/submission-flow.test.ts`: **1 passed**
- `tests/lifecycle.test.ts`: **1 passed** (End-to-End full lifecycle)
- **Total: 68 passed (0 failures across 7 test suites)**
- **TypeScript Typecheck:** 0 errors (`tsc --noEmit`)
- **Next.js Production Build:** 17/17 routes compiled cleanly
