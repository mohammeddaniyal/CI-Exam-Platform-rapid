# Code Impact Exam — AI Agent Instructions & Permanent Project Memory

> **Notice to all AI Coding Agents:**  
> This file is the permanent, authoritative instruction manual for working on the **Code Impact Exam** repository. You must read and follow this guide before making any changes.

---

## 1. Product Identity & Purpose

- **Product Name:** Code Impact Exam
- **Brand Standard:** Strictly **Code Impact**. The phrase "Code Impact Academy" is permanently barred across all code, comments, prompts, UI labels, footers, PDFs, and documentation.
- **Product Scope:** An internal, curriculum-traced examination and evaluation platform for students learning frontend web development.
- **Examinable Curriculum:** HTML (Days 00–04) and Modern CSS (Days 05–15). JavaScript is explicitly excluded from the examination scope.
- **Curriculum Source of Truth:** The `notes/` directory contains 18 authoritative lesson markdown files. Never edit, rename, reorganize, or delete files in `notes/`.

---

## 2. Core Operating Rules & Session Protocols

### 2.1 Beginning of Session Protocol
Every agent starting a session on this project must:
1. **Read `AGENTS.md`** (this document) to understand constraints and non-negotiables.
2. **Read `PROJECT-STATE.md`** to know the exact verified implementation state.
3. **Read `DECISIONS.md`** to understand why architectural choices were made and avoid proposing rejected ideas.
4. **Inspect the actual code** in `src/` relevant to the task before modifying it.
5. **Check Git status** (`git status`) to ensure the working tree is clean.
6. **Identify unfinished tasks** before starting new work. Do not create new roadmaps or audits if an implementation task was requested.

### 2.2 End of Session Protocol
Before ending a session, every agent must:
1. **Verify TypeScript compilation:** `npm run typecheck` (`tsc --noEmit`) must exit with 0 errors.
2. **Verify Automated Tests:** `npm test` (`vitest run`) must pass 100% of tests.
3. **Verify Production Build:** `npm run build` must compile cleanly across all routes.
4. **Update `PROJECT-STATE.md`** with verified facts matching actual source code. Never claim an unverified or planned feature is completed.
5. **Update `PROGRESS.md`** with completed milestones.
6. **Update `DECISIONS.md`** only if a meaningful new architectural decision was made.
7. **Leave working code:** Never leave broken types, failing tests, or uncommitted syntax errors.

---

## 3. Technology Stack & Key Conventions

- **Next.js 15 (App Router):** Server Components by default; Client Components (`'use client'`) only when interactive state, hooks, or event listeners are required.
- **React 19:** Functional components, standard hooks (`useState`, `useEffect`, `useCallback`, `use`).
- **TypeScript 5:** Strict mode enabled (`strict: true`). Zero `any` policy. Always import shared types from `@/types/exam` or `@/types/question`.
- **Tailwind CSS 3:** Standard utility classes. Use the `cn(...)` utility (`clsx` + `tailwind-merge`) from `@/lib/utils` for conditional class joining.
- **Icons:** `lucide-react`. Use consistent icon sizing (typically `w-4 h-4` or `w-5 h-5`).
- **PDF Generation:** `jspdf` via `src/lib/pdf/report-generator.ts`. Binary array buffers returned via server endpoints with `Content-Type: application/pdf`.
- **Testing:** Vitest (`vitest run`). Unit tests located in `tests/`.

---

## 4. Existing Abstractions — MUST REUSE (Never Re-invent)

Always reuse these battle-tested application abstractions instead of writing ad-hoc logic:

### 4.1 Data Repository (`src/lib/data/exam-repository.ts`)
- `ExamRepository.getExam(id)` / `ExamRepository.getExamById(id)`: Fetches full examination metadata.
- `ExamRepository.getQuestionById(id)`: Fetches a canonical question definition.
- `ExamRepository.startSubmission(examId, details)`: Initiates an attempt, collision-retries Student Reference Number generation, hashes access code, and returns one-time plaintext access code.
- `ExamRepository.saveAnswer(submissionId, answer)`: Persists student answer in memory and file storage.
- `ExamRepository.finalizeSubmission(submissionId)`: Locks student submission against further edits and runs initial objective auto-scoring.
- `ExamRepository.gradePracticalQuestion(submissionId, questionId, criteriaMarks, feedback)`: Records instructor rubric marks and qualitative feedback for practical challenges.
- `ExamRepository.finalizeGrading(submissionId)`: Enforces that all practical challenges have rubric marks before transitioning status to `ready_to_publish`.
- `ExamRepository.publishResult(submissionId)`: Transitions status to `published`, records `publishedAt`, and sets `resultVersion = 1`.
- `ExamRepository.reopenResult(submissionId, reason)`: Reopens published result to `under_review` and increments `resultVersion`.
- `ExamRepository.regenerateAccessCode(submissionId)`: Replaces credentials with a new access code and returns the plaintext code once for instructor communication.
- `ExamRepository.getSubmissionByReference(ref)`: Resolves submission record by Student Reference Number.
- `ExamRepository.getEvaluationReport(submissionId)`: Generates full structured evaluation report.

### 4.2 Security & Credential Engine (`src/lib/security/credentials.ts`)
- `generateStudentReference()`: Generates `CI-{YEAR}-{XXXXX}` using 32-character unambiguous alphabet (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ`). Zero modulo bias.
- `generatePrivateAccessCode()`: Generates `XXXX-XXXX` (~40 bits entropy).
- `hashAccessCode(code)`: Computes memory-hard RFC 7914 `scrypt` hash with a fresh 16-byte random salt.
- `verifyAccessCode(candidateCode, storedHash, storedSalt)`: Constant-time authentication via `crypto.timingSafeEqual`.
- `normalizeStudentReference(raw)` / `normalizeAccessCode(raw)`: Standardizes casing and strips spaces/hyphens.

### 4.3 Evaluation Engine (`src/lib/evaluation/evaluator.ts`)
- `evaluateSubmission(questions, answers, meta)`: Deterministically calculates all objective scores, detects pending practical reviews, computes topic diagnostics, and aggregates section breakdowns.
- `evaluateAnswer(question, answer, practicalGrade)`: Evaluates a single question against canonical rules.

### 4.4 PDF Generator (`src/lib/pdf/report-generator.ts`)
- `generateStudentReportPDF(report, exam)`: Generates official Student Diagnostic Scorecard.
- `generateInstructorReportPDF(report, exam, submission)`: Generates confidential Instructor Audit Record.

---

## 5. Critical Constraints & Security Rules

1. **Zero Plaintext Access Code Persistence:**
   Plaintext access codes are returned **only once** upon registration or instructor regeneration. Never persist plaintext access codes in database, JSON files, local storage, or application logs. Only store `accessCodeHash` and `accessCodeSalt`.
2. **No Answer Key Leaks:**
   Never send canonical answers (`correctAnswer`) or internal explanations to the student taking client. The student exam payload must be sanitized using `ExamRepository.getStudentExamPayload()`.
3. **No Premature Score Leaks:**
   Never display partial scores with unreviewed practical challenges counted as 0 to students. Submissions with unreviewed practicals remain in `needs_manual_review`.
4. **Publishing Gate:**
   An examination submission cannot be published until all practical challenges have received rubric evaluation. Candidates cannot access results on `/check-result` or download PDF reports until the status is `published`.
5. **Rate Limiting:**
   The result verification API (`/api/results/verify`) must enforce rate limiting (maximum 5 attempts per 15 minutes per IP/reference) to prevent brute-force attacks against access codes.
6. **No Arbitrary Server Code Execution:**
   Practical HTML & CSS submissions are rendered client-side inside a sandboxed `<iframe>` (`sandbox="allow-scripts"`). Never execute student code in server runtime or headless node processes.
7. **Curriculum Traceability:**
   Every question must cite a verified source file in `notes/` and a specific heading.

---

## 6. Prohibited Scope Expansions

Do **NOT** implement or propose any of the following:
- Student login accounts, passwords, or persistent student dashboards.
- Payment gateways, subscription models, or checkout workflows.
- Webcams, proctoring software, microphone monitoring, or browser lockdown agents.
- External email delivery (Gmail API, SendGrid, Resend) — reports are downloaded directly as PDFs.
- AI autonomous grading — practical questions are graded by human instructors using criteria rubrics.
- Heavy backend frameworks (NestJS, Express, FastAPI) — Next.js App Router handles all API routes.
- Redis, RabbitMQ, Docker containers, or microservices — keep architecture lightweight and unified.

---

## 7. Git & Development Hygiene

- **Never perform destructive git commands:** Do not run `git reset --hard` or `git clean -fd` without explicit user instruction.
- **Never delete or modify files in `notes/`:** Curriculum lessons are read-only assets.
- **Never commit credentials:** Keep `.env*`, `.data/`, `.test-credentials.json`, and local testing guides git-ignored and verify staged files before committing.
- **Verify before declaring done:** Always run `npm test`, `npm run typecheck`, and `npm run build` before concluding work.
- **Auto-Commit & Push After Verified Work:** The repository owner has granted permanent authorization to commit and push verified changes without asking for confirmation. Once checks pass cleanly and no sensitive/ignored files are staged, commit with a clear, descriptive conventional commit message and push to `origin main`.

---

## 8. Authoritative Documentation Index

All developers and agents should refer to these modular technical documents:
- [README.md](README.md) — System overview, setup guide, and developer manual.
- [PROJECT-STATE.md](PROJECT-STATE.md) — Live verified status of features and metrics.
- [DECISIONS.md](DECISIONS.md) — 26 ratified architectural decision records.
- [PROGRESS.md](PROGRESS.md) — Chronological milestone development history.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design, two-phase grading lifecycle, and security model.
- [docs/DATABASE.md](docs/DATABASE.md) — Dual persistence architecture: local file store and Supabase schema.
- [docs/API-REFERENCE.md](docs/API-REFERENCE.md) — Complete REST API reference, request/response formats, and security rules.
- [docs/EXAMINATION-BLUEPRINT.md](docs/EXAMINATION-BLUEPRINT.md) — 35 active questions (7 sections, 100 marks, 60 minutes) and question bank partition.
- [docs/CURRICULUM-COVERAGE.md](docs/CURRICULUM-COVERAGE.md) — 112 concepts mapped to syllabus notes and question IDs.
- [docs/CURRICULUM-INVENTORY.md](docs/CURRICULUM-INVENTORY.md) — 18-lesson curriculum inventory and pedagogical boundaries.
- [docs/UI-UX-GUIDELINES.md](docs/UI-UX-GUIDELINES.md) — Design tokens, color system, typography, and component standards.
