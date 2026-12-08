# Code Impact Exam — Authoritative Project State

- **Temporary track verification:** 8 December 2026
- **Worktree:** `/Users/aitsmac/exam-application-temporary`
- **Branch:** `feature/temporary-bba-c-bca-exams`
- **Starting commit:** `8e240b145fcbd379581717db5b07fb25611f8346` (SEC-01 practical self-grading and publish-gate hotfix)
- **Live Supabase:** Reachable and verified against `CI-Exam-Portal-V1` (`https://cqve***hyxt.supabase.co`, supplied by `.env.local`). Both `/Users/aitsmac/exam-application-temporary/.env.local` and `/Users/aitsmac/exam-application/.env.local` target the same live project. Applied migrations `20261203000001_sec01_answer_and_publish_hardening.sql`, `20261208000001_descriptive_and_bba_support.sql`, `20261208000002_exam_sessions_and_instructors.sql`, and `20261208000003_student_identity_shuffle_recovery_and_bba_v2.sql` safely with all 18 V1 submissions, legacy BBA submission `sub-mxenvqly-0bb9cb794c07`, all 59 V1 questions, legacy `BBA-041`, and active `BBA-D41`..`BBA-D45` preserved.

The November 29, 2026 sections below remain the V1 HTML/CSS record. They described branch `main`. This worktree is the temporary examination branch.

## Temporary examination track

### 1. Live Supabase Constraints & BBA Synchronization (`exam-bba-ai-digital-skills-v2`)
- **Live Schema & Catalog Parity (`exam-bba-ai-digital-skills-v2`):** Applied `20261208000001_descriptive_and_bba_support.sql` (expanded `chk_questions_domain` to permit `'business'` and `chk_questions_type` to permit `'descriptive'` without dropping `questions_grading_type_check`) and `20261208000003_student_identity_shuffle_recovery_and_bba_v2.sql` (`public.students`, nullable `student_profile_id`, `question_order`, `option_order`, `recovery_authorized_at`, `recovery_authorized_by`). Catalog holds **105 unique questions** (59 HTML/CSS + 40 BBA `business` MCQs + 5 focused descriptive `BBA-D41`..`BBA-D45` + 1 legacy `BBA-041`) and **3 exams** (`exam-html-css-foundations` published at 100 marks / 60 min; `exam-bba-ai-digital-skills` closed legacy 90-mark revision preserved read-only for existing attempts; `exam-bba-ai-digital-skills-v2` published at **100 marks** [40 MCQs = **70 marks**, 5 descriptive `BBA-D41`..`BBA-D45` × 6 = **30 marks**, **40% / 40 passing marks**, 75 min, 9 sections, 45 questions]). When deploying to staging, `npm run db:sync:supabase` or first-request `ensureCatalogSeeded()` updates the question/exam blueprint parity to 100 marks without overwriting historical 90-mark submissions (`totalMarks === 90` historical evaluation weights preserved in `resolveQuestionForSubmission` / `evaluateSubmissionAgainstExam`). Note: production `CI-Exam-Portal-V1` still reflects the prior 90-mark sync until synced intentionally.
- **Section 9 Focused Descriptive Redesign & UX (`BBA-D41`..`BBA-D45`):** Replaced the monolithic 30-mark `BBA-041` essay in active exam `exam-bba-ai-digital-skills-v2` with 5 equal-weight descriptive items (**6 marks each**, **30 marks total**, partial instructor rubric scoring preserved: `BBA-D41` Understanding AI 1200 chars, `BBA-D42` Communicating with AI 1200 chars, `BBA-D43` AI in Business 1500 chars, `BBA-D44` Data Analysis 1200 chars, `BBA-D45` Digital Toolkit 2200 chars). Updated `/exam/[id]/take` with labeled Section 9 sidebar navigation (`Q41 — Understanding AI`), concise per-question guidance, minimal distraction-free textarea with static word guide and hard character limits enforced both client- and server-side, single global header save status, and background `localStorage` offline flush recovery (`ci_unsynced_<id>`).
- **Official Wordmark Branding:** Derived crisp transparent PNG wordmark [public/brand/logo-wordmark-navy.png](public/brand/logo-wordmark-navy.png) (`505x85`) directly from root `logo-text.jpeg`, unified dark navy (`#0A1A2B`) header surfaces across all portals/pages via `CodeImpactLogo`, and embedded the official wordmark in the full-width navy PDF header band (`src/lib/pdf/report-generator.ts`).
- **Per-Attempt Persistent Shuffling:** Generated server-side Fisher-Yates (`crypto.randomInt`) question order per section and MCQ option order per attempt at attempt creation, persisted in `question_order` / `option_order`, restored consistently on reload and recovery inside `GET /api/exams/[id]`, and scored deterministically by persisted option ID (`'A'`–`'D'`).
- **Static Catalog (No Runtime JSON Import):** `BBA-QUESTIONS.json` converted statically into `src/data/bba-questions.ts` and `src/data/bba-exam-blueprint.ts` alongside Milestone A isolation (`exam-bba-ai-in-business`) in `LocalFileExamAdapter`.

### 2. Instructor Identity, Student Identity & Examination Sessions (`20261208000002` & `20261208000003`)
- **Normalized Student Profiles & Recovery Authorization:** Added `public.students` (`id UUID PK`, `full_name`, `enrollment_number`, `normalized_enrollment_number UNIQUE`, `verification_status IN ('pending','verified')`, `verified_by`, `verified_at`, `service_role`-only RLS/grants), relational `examination_submissions.student_profile_id`, instructor endpoints (`/api/instructor/students`, `/api/instructor/students/[id]/verify`, `/api/instructor/submissions/[id]/recover`), and session/submission UI controls allowing instructors to verify student identity or authorize single-use cross-device attempt recovery (`fn_authorize_attempt_recovery`) while preventing unauthorized enrollment hijacking (`409`).
- **Relational Session Schema (Future V2 Export Ready):** Added `public.instructors` (seeded with `inst-daniyal` / `Mohammed Daniyal` and `inst-sachin` / `Sachin Sharma`), `public.exam_sessions` (`id`, `exam_id` FK, `instructor_id` FK, `access_token_hash UNIQUE`, `access_code_hash`, `duration_minutes`, `status IN ('draft','active','closed')`, `created_at`, `started_at`, `closed_at`), nullable `exam_session_id` + `enrollment_number` + `uq_submission_session_enrollment` on `examination_submissions`, `service_role`-only RLS/grants, and atomic RPCs (`fn_start_exam_session`, `fn_regenerate_exam_session_credentials`, `fn_close_exam_session`, `fn_start_session_submission`).
- **Server-Derived Instructor Resolution:** Extended `src/lib/security/instructor-auth.ts` to resolve `inst-daniyal` / `inst-sachin` strictly on the server from per-instructor environment keys (`INSTRUCTOR_KEY_DANIYAL`, `INSTRUCTOR_KEY_SACHIN`) inside HMAC session tokens (`ci_instructor_auth`), blocking body impersonation (`403`) and cross-instructor session edits (`403`). **Pending manual config in `.env.local`:** `.env.local` currently defines only shared `INSTRUCTOR_ACCESS_KEY`; personal keys `INSTRUCTOR_KEY_DANIYAL` and `INSTRUCTOR_KEY_SACHIN` must be added by the operator to enable personal session creation in runtime.
- **Instructor Session Management:** Added `/instructor/sessions` and `/instructor/sessions/[id]` plus `/api/instructor/sessions` & `[id]` for creating per-batch timed sessions without mutating underlying exam papers, starting sessions (returning one-time `/join/[invitationToken]` URL + `XXXX-XXXX` access code), regenerating credentials, closing sessions, and viewing enrolled candidates.

### 3. Invitation-Only Student Entry & Homepage Portal Redesign
- **Invitation Route (`/join/[invitationToken]` & `POST /api/sessions/join`):** Validates invitation token hash, active status, constant-time `scrypt` session access code (rate-limited via dual buckets), full name, enrollment/roll number, and per-session duplicate enrollment before starting an individual attempt timer and issuing one-time result credentials (`Student Reference Number` + `Private Result Access Code`).
- **Direct Access Gates & Homepage (`src/app/page.tsx`):** Removed public `"Start Examination"` gateway and exam links from `/` (updated homepage to `"Code Impact Academy"`, `"Assessments. Learning. Progress."`, `"Have an examination invitation?"`, preserved `/check-result` and protected `/instructor/`). Direct `/exam/[id]` now requires an existing verified `ci_attempt_auth` session cookie (`Invitation Required` otherwise), while `/api/exams/[id]` and `POST /api/submissions` reject uninvited direct calls in non-test runtime.

### 4. Development Demo Mode (Dev-Only, Isolated Local Persistence)
- **Strict Production Isolation (`src/utils/supabase/admin.ts`, `src/lib/data/exam-repository.ts`, `src/app/api/instructor/sessions/demo/route.ts`):** Adds a `"Create Demo Session"` action in `/instructor/sessions` strictly when `NODE_ENV !== 'production' && VERCEL !== '1'`. Demo sessions (`demo-esess-...`, `[DEMO]` prefix, `demo_...` invitation token) and demo submissions (`demo-sub-...`) write exclusively to an isolated local `.data-demo/` store (`LocalFileExamAdapter`), NEVER touching `CI-Exam-Portal-V1` Supabase tables, while reusing the real student `/join/`, `/exam/[id]/take`, instructor grading, `/check-result`, and PDF workflows and preserving full authentication checks. In production, `/api/instructor/sessions/demo` rejects unconditionally (`403`) and the demo store is unreachable.

### 5. Exam-Agnostic Live Monitoring & Batch Session Filtering
- **Monitor Hub (`/instructor/monitor`):** Replaced the hardcoded HTML/CSS monitor shortcut in the instructor navigation bar with an exam-agnostic Live Monitor Hub displaying all published/closed exams (`exam-bba-ai-digital-skills-v2`, `exam-html-css-foundations`, etc.) and instructor batch sessions.
- **Batch Session Filtering & Navigation:** Added direct `Live Monitor` entry points on `/instructor/sessions`, `/instructor/sessions/[id]`, and `/instructor/submissions/[id]` linking directly to `/instructor/exams/[id]/monitor?sessionId=...`. `GET /api/exams/[id]/monitor?sessionId=` filters submissions to the chosen batch session, enforces per-instructor batch session ownership (`403`), and merges active dev demo sessions safely in development.
- **Candidate Telemetry Visibility (10s Visibility-Aware Polling):** `LiveMonitorClient` uses 10-second visibility-aware polling (no WebSockets) alongside 1-second local countdown ticks, displaying candidate `enrollmentNumber`, `waiting` rules check-in status, `evaluationStatus` badge, `answeredCount`, `lastHeartbeatAt`, `lastActivityAt`, and violation counts.

### 6. Independent Per-Submission Student Authentication (`ci_attempt_auth_<submissionId>`)
- **Per-Submission `HttpOnly` Cookie Isolation (`src/lib/security/student-attempt-auth.ts`):** Previously, joining Student B in the same browser overwrote the single global `ci_attempt_auth` cookie at `Path=/`, breaking Student A's open autosave/heartbeat session with `401`. `setAttemptAuthCookies` now issues a per-submission `HttpOnly; SameSite=Lax; Path=/` cookie (`ci_attempt_auth_<submissionId>`) alongside the legacy fallback, and `isStudentAttemptAuthorized` / `extractAllAttemptCookies` authorize strictly per target `submissionId`.
- **Attempt-Scoped Exam Fetches & Client Key Isolation:** `/exam/[id]/take` passes `?sub=<submissionId>` on `GET /api/exams/[id]` so each student receives their own shuffled orderings cleanly (`401` on mismatched `?sub=`), `POST /api/sessions/join` supports multi-cookie enrollment resume without disturbing concurrent students, and `StudentSessionJoinClient` scopes `ci_join_key_` per normalized enrollment and clears it on exam entry. Verified via `tests/multi-student-isolation.test.ts` and simultaneous 3-student headless Chromium testing (same-browser tabs & separate browser contexts).

### Milestone A (Preserved)
SEC-01 is present in source and in `supabase/migrations/20261203000001_sec01_answer_and_publish_hardening.sql` (applied to live Supabase). `exam-bba-ai-in-business` remains intact in local file/memory adapters.

---

**Historical header (29 November 2026):** Sprint 3 production DB migration architecture implemented. Live Supabase execution was blocked on a missing service-role key. That live-database statement was not re-checked.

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

### 2.9 Live Examination Management & Session Control (100% Complete)
- [x] **Authoritative Session State Engine (`src/lib/session/session-engine.ts`):** Enforces explicit 9-state lifecycle transitions (`waiting`, `active`, `paused`, `disconnected`, `suspended`, `submitted`, `force_submitted`, `expired`, `disqualified`), availability window checks (`accessEnabled`, `startsAt`, `endsAt`), pause timer freeze calculations, and stale heartbeat detection (`25s` interval / `65s` stale threshold).
- [x] **Exam Configuration & Structural Lock (`/instructor/exams/[id]/settings`):** Edit duration, instructions, open/close availability timestamps, entry lock toggle, pause policy (`freeze_timer` vs `keep_running`), and Focus Mode policy. Automatically locks structural question/mark/section modifications once attempts begin unless globally paused with explicit confirmation and reason (`409 Conflict`).
- [x] **Instructor Live Monitor (`/instructor/exams/[id]/monitor`):** Auto-refreshing (`10s`) KPI overview, global Pause/Resume/Extend Time/Toggle Entry bar, searchable & filterable Live Student Session Table (live countdowns, heartbeat recency, violation/flagged badges), and chronological activity audit feed via `GET /api/exams/[id]/monitor`.
- [x] **Individual Session Control & Audit (`src/components/instructor/session-control-panel.tsx`):** `+Extend Time`, `Suspend Session` / `Resume Session`, confirmation-gated `Force-Submit` and irreversible `Disqualify Attempt`, private `Instructor-Only Notes` (stripped from all student API payloads), Interventions Log, and chronological timeline via `/api/submissions/[id]/control`.
- [x] **Student Focus Mode & Heartbeats (`/exam/[id]` & `/exam/[id]/take`):** Mandatory rule acknowledgment, Fullscreen Focus Mode entry/re-entry, Page Visibility (`visibilitychange`) detection with 2.5s incident deduplication (`warn_and_flag` or `auto_submit_on_second`), single-tab lock with `"Continue Examination in This Tab"`, offline/online reconnection handling, and blocking overlays for Pause, Suspend, and Disqualified states.
- [x] **Additive Supabase Live Session Migration (`supabase/migrations/20261128000001_live_session_control.sql`):** Extends `exams` and `examination_submissions` in place and adds `examination_session_events`, `session_interventions`, and `instructor_session_notes` with strict `service_role`-only RLS.

### 2.10 Sprint 1: Critical Performance Fixes (100% Complete)
- [x] **Non-Blocking Async `scrypt` Credentials (`src/lib/security/credentials.ts` & callers):** Replaced `crypto.scryptSync` (~53–56 ms main-thread block) with async `crypto.scrypt` while preserving exact `N=16384, r=8, p=1` parameters, 16-byte random hex salt, 64-byte key length, constant-time `timingSafeEqual`, and backward compatibility across `ExamRepository.startSubmission`, `regenerateAccessCode`, `/api/results/verify`, scripts, and tests.
- [x] **Duplicate Exam-Start & Payload Elimination (`/exam/[id]`, `/exam/[id]/take`, `/api/exams/[id]`):** Added lightweight `GET /api/exams/[id]?summary=1` (`ExamRepository.getStudentExamSummary`) for the registration landing page (saving ~91–92% vs full question bank), `AbortController` mount cleanup, `router.prefetch`, `tabId`-aware `GET /api/submissions/[id]?tabId=...` snapshots (`sameActiveTab`), and idempotent server-side `enterSession` + client skip when already active on the same tab.
- [x] **Trimmed Instructor List & Settings Endpoints (`/api/submissions`, `/api/exams/[id]/settings`):** Replaced heavy nested arrays/confidential fields in `GET /api/submissions` with `ExamRepository.listSubmissionSummaries()` (`SubmissionListSummary`), and created dedicated lightweight `GET /api/exams/[id]/settings` (`ExamRepository.getExamSettingsSummary`) for `/instructor/exams/[id]/settings`.
- [x] **Visibility-Aware Monitor Polling (`src/lib/session/visibility-polling.ts`):** Updated `/instructor/exams/[id]/monitor` to pause scheduled 10s polling while `document.hidden`, prevent overlapping in-flight requests, trigger immediate catch-up refresh upon visibility return, and clean up intervals/listeners cleanly.

### 2.11 Sprint 2: Frontend Rendering & Navigation Optimization (100% Complete)
- [x] **Server Component Page Wrappers & Zero Initial Fetch Waterfalls:** Converted `/exam/[id]`, `/instructor/exams`, `/instructor/submissions`, `/instructor/submissions/[id]`, `/instructor/exams/[id]/settings`, `/instructor/exams/[id]/monitor`, and `/instructor/exams/new` into `force-dynamic` Server Components backed by fail-closed `requireInstructorServerSession()` (`src/lib/security/instructor-server.ts`), eliminating initial loading spinners and mount fetch waterfalls while keeping timers, autosave, polling, and grading interactive inside focused Client Components.
- [x] **Submission Detail Optimization (`/instructor/submissions/[id]`):** Consolidated submission metadata, trimmed exam meta, single-pass `auditSummary`, and live control telemetry via `ExamRepository.getInstructorSubmissionDetailData()`, eliminated the duplicate `/control` mount request, moved `CodeReviewViewer` and `LiveCodePreview` into `next/dynamic` (`ssr: false`) on-demand panels (0 iframes and 0 formatters on initial render), and deferred the 30 collapsed objective audit items until expanded (`?objectiveOnly=1`).
- [x] **Question Bank Client Exposure Removal (`/instructor/exams/new`):** Replaced direct client-side `SAMPLE_QUESTIONS` import with server-projected `ExamRepository.listApprovedQuestionBankSummaries()` (`5.45 kB` route JS vs `22.8 kB`, `122 kB` First Load JS vs `140 kB`), keeping `correctAnswer`, `explanation`, `isCorrect`, and full starter/solution hints strictly server-side.
- [x] **Asset Audit, Route Loading Boundaries & Build/Dev Isolation:** Inspected `public/brand/logo.png` vs stale blue placeholder `public/brand/logo.svg`, preserving authentic `logo.png` (with `decoding="async"`) and untouched root `signature.png`; added `loading.tsx` skeletons under `instructor/(portal)`, `exam/[id]`, and `exam/[id]/take`; disabled unauthenticated `/instructor/*` prefetching on `/` (`prefetch={false}`) to prevent RSC redirect console errors; isolated `next dev` artifacts to `.next-dev` (`next.config.js`).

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

### 2.12 Security Hardening Master Implementation (100% Complete for Single-Instance / Local Readiness)
- [x] **Student Attempt Ownership (`src/lib/security/student-attempt-auth.ts`):** `POST /api/submissions` issues a 256-bit random secret stored strictly as `attemptSecretHash` (SHA-256) server-side and delivered solely in an `HttpOnly`, `SameSite=Lax`, `Secure`-in-production `ci_attempt_auth` cookie bound to `submissionId`. `GET/PATCH/POST /api/submissions/[id]` and `GET/POST /api/submissions/[id]/session` enforce `ci_attempt_auth` (or `ci_instructor_auth` / `ci_result_auth` where applicable), and `clientAttemptKey` recovery is restricted to untouched `waiting` retries.
- [x] **Strict Active-Tab Ownership (`src/lib/data/exam-repository.ts`, `src/app/exam/[id]/take/page.tsx`):** Once `activeTabToken` is claimed, `enterSession` rejects silent takeovers (`409`), and `saveAnswer`, `finalizeSubmissionIdempotent`, `recordHeartbeat`, and `recordFocusEvent` strictly enforce `tabId` ownership (`403` missing, `409` superseded) while keeping refresh, reconnect, `claim_tab`, and instructor interventions intact.
- [x] **Signed Student Result & PDF Access (`src/lib/security/result-auth.ts`, `/api/results/verify`, `/api/reports/[submissionId]`):** Replaced unsigned result cookies with HMAC-SHA256 `ci_result_auth` tokens (`submissionId`, `resultVersion`, `exp`, `AUTH_SECRET`) verified via timing-safe comparison across both PDF downloads and published scorecard responses, automatically invalidated on `reopenResult` (`resultVersion` increment), while preserving instructor access and non-score `"Under Evaluation"` views.
- [x] **Dual-Bucket Rate Limiting & Production Config (`src/lib/security/rate-limiter.ts`, `src/lib/security/config-validation.ts`, `.env.example`):** Added IP+reference (`5/15m`) and IP-wide (`20/15m`) rate limiting plus constant-cost dummy `scrypt` checks on `/api/results/verify`, rejected missing/weak/placeholder `AUTH_SECRET` (<32 chars) and `INSTRUCTOR_ACCESS_KEY` (<12 chars) in production (`503`), sanitized client errors, and prepared additive migration `supabase/migrations/20261129000001_security_hardening_columns.sql`. *(Production distributed rate limiting & cross-worker state persistence remain dependent on the deferred Sprint 3 PostgreSQL migration.)*

### 2.13 Final UX Polish & Examination Experience (Implemented & Unit-Tested)
- [x] **Coordinated Fullscreen Exit Lifecycle (`src/lib/session/exam-navigation-guard.ts`, `src/app/exam/[id]/take/page.tsx`):** Preserved user-gesture fullscreen entry (`student-exam-entry-client.tsx` + `/take` modal with clearer blocked-activation feedback), suppressed false `fullscreen_exited` violations during programmatic exits, preserved fullscreen & active answers if submission fails, and exited browser fullscreen cleanly across all terminal paths (`submitted`, `force_submitted`, `expired`, `disqualified`, and post-route unmount).
- [x] **Active-Exam Navigation Protection (`attachExamNavigationGuards`, `/api/submissions/[id]/session`):** Protected active non-terminal `/take` sessions against accidental `popstate` Back navigation (single-sentinel history restoration), `Alt+Left`/`Alt+Right` & macOS `Cmd+[`/`Cmd+]` shortcuts, exposed mouse Back/Forward buttons (`3`/`4`), and `beforeunload` tab closure while preserving editor cursor shortcuts, showing a 4s-cooldown non-blocking warning banner, logging `navigation_attempt` events (`countedAsViolation: false`), and tearing down all guards cleanly upon reaching any terminal state.
- [x] **Public Homepage Messaging Refinement (`src/app/page.tsx`):** Updated hero eyebrow (`Curriculum-Based Assessment`), heading (`Understand. Apply. Demonstrate.`), 3 action cards (`Student Examination`, `Check Your Result`, `Instructor Workspace`), and 3 capability summaries in clear, parent- and student-friendly language while preserving existing layout, palette, and links. *(Note: Live Chrome UI verification requires reconnecting `chrome_devtools` MCP or manual desktop/mobile check.)*

### 2.14 Sprint 3: Production Database Migration & Deployment Preparation (Implemented in Code / Live DB Pending)
- [x] **Async Persistence Adapter Architecture (`src/utils/supabase/admin.ts`, `src/lib/data/exam-repository.ts`, `src/lib/data/adapters/`):** Refactored all `ExamRepository` methods and every Server Component, API route handler, script, and test caller to `async`/`await`. Production (`NODE_ENV=production` or `VERCEL=1`) enforces `SupabasePostgresAdapter` strictly, refuses `file`/`memory` overrides or placeholder `SUPABASE_SERVICE_ROLE_KEY`, and never falls back silently to `.data/` JSON or `globalThis`.
- [x] **Schema Alignment & Transactional RPC Migrations (`supabase/migrations/20261129000002_production_schema_alignment.sql`, `20261129000003_transactional_rpcs.sql`):** Authored additive SQL resolving all schema mismatches (`exams` closed/published columns, `section_key` + M:N `exam_section_questions`, relaxed `questions` constraints, `examination_submissions` columns, tightened RLS + `REVOKE ALL` from `anon`/`authenticated`) plus 26 atomic `service_role`-only RPCs (`SET search_path = public, pg_temp`). *(Not yet applied to live Supabase because `.env.local` lacks `SUPABASE_SERVICE_ROLE_KEY` and direct DB CLI access.)*
- [x] **Distributed Postgres Rate Limiting & Proxy IP Extraction (`src/lib/security/rate-limiter.ts`):** Uses `fn_check_rate_limit`, `fn_record_rate_limit_failure`, and `fn_clear_rate_limit` against `public.rate_limit_buckets` when running on `supabase` driver, with `x-vercel-forwarded-for` prioritized before `x-forwarded-for`/`x-real-ip` and `validateProductionEnvironment()` in `config-validation.ts`.
- [x] **Sync, Import & Live Concurrency CLI Scripts (`scripts/`):** Added `npm run db:sync:supabase`, `npm run db:import:supabase` (Verified `--dry-run`: backed up `.data/` to `.data/backup/pre-supabase-import-*`, validated 1 default exam, 4 test submissions with 4 hashed credentials, 2 answers, 21 events, 0 orphans), and `scripts/verify-live-supabase-concurrency.ts`.

---

## 3. Database & Persistence Architecture

### 3.1 Driver Resolution (`getActivePersistenceDriver`)
- **Production (`NODE_ENV=production` or `VERCEL=1`):** Strictly mandates `supabase` (`SupabasePostgresAdapter` via server-only `createAdminClient()`). Throws immediately on invalid overrides or missing/placeholder `SUPABASE_SERVICE_ROLE_KEY`.
- **Vitest (`VITEST=true`):** Defaults to in-memory `LocalFileExamAdapter({ persistToDisk: false })` unless `SUPABASE_INTEGRATION_TEST=1` or `PERSISTENCE_DRIVER=supabase`.
- **Local Development:** Uses `supabase` automatically when `SUPABASE_SERVICE_ROLE_KEY` + public Supabase vars are configured, otherwise uses `LocalFileExamAdapter({ persistToDisk: true })` backed by `.data/{exams,submissions,session-events}.json`.

### 3.2 Supabase Infrastructure & Schema Status (5 Ordered Migrations Prepared — Not Yet Applied Live)
- **Client Helpers (`src/utils/supabase/`):**
  - `config.ts`: Non-secret environment configuration validation (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
  - `admin.ts`: Server-only `service_role` client (`createAdminClient()`, strict browser import guard).
  - `client.ts`: Reusable browser client (`createBrowserClient` with singleton caching) for Client Components.
  - `server.ts`: Per-request Next.js 15 async server client (`createServerClient` with `await cookies()` `getAll`/`setAll`).
  - `health.ts` + `src/app/api/health/supabase/route.ts` (`GET /api/health/supabase`): Safe verifier distinguishing config, client init, live reachability, table readiness, and non-secret `persistence` readiness flags.
- **Live Verification Status:** Verified against the configured Supabase project (`service_reachable_no_tables` — configuration detected, client initialized, Supabase service reachable, `databaseQueryExecuted: false` with `PGRST205` because the 5 migrations have not yet been executed against the live project).
- **Ordered Migrations (`supabase/migrations/`):**
  1. `20261124000001_initial_schema.sql` — Core tables (`exams`, `exam_sections`, `questions`, `examination_submissions`, `result_access_credentials`, `student_answers`, `practical_grades`, `audit_log`) & baseline RLS.
  2. `20261128000001_live_session_control.sql` — Live session timing/pause/Focus Mode columns plus `examination_session_events`, `session_interventions`, and `instructor_session_notes`.
  3. `20261129000001_security_hardening_columns.sql` — `attempt_secret_hash`, `uq_submissions_active_client_attempt`, and `rate_limit_buckets`.
  4. `20261129000002_production_schema_alignment.sql` — Resolves schema mismatches (`exam_section_questions`, `section_key`, relaxed constraints, strict `REVOKE ALL` & published-only `exam_sections` RLS).
  5. `20261129000003_transactional_rpcs.sql` — 26 transactional `service_role`-only PostgreSQL RPCs.

---

## 4. Quality Assurance & Verification Metrics

| Metric | Result | Target | Status |
|---|---|---|---|
| **Vitest Test Suites** | 20 / 20 suites passed | 20 suites | ✅ 100% Pass |
| **Individual Unit Tests** | 152 / 152 tests passed (incl. Sprint 3 migration/RPC contracts & 30-student concurrency simulation, security hardening, UX polish, Sprint 1–2 suites) | 152 tests | ✅ 100% Pass |
| **TypeScript Typecheck** | 0 errors (`tsc --noEmit`) | 0 errors | ✅ 100% Clean |
| **Next.js Production Build** | Compiled cleanly (all routes + Middleware) | All routes | ✅ 100% Clean |
| **Live Supabase DB Execution** | `service_reachable_no_tables` (migrations `1..5` & live load test pending `SUPABASE_SERVICE_ROLE_KEY`) | Live DB verified | ⛔ Blocked |

---

## 5. Immediate Next Priorities (Before Production Go-Live)

1. **Provision Server Credentials & Execute Supabase Migrations (Immediate Deployment Blocker):**
   - Configure `SUPABASE_SERVICE_ROLE_KEY` in Vercel / local `.env.local` (and run `supabase/migrations/20261124000001` through `20261129000003` in order against the Supabase project).
   - Run `npm run db:sync:supabase` and verify `/api/health/supabase` reports `healthy` (`databaseQueryExecuted: true`) + run `scripts/verify-live-supabase-concurrency.ts` against live PostgreSQL.
2. **Staging Browser & End-to-End Verification:**
   - Execute full multi-tab Focus Mode, navigation guard, instructor live monitor, grading, and PDF verification against live Vercel + Supabase staging.
3. **Priority 4 — Advanced Analytics (Future Milestone):**
   - Cohort-level performance dashboards (item difficulty index, discrimination index, most frequently missed concepts).
4. **Multi-Instructor Authentication (Optional Future):**
   - Transition instructor portal from single server-configured access-key authentication to Supabase Auth if multiple instructor accounts are required.

---

## 6. Authoritative Documentation Index

All technical and architectural documentation is organized cleanly in root and `docs/`:
- [README.md](README.md) — Developer onboarding & local environment setup.
- [AGENTS.md](AGENTS.md) — Operational guidelines and session protocols for AI coding agents.
- [DECISIONS.md](DECISIONS.md) — Permanent record of 29 ratified architectural decisions.
- [PROGRESS.md](PROGRESS.md) — Chronological milestone tracker and test results.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design, two-phase grading lifecycle, and security model.
- [docs/DATABASE.md](docs/DATABASE.md) — Dual persistence architecture: local file store and Supabase schema.
- [docs/API-REFERENCE.md](docs/API-REFERENCE.md) — Complete REST API reference, request/response formats, and security rules.
- [docs/EXAMINATION-BLUEPRINT.md](docs/EXAMINATION-BLUEPRINT.md) — 60-minute / 100-mark exam blueprint (30 objective Qs / 70m / ~35 min + 5 practicals / 30m / ~25 min).
- [docs/CURRICULUM-COVERAGE.md](docs/CURRICULUM-COVERAGE.md) — Active exam vs. reusable bank curriculum traceability across all 18 `notes/` files.
- [docs/CURRICULUM-INVENTORY.md](docs/CURRICULUM-INVENTORY.md) — 18-lesson curriculum inventory and pedagogical boundaries.
- [docs/UI-UX-GUIDELINES.md](docs/UI-UX-GUIDELINES.md) — Design tokens, color system, typography, and component standards.
