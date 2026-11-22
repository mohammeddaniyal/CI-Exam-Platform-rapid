# Code Impact Exam — Implementation Plan

---

## Phase 0 — Project Discovery ✅

**Status: Complete**

| Task | Status |
|---|---|
| Inspect workspace structure | ✅ |
| Read all 18 teaching note files | ✅ |
| Build curriculum inventory | ✅ |
| Identify assessable concepts | ✅ |
| Identify non-assessable concepts | ✅ |
| Create project documentation | ✅ |

**Completion criteria:** All documentation files created and reviewed.

---

## Phase 1 — Assessment Design

**Goal:** Finalize the question engine and prepare sample questions.

| Task | Description | Acceptance Criteria |
|---|---|---|
| 1.1 | Finalize question data structure | TypeScript types defined, validated against all 7 question types |
| 1.2 | Create sample questions (3–5 per topic area) | At least 30 sample questions covering HTML and CSS, all question types represented |
| 1.3 | Define evaluation rules implementation | Evaluation function spec for each question type |
| 1.4 | Define marking criteria for practical questions | Checklist template with scoring rubric |
| 1.5 | Validate question traceability | Every sample question maps to a specific source file and section |

**Completion criteria:** Sample question bank validated, evaluation rules documented, ready for implementation.

---

## Phase 2 — Product & Technical Design

**Goal:** Finalize screens, database, and architecture before coding.

| Task | Description | Acceptance Criteria |
|---|---|---|
| 2.1 | Set up Next.js project with TypeScript, Tailwind, shadcn/ui | Project runs locally with base configuration |
| 2.2 | Configure Supabase project and database schema | Tables created, RLS policies defined, migrations committed |
| 2.3 | Implement instructor authentication | Simple password auth working with server-side validation |
| 2.4 | Create TypeScript type definitions | All types from question engine and architecture defined |
| 2.5 | Set up project structure (directories, layouts, routing) | App router structure matches architecture doc |

**Completion criteria:** Project scaffolded, database ready, auth working, types defined.

---

## Phase 3 — Application Implementation

**Goal:** Build the core application screens and functionality.

### Phase 3A — Question Management

| Task | Description | Acceptance Criteria |
|---|---|---|
| 3A.1 | Question bank list view with filters | Instructor can view, search, and filter questions |
| 3A.2 | Manual question creation form | All 7 question types can be created with full metadata |
| 3A.3 | Question editing | Draft and approved questions can be edited |
| 3A.4 | Question approval workflow | Instructor can approve/reject questions with status tracking |
| 3A.5 | Question import (JSON) | Valid JSON files can be imported into the question bank |
| 3A.6 | AI question generation (optional) | If API key configured, generate candidate questions from selected topics |

### Phase 3B — Examination Management

| Task | Description | Acceptance Criteria |
|---|---|---|
| 3B.1 | Examination creation form | Create exam with title, description, instructions, duration |
| 3B.2 | Question selection for exam | Select from approved questions, configure order |
| 3B.3 | Examination preview | Instructor can preview the exam as a student would see it |
| 3B.4 | Examination publishing | Generate unique link, change status to published |
| 3B.5 | Examination management | List exams, close exams, view submission count |

### Phase 3C — Student Examination Interface

| Task | Description | Acceptance Criteria |
|---|---|---|
| 3C.1 | Examination landing page | Shows exam info, collects student details |
| 3C.2 | Instructions page | Displays rules, start button |
| 3C.3 | Question display (all types) | Each question type renders correctly with interaction |
| 3C.4 | Question navigation panel | Numbered buttons with answered/unanswered/review indicators |
| 3C.5 | Countdown timer | Accurate timer, warning at 5 minutes, auto-submit at expiry |
| 3C.6 | Answer autosaving | Answers saved on change (server or local + sync) |
| 3C.7 | Mark for review | Toggle review status per question |
| 3C.8 | Code editor (Monaco) | For code-completion and practical questions |
| 3C.9 | HTML/CSS preview (sandboxed) | Live preview in iframe for practical questions |
| 3C.10 | Submission flow | Confirmation dialog, server-side finalization, duplicate prevention |
| 3C.11 | Page refresh persistence | Answers survive browser refresh |

**Completion criteria:** Complete instructor and student workflows functional.

---

## Phase 4 — Evaluation & Reporting

**Goal:** Implement deterministic evaluation and PDF reports.

| Task | Description | Acceptance Criteria |
|---|---|---|
| 4.1 | Evaluation engine | Auto-grades all auto-gradable question types correctly |
| 4.2 | Manual evaluation interface | Instructor can mark practical questions with criteria checklist |
| 4.3 | Results page (student) | Score summary displayed after submission |
| 4.4 | Student performance PDF | Professional PDF with all required sections, downloadable |
| 4.5 | Instructor PDF report | Detailed PDF with full answers and evaluation, downloadable |
| 4.6 | Topic-wise analysis | Scores broken down by domain and topic |
| 4.7 | Strengths/weaknesses/recommendations | Auto-generated based on topic scores |
| 4.8 | Report testing | Both PDFs tested for formatting, page breaks, all edge cases |

**Completion criteria:** Both PDFs generate correctly for all question types and edge cases.

---

## Phase 5 — Persistence, Security & Deployment

**Goal:** Final integration, security hardening, and production deployment.

| Task | Description | Acceptance Criteria |
|---|---|---|
| 5.1 | RLS policies implementation | All tables protected, students can't access other students' data |
| 5.2 | Correct answer protection | Verified that correct answers are never sent to client during exam |
| 5.3 | End-to-end testing | Complete workflow tested: create questions → create exam → publish → take exam → submit → evaluate → download reports |
| 5.4 | Edge case handling | Network interruption recovery, timer edge cases, concurrent submissions |
| 5.5 | Performance optimization | Reasonable load times, efficient queries |
| 5.6 | Deploy to Vercel | Production deployment with environment variables |
| 5.7 | Production smoke test | Full workflow verified on production |

**Completion criteria:** Application deployed, secure, and fully functional in production.

---

## Milestone Summary

| Milestone | Deliverable | Estimated Effort |
|---|---|---|
| M0 | Project documentation complete | ✅ Done |
| M1 | Assessment design validated | Small |
| M2 | Project scaffolded, DB ready | Medium |
| M3 | Core application functional | Large |
| M4 | Evaluation and reports working | Medium–Large |
| M5 | Deployed to production | Medium |

---

## Risk Mitigation

| Risk | Mitigation |
|---|---|
| Monaco Editor bundle size | Evaluate CodeMirror as lighter alternative; lazy-load editor |
| PDF generation complexity | Start with simple layout, iterate; test page breaks early |
| AI API dependency | Manual creation is the primary path; AI is optional |
| Supabase RLS complexity | Design policies early, test with different client roles |
| Timer accuracy | Use server timestamps for submission deadlines, client timer is display-only |
| Code preview security | Strict iframe sandboxing, no access to parent window |
