# Code Impact Exam — Architectural & Technical Decisions Log

This document is the permanent, authoritative record of architectural, technical, and product decisions made for **Code Impact Exam**. It details the rationale, alternatives considered, and implementation outcomes for each decision.

---

## Decision 001: Source Notes Location (`notes/` directory)
- **Date:** November 21, 2026 (Updated Nov 23, 2026)
- **Decision:** The curriculum source of truth is located in `notes/` containing 18 markdown files. The path `notes copy/` was an early migration artifact and has been completely decommissioned.
- **Rationale:** Ensures clean repository hygiene and prevents path confusion across different operating systems.
- **Action:** `src/lib/curriculum/curriculum-validator.ts` and all documentation reference `notes/`.

---

## Decision 002: Exclusion of JavaScript from Examination Scope
- **Date:** November 21, 2026
- **Decision:** JavaScript is explicitly excluded from the examination scope.
- **Rationale:** The initial version of Code Impact Exam is targeted strictly at HTML Foundations and Modern CSS. Although JavaScript is mentioned briefly in introductory definitions, it is not taught as assessable material in this curriculum phase.
- **Alternative Considered:** Testing basic definitions from Day 00 — rejected because definitions alone do not constitute meaningful technical evaluation.

---

## Decision 003: Instructor Authentication — Simple Lightweight Password
- **Date:** November 21, 2026
- **Decision:** Use a simple password-based authentication mechanism for the instructor interface for internal use.
- **Rationale:** The platform is an internal educational assessment tool with a single instructor role. Full enterprise authentication (OAuth, multi-tenant RBAC, email verification) adds needless overhead.
- **Alternative Considered:** Multi-tenant Supabase Auth — deferred until multiple instructor accounts are required.

---

## Decision 004: Lightweight Native Code Editors with Sandboxed Preview
- **Date:** November 21, 2026
- **Decision:** Use zero-dependency, lightweight, native React textarea editors for HTML and CSS paired with an isolated `<iframe>` (`sandbox="allow-scripts"`).
- **Rationale:** Heavy web editors like Monaco Editor add ~2MB to initial bundle size and introduce client hydration overhead. A clean, responsive textarea with syntax-colored display and live iframe preview provides immediate responsiveness, zero bundle penalty, and total XSS isolation.

---

## Decision 005: Server-Authoritative Autosave Pipeline
- **Date:** November 21, 2026
- **Decision:** Primary autosave to the server via debounced API calls on answer change with in-memory store and JSON persistence.
- **Rationale:** Server-side autosave ensures answers survive browser crashes, device reboots, and accidental tab closures. The server remains the ultimate source of truth for the examination session.
- **Alternative Considered:** Client-only `localStorage` — rejected because answers must be durable and available for instructor review if a device fails mid-exam.

---

## Decision 006: Server-Authoritative Examination Deadline
- **Date:** November 21, 2026
- **Decision:** The server records `startedAt` and calculates `deadlineAt = startedAt + duration`. Client submissions are validated against the server deadline.
- **Rationale:** Client-side timers can be modified or paused by manipulating system clocks or browser dev tools. The server must strictly enforce exam deadlines.

---

## Decision 007: Server-Side Binary PDF Generation via jsPDF
- **Date:** November 21, 2026
- **Decision:** Generate official performance reports as binary PDF byte streams on the server using `jsPDF`.
- **Rationale:** Server-side PDF generation avoids shipping heavy canvas/PDF libraries to the client, guarantees pixel-identical typography across different operating systems, and allows access to full audit records without leaking answer keys to client state.

---

## Decision 008: No Negative Marking
- **Date:** November 21, 2026
- **Decision:** No negative marking for incorrect answers.
- **Rationale:** The platform assesses foundational engineering mastery. Negative marking penalizes thoughtful attempts and runs counter to the curriculum's pedagogical goals.

---

## Decision 009: Standardized Question ID Taxonomy
- **Date:** November 21, 2026
- **Decision:** Standardize question identifiers using `{DOMAIN}-D{DAY}-S{SECTION}-{SEQUENCE}` (e.g., `HTML-D01-S08-001`).
- **Rationale:** Human-readable IDs instantly communicate the domain (HTML/CSS), teaching day (D00–D15), curriculum section, and sequence. This enables deterministic traceability checks between question code and source notes.

---

## Decision 010: CSS Reference File 4-Tier Assessability
- **Date:** November 21, 2026
- **Decision:** Assess concepts from `day-05-css-reference.md` according to four explicit tiers:
  1. Core taught concepts: **Fully assessable**.
  2. Independent learning topics: **Awareness-level only**.
  3. Future topics (`em`, `rem`, `vw`, `vh`): **Excluded**.
  4. Mentioned-only properties without explanation: **Excluded**.
- **Rationale:** Protects students from being examined on concepts that were designated for future modules or self-study without classroom demonstration.

---

## Decision 011: Predefined Criteria Rubrics for Practical Evaluation
- **Date:** November 21, 2026
- **Decision:** Practical challenges are evaluated using structured, predefined criteria rubrics with numerical bounds and qualitative instructor feedback. No automated visual diffing.
- **Rationale:** Automated visual comparison (screenshot diffing, pixel matching) is notoriously brittle and fails on minor margin differences or font rasterization. A transparent rubric scored by human instructors is fair, accurate, and educational.

---

## Decision 012: Multi-Select Scoring — All-or-Nothing Rule
- **Date:** November 21, 2026
- **Decision:** Multi-select MCQ questions use all-or-nothing scoring.
- **Rationale:** In frontend development, selecting an incorrect property or omitting a required property causes broken styles. Full marks are awarded only when the student selects the exact correct combination.

---

## Decision 013: Brand Standard — Strictly "Code Impact"
- **Date:** November 21, 2026
- **Decision:** The official brand is strictly **Code Impact**. The phrase "Code Impact Academy" is permanently barred.
- **Rationale:** Brand consistency across web portals, email templates, student scorecards, and generated PDF reports.

---

## Decision 014: Scalable Vector Brand Assets
- **Date:** November 21, 2026
- **Decision:** Brand assets are authored as clean SVG files in `public/brand/logo.svg` and `public/brand/wordmark.svg`.
- **Rationale:** Ensures sharp rendering at any viewport scale and within PDF documents without pixelation or high raster image payloads.

---

## Decision 015: 7-Section Dynamic Examination Architecture & Ordering Question Type
- **Date:** November 23, 2026
- **Decision:** Transition from a flat question list to a 7-section dynamic examination model with 54 questions, 100 marks, 110 minutes duration, and an 8th question type (`ordering`).
- **Rationale:** Grouping questions into dynamic sections mirrors professional certification formats, assists pacing, and supports procedural sequence testing (e.g., HTML skeleton order, CSS cascade specificity hierarchy).

---

## Decision 016: Anonymous Cryptographic Credentials
- **Date:** November 24, 2026
- **Decision:** Eliminate user login accounts and passwords. Replace with an automatic, cryptographically secure **Student Reference Number** (`CI-YYYY-XXXXX`, 32-char alphabet) and **Private Access Code** (`XXXX-XXXX`, 40-bit entropy).
- **Rationale:** Eliminates friction for students taking internal exams, eliminates password management databases, and provides secure, self-service result retrieval.

---

## Decision 017: Memory-Hard RFC 7914 scrypt Hashing & Zero Plaintext Persistence
- **Date:** November 24, 2026
- **Decision:** Never store plaintext access codes in the database, storage files, or application logs. Hash access codes using Node.js native `crypto.scryptSync` ($N=16384, r=8, p=1$) with a fresh 16-byte random salt. Authenticate in constant time using `crypto.timingSafeEqual`.
- **Rationale:** Protects access codes against offline GPU/ASIC rainbow table attacks and protects candidate scorecards against credential compromise.

---

## Decision 018: Two-Stage Instructor Assessment Lifecycle
- **Date:** November 24, 2026
- **Decision:** Enforce a two-stage evaluation lifecycle:
  $$\text{in\_progress} \longrightarrow \text{needs\_manual\_review} \longrightarrow \text{ready\_to\_publish} \longrightarrow \text{published} \underset{\text{reopen}}{\rightleftarrows} \text{under\_review}$$
- **Rationale:** Prevents premature result exposure. An instructor must review all practical challenges and finalize the assessment before it can be published to candidates.

---

## Decision 019: In-Page Submission Confirmation Screen
- **Date:** November 24, 2026
- **Decision:** Upon submission, display an immediate in-page confirmation screen with receipt details and reference numbers instead of routing to an unfinalized score screen.
- **Rationale:** Showing preliminary marks with unreviewed practical challenges counted as 0 causes student confusion and panic. The confirmation screen assures students their work is saved and directs them to check `/check-result` once published.

---

## Decision 020: Standalone Result Access Portal (`/check-result`) with Rate Limiting
- **Date:** November 24, 2026
- **Decision:** Candidates access their scorecards through a dedicated portal at `/check-result` using their Student Reference Number and Private Access Code, protected by rate limiting (max 5 failed attempts per 15 min).
- **Rationale:** Provides a secure, branded self-service portal for students while preventing brute-force guessing of access codes.

---

## Decision 021: Persistence Isolation Between Automated Test Runs and Development Data
- **Date:** November 24, 2026
- **Decision:** Vitest automated test runs are kept in-memory (`if (process.env.VITEST) return;` in persistence handlers) so test fixtures never pollute `.data/exams.json` or `.data/submissions.json`.
- **Rationale:** Running tests repeatedly previously appended throwaway test submissions and exams to the development storage, cluttering the instructor dashboard. Test isolation ensures clean data hygiene.

---

## Decision 022: 60-Minute Examination Blueprint & Non-Destructive Bank Partition
- **Date:** November 25, 2026
- **Decision:** Restructure the default examination (`exam-html-css-foundations`) from 110 minutes (51 objective + 3 practicals) to **60 minutes** (`35` minutes target for **30 selected objective questions**, plus `25` minutes reserved for **5 practical coding challenges**). Partition active exam selection from reusable bank items in `src/data/exam-blueprint.ts` rather than deleting or deprecating excluded questions in `src/data/sample-questions.ts`.
- **Rationale:** Removing low-value, repetitive, or ambiguous objective items reduces cognitive fatigue and brings objective completion realistically to ~31.4 minutes active (~35 minutes paced), while keeping all items `status: 'approved'` preserves backward compatibility with existing question IDs and lets instructors reuse excluded bank items when composing custom exams in `/instructor/exams/new`.

---

## Decision 023: 70/30 100-Mark Allocation, Five Beginner Practical Challenges & Dual Starter Code
- **Date:** November 25, 2026
- **Decision:** Reconcile the examination to **exactly 100 marks** (`70` marks across the 30 objective questions + `30` marks across 5 concept-based beginner practical challenges in 25 minutes). Replace the 3 legacy practicals (`HTML-D04-S01-001`, `CSS-D09-S01-001`, `CSS-D12-S02-001`) in the active exam with 5 scoped concept challenges (`HTML-D02-S04-001`, `HTML-D04-S02-002`, `CSS-D06-S03-003`, `CSS-D09-S04-003`, `CSS-D12-S02-002`) carrying explicit `starterHtml` and `starterCss` tab initializers, while preserving the retired IDs in `SAMPLE_QUESTIONS` so existing regression tests remain green. Also refine `evaluator.ts` so unattempted practical challenges remain pending instructor review without auto-finalizing to zero and count distinctly under `unansweredCount`.
- **Rationale:** Beginners taking their first frontend examination should demonstrate individual taught skills without building complete navbars, guessing hidden HTML structures, or seeing starter CSS placed inside the HTML editor tab. Keeping the `70/30` split prevents tiny 5-minute exercises from carrying inflated 9–10 mark weights.

---

## Decision 024: Synchronous Sandboxed Live Coding Preview Architecture
- **Date:** November 26, 2026
- **Decision:** Replace duplicated inline `srcdoc` preview assembly and deferred `useEffect` preview hydration with a single shared document builder (`src/lib/preview/build-preview-document.ts`) and component (`src/components/exam/live-code-preview.tsx`) rendered inside `iframe` with `sandbox="allow-scripts"` (no `allow-same-origin`). Derive practical code directly from canonical question starter code or saved submission answers during render so `srcDoc` never mounts empty (`""`), escape `</style>` closing tags in CSS, strip inline `<script>` / `on*` attributes from student HTML, surface syntax warnings without crashing, and force clean iframe remounts on Refresh Preview clicks.
- **Rationale:** Mounting `<iframe srcdoc="">` followed immediately by an effect-driven attribute update left Chromium sandboxed preview frames stuck blank even when valid starter HTML (`<h2>Study Links</h2>`) was loaded, while string-equal refresh calls were skipped by React. Synchronous `srcDoc` derivation and explicit refresh keying make initial starter rendering, live HTML/CSS edits, tab switches, and instructor grading previews deterministic and isolated.

---

## Decision 025: Server-Verified Instructor Authentication with Key-Epoch Session Tokens
- **Date:** November 26, 2026
- **Decision:** Implement server-only Instructor Access Key verification (`INSTRUCTOR_ACCESS_KEY` via `/api/instructor/auth`) issuing signed, `HttpOnly`, `SameSite=Lax`, `Secure`-in-production session cookies (`ci_instructor_auth`). Enforce defense-in-depth across Next.js `src/middleware.ts`, Protected Server Component layout (`src/app/instructor/(portal)/layout.tsx`), and all instructor API route handlers, returning `401 Unauthorized` without a valid session and scoping `GET /api/submissions/[id]` so non-instructor callers never receive exam keys, explanations, rubrics, or pending marks. Bind every token payload to a keyed fingerprint (`kf`) of the configured key and fail closed (`503`) in production when `INSTRUCTOR_ACCESS_KEY` is unset.
- **Rationale:** Prevents exposing any plaintext instructor secret in client JavaScript bundles, allows zero-downtime key rotation by immediately invalidating older cookies when `INSTRUCTOR_ACCESS_KEY` changes, and blocks brute-force guessing with IP-scoped rate limiting (`429`).

---

## Decision 026: Three-Scenario Development Seed Dataset
- **Date:** November 26, 2026
- **Decision:** Standardize `npm run db:seed:test` (`src/lib/testing/dev-scenarios.ts` + `scripts/seed-test-db.ts`) around three intentional test scenarios matching the 100-mark exam blueprint — Scenario A (Completed & Published), Scenario B (Pending Practical Evaluation with mixed/incorrect/unanswered objective items), and Scenario C (Mixed Performance with partial practical marks & Published) — while enforcing strict `NODE_ENV !== 'production'` guards so production builds or runtimes never auto-seed dummy records.
- **Rationale:** Eliminates cluttered fixture accumulation in `.data/` while keeping every key workflow state verifiable cleanly in development and automated Vitest runs.

---

## Decision 024: Initial `@supabase/ssr` Client Setup Without Supabase Auth Middleware or Schema Migration
- **Date:** November 26, 2026
- **Decision:** Integrate `@supabase/supabase-js` and `@supabase/ssr` under `src/utils/supabase/` (`config.ts`, `client.ts`, `server.ts`, `health.ts`) using `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` only, expose a non-secret 4-stage health check at `GET /api/health/supabase`, and preserve `src/middleware.ts` solely for the custom instructor access-key authentication while keeping local `.data/` JSON persistence unchanged.
- **Rationale:** Placing the Supabase helpers inside `src/utils/supabase/` aligns with the repository's `src/` layout and `@/*` TypeScript path alias. Deferring schema migrations and Supabase Auth keeps the existing anonymous student credential flow, instructor access-key auth, and local persistence intact while confirming real service connectivity.

---

## Decision 027: Server-Authoritative Live Session Control, Focus Mode & Single-Tab Enforcement
- **Date:** November 28, 2026
- **Decision:** Build the Live Examination Management & Session Control System directly atop existing `Exam`, `ExamSubmission`, `ExamRepository`, `ci_instructor_auth`, and anonymous credential flows via an explicit 9-state lifecycle (`waiting`, `active`, `paused`, `disconnected`, `suspended`, `submitted`, `force_submitted`, `expired`, `disqualified`) codified in `src/lib/session/session-engine.ts`, atomic JSON persistence (`exams.json`, `submissions.json`, `.data/session-events.json`), and additive PostgreSQL schema (`supabase/migrations/20261128000001_live_session_control.sql`). Enforce server-calculated deadlines (`effectiveDeadlineAt`, shifting forward under `freeze_timer` pauses and extensions), 25-second student heartbeats (`65s` stale disconnected threshold), 2.5-second Focus Mode violation incident deduplication (`fullscreenchange` + `visibilitychange`), single-tab ownership with non-punitive `"Continue Examination in This Tab"` recovery, mandatory explicit confirmation (`confirm: true`) for force-submit and irreversible disqualification, and private `instructorNotes` isolation.
- **Rationale:** Designed reliably for 10–30 concurrent students without webcam/audio surveillance, complex microservice queues, or duplicate submission models. Deduplicating simultaneous browser events prevents double-penalizing one Focus Mode exit, while non-punitive duplicate tab takeover avoids punishing accidental refreshes or browser restarts.

---

## Decision 028: Cryptographic Attempt Ownership (`ci_attempt_auth`), Strict Tab Ownership & Signed Result Tokens (`ci_result_auth`)
- **Date:** November 29, 2026
- **Decision:** Keep anonymous student workflows without student login accounts while enforcing three strict cryptographic and session-ownership boundaries across existing Next.js 15 routes:
  1. **Student Attempt Ownership (`src/lib/security/student-attempt-auth.ts`):** Registration (`POST /api/submissions`) generates a 256-bit CSPRNG attempt secret whose SHA-256 hex digest (`attemptSecretHash`) is persisted server-side and omitted from all DTOs, while the raw secret is delivered strictly in an `HttpOnly`, `SameSite=Lax`, `Secure`-in-production `ci_attempt_auth` cookie bound to `submissionId`. Every student submission and live-session endpoint (`GET/PATCH/POST /api/submissions/[id]`, `GET/POST /api/submissions/[id]/session`) rejects missing, forged, or cross-submission cookies with `401 Unauthorized` while preserving authorized instructor access (`ci_instructor_auth`).
  2. **Strict Active-Tab Enforcement (`src/lib/data/exam-repository.ts`):** Once `activeTabToken` is claimed on a session, `enterSession` cannot overwrite it silently (`409 Conflict`), and `saveAnswer`, `finalizeSubmissionIdempotent`, `recordHeartbeat`, and `recordFocusEvent` reject omitted (`403`) or mismatched (`409`) `tabId` tokens; explicit `"Continue Examination in This Tab"` recovery continues using `action: 'claim_tab'`.
  3. **Signed Result Authorization (`src/lib/security/result-auth.ts` & `src/lib/security/rate-limiter.ts`):** `POST /api/results/verify` verifies credentials with constant-cost async `scrypt` execution, dual-bucket `(clientIp, reference)` and `(clientIp)` rate limiting (`429`), and generic errors, issuing an HMAC-SHA256 `ci_result_auth` cookie signed by `AUTH_SECRET` and bound to `(submissionId, resultVersion, exp)`. Both `/api/reports/[submissionId]?type=student` and published `GET /api/submissions/[id]` scorecards verify `ci_result_auth` (or `ci_instructor_auth`) using constant-time byte comparisons and immediately invalidate prior tokens when `reopenResult()` increments `resultVersion` or revokes `published` status. Additive migration `supabase/migrations/20261129000001_security_hardening_columns.sql` prepares `attempt_secret_hash` and `rate_limit_buckets` without applying to any live database yet.
- **Rationale:** Closes anonymous attempt hijacking, missing-`tabId` bypasses, unsigned result cookies, and reference-only DoS/enumeration attacks for 10–30 student cohorts without adding Redis, student accounts, or breaking Sprint 1–2 performance/UI workflows.

---

## Decision 029: Production Async PostgreSQL Repository, M:N Section-Questions & Transactional RPC Architecture
- **Date:** November 29, 2026
- **Decision:** Refactor `ExamRepository` (`src/lib/data/exam-repository.ts`) into an asynchronous facade delegating cleanly to either `SupabasePostgresAdapter` (`src/lib/data/adapters/supabase-postgres-adapter.ts`) or `LocalFileExamAdapter` (`src/lib/data/adapters/local-file-adapter.ts`), governed by `getActivePersistenceDriver()` in server-only `src/utils/supabase/admin.ts`. Enforce strict fail-closed rules:
  1. Production (`NODE_ENV=production` or `VERCEL=1`) mandates `'supabase'` and rejects `file`/`memory` overrides, missing/placeholder `SUPABASE_SERVICE_ROLE_KEY`, or silent `.data/` JSON / `globalThis` fallback on DB errors.
  2. Resolve all remaining schema mismatches in additive migration `supabase/migrations/20261129000002_production_schema_alignment.sql`, including M:N `exam_section_questions` + `section_key` (`toDbSectionId(examId, sectionKey)`), `'closed'` exam status, relaxed `questions` constraints/metadata, `examination_submissions.deadline_at`/`total_marks`/`evaluation_status` values, strict `exam_sections` published-only RLS, and `REVOKE ALL` from `anon, authenticated` across private operational tables.
  3. Implement 26 atomic, `service_role`-restricted PL/pgSQL RPCs (`SET search_path = public, pg_temp`) in `supabase/migrations/20261129000003_transactional_rpcs.sql` covering registration (`fn_start_submission` with advisory locking and collision recovery), live session ownership/heartbeats/deduplicated Focus Mode violations, answer saving, optimistic answer-stamp finalization (`fn_commit_finalized_submission` with `staleRetry`), exam/session interventions, grading/publication gates, result reopening (`result_version`), and distributed rate limiting (`rate_limit_buckets`). Keep complex 8-type scoring logic cleanly unified in `src/lib/evaluation/evaluator.ts` rather than duplicating scorers in SQL.
- **Rationale:** Enables multi-instance serverless Vercel + Supabase PostgreSQL correctness across 10–30+ concurrent students without rewriting evaluation logic, dropping Vitest speed (`memory` adapter), or compromising security keys. Live schema execution against the hosted Supabase database remains blocked until `SUPABASE_SERVICE_ROLE_KEY` and SQL migration execution access are supplied in the environment.

---

## Decision 030: JSON Authoring for Temporary Exams, Reusing the V1 Question Model
- **Date:** December 6, 2026
- **Decision:** Author temporary BBA, BCA, and C question banks as JSON files under `question-banks/`. Import them into the existing `Question` type and the existing exam, attempt, autosave, scoring, and publish lifecycle. Do not create a second question engine.
- **Rationale:** The V1 model already stores statements, options, `correctAnswer`, marks, and explanations, and `buildStudentExamPayloadFromExam` already removes answer keys. JSON is easier to review and replace than extending `src/data/sample-questions.ts` for papers that are not the HTML/CSS curriculum.
- **Boundary:** `validateQuestion` in `src/lib/curriculum/curriculum-validator.ts` stays the HTML/CSS notes gate and is not called for these banks. A separate importer rejects malformed temporary JSON. Milestone A allows only `single-choice`. Matching, ordering, descriptive answers, practical changes, and C execution are later milestones.
- **Persistence:** The sample exam is seeded by the local file and memory adapters. It is not part of the Supabase catalog sync, and no new migration is added in Milestone A. The live database was not modified.

---

## Decision 031: Static TypeScript Catalog Conversion for BBA (`exam-bba-ai-digital-skills`) & Minimal `descriptive` Extension
- **Date:** December 8, 2026
- **Decision:** Pivot temporary examination delivery (BBA, BCA, C) away from runtime JSON parsers toward **static TypeScript question/blueprint modules** (`src/data/bba-questions.ts`, `src/data/bba-exam-blueprint.ts`) authored from finalized JSON specifications (`BBA-QUESTIONS.json` remains an authoring artifact only, never imported at runtime). Extend V1 minimally with one new question type, `'descriptive'`, plus `domain: 'business'`, `durationMinutes: 75` (approved for `exam-bba-ai-digital-skills`), 5-criterion instructor rubric grading (`BBA-041-R1`..`R5`, 30 marks), and additive migration `supabase/migrations/20261208000001_descriptive_and_bba_support.sql`. Preserve Milestone A (`exam-bba-ai-in-business`) via an exam-scoped lookup overlay in `LocalFileExamAdapter` so its sample `BBA-001`..`BBA-003` IDs never collide with `exam-bba-ai-digital-skills`.
- **Rationale:** Reuses V1's complete registration, attempt ownership, autosave, objective scoring, instructor rubric grading pipeline, publish gates, rate-limited `/check-result`, and 3-page PDF engine without introducing a second exam engine or dynamic JSON loader.

---

## Decision 032: Instructor-Managed Examination Sessions, Server-Resolved Instructor Keys & Invitation-Only Student Entry
- **Date:** December 8, 2026
- **Decision:** Keep the V1 `exams` / `examination_submissions` / `student_answers` / `practical_grades` / `result_access_credentials` engine intact while layering additive session ownership (`public.instructors` + `public.exam_sessions`) and relational attempt tracing (`examination_submissions.exam_session_id` FK and `enrollment_number` + per-session unique index) via `20261208000002_exam_sessions_and_instructors.sql`. Resolve instructor identities (`inst-daniyal` / `Mohammed Daniyal`, `inst-sachin` / `Sachin Sharma`) strictly on the server via personal access keys (`INSTRUCTOR_KEY_DANIYAL`, `INSTRUCTOR_KEY_SACHIN`) inside signed HMAC session cookies (`v: 2`) rather than client-supplied IDs or unconfigured Supabase Auth logins. Gate direct student entry (`/` and `/exam/[id]`) strictly behind active invitation URLs (`/join/[invitationToken]`) verified with hashed high-entropy tokens, scrypt-hashed `XXXX-XXXX` session access codes, full name, and enrollment number, keeping `/check-result` credentials completely separate and unchanged.
- **V2 Export Assumptions:** `instructors` (`id`, `auth_user_id`), `exam_sessions` (`id`, `exam_id`, `instructor_id`, `status`, timestamps), and `examination_submissions` (`id`, `exam_id`, `exam_session_id`, `enrollment_number`, `student_reference`, `result_version`) preserve normalized primary/foreign keys and auditability for future V2 relational migration without duplicating entity rows.

---

## Decision 033: Revised BBA Paper (`exam-bba-ai-digital-skills-v2`), Persisted Attempt Shuffling, Canonical `students` Profiles & Instructor-Authorized Recovery
- **Date:** December 8, 2026
- **Decision:** Introduce active revised BBA paper `exam-bba-ai-digital-skills-v2` (45 questions: 40 MCQs + 5 focused descriptive items `BBA-D41`..`BBA-D45` totaling 30 marks) and mark historical 41-question `exam-bba-ai-digital-skills` (`BBA-041`) `'closed'` rather than mutating historical exam definitions or existing submissions (`sub-mxenvqly-0bb9cb794c07`, plus 18 V1 rows). Generate per-attempt Fisher-Yates question order (within fixed sections) and MCQ option order using `crypto.randomInt`, persisting `question_order` and `option_order` on `examination_submissions` so browser reloads and recovered attempts preserve exact rendering while scoring MCQs strictly by option ID. Introduce `public.students` deduplicated by `normalized_enrollment_number` with instructor verification (`pending` / `verified`), linked via nullable `examination_submissions.student_profile_id` without altering legacy `student_id TEXT` or fabricating historical student profiles. Require explicit instructor recovery authorization (`fn_authorize_attempt_recovery`) before a different computer/browser can reclaim an in-progress enrollment attempt (preserving `deadlineAt`, shuffle state, and saved answers while revoking the prior device's cookie).
- **Rationale:** Splits an intimidating 30-mark essay into five structured prompts usable one question at a time on mobile/desktop laptops, defeats copy-by-letter/position cheating across neighboring students without breaking deterministic scoring, preserves historical relational integrity on shared `CI-Exam-Portal-V1`, and supports lab computer crashes without letting unauthenticated visitors hijack live attempts by guessing enrollment numbers.
