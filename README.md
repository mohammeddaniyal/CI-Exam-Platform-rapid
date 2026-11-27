# Code Impact Exam (CI-Exam-Platform)

An interactive, curriculum-traced examination and evaluation platform engineered for conducting rigorous, high-precision technical assessments in frontend web development (HTML Foundations and Modern CSS).

Built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, and **Vitest**.

---

## 1. Overview & Core Vision

**Code Impact Exam** delivers an end-to-end examination lifecycle designed specifically for technical education. Every question is mapped directly to authoritative curriculum lesson notes, eliminating syllabus drift.

### Core System Pillars
1. **Curriculum-Traced Question Engine:** 54 verified questions distributed across 7 dynamic sections, covering 100% of the HTML & CSS syllabus across 8 distinct question types.
2. **Anonymous Cryptographic Credentials:** Zero student login accounts or passwords. Candidates receive a collision-resistant **Student Reference Number** (`CI-YYYY-XXXXX`) and a **Private Access Code** (`XXXX-XXXX`) hashed with memory-hard RFC 7914 `scrypt`.
3. **Focused Student Taking Experience:** Synchronized server countdown timer, free bidirectional section navigation, autosave persistence, and dual HTML/CSS code editors with an isolated live preview iframe.
4. **Instructor Rubric Assessment Suite:** Side-by-side practical code review, live sandboxed rendering, criterion-by-criterion rubric scoring, draft saving, and authoritative finalization.
5. **Secure Result Access Portal (`/check-result`):** Rate-limited candidate portal where students verify results using their Reference Number and Private Access Code. Unpublished assessments show a secure "Under Evaluation" state with zero score leakage.
6. **Professional PDF Reports:** Server-side binary PDF generation via `jsPDF` producing official Student Diagnostic Scorecards and confidential Instructor Audit Sheets.

> [!IMPORTANT]
> **Brand Standard:** The official entity name is strictly **Code Impact**. The phrase "Code Impact Academy" is permanently barred across all UI elements, question statements, rubrics, and generated documents.

---

## 2. Technology Stack

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| **Framework** | Next.js (App Router) | `15.5.29` | Server Components, dynamic API routes, optimized asset delivery |
| **UI Library** | React / React DOM | `19.3.1` | Component architecture, state management |
| **Language** | TypeScript | `5.9.3` | Strict type safety (`strict: true`, zero `any` policy) |
| **Styling** | Tailwind CSS / PostCSS | `3.4.19` | Utility-first responsive styling and design tokens |
| **Icons** | Lucide React | `1.77.0` | Accessible vector iconography |
| **PDF Generation** | jsPDF | `4.2.1` | Server-side binary PDF document generation |
| **Test Runner** | Vitest | `5.1.1` | Fast unit, integration, and lifecycle test execution |
| **TypeScript Runner** | tsx | `4.23.15` | Fast CLI TypeScript execution for database seeding and automation |
| **Persistence (Local)** | In-Memory + JSON | File-backed | Development persistence via `.data/*.json` and `globalThis` caches |
| **Persistence (Production)** | PostgreSQL / Supabase | SQL Migration | Production schema with Row-Level Security (`supabase/migrations/`) |

---

## 3. Project Directory Structure

```
CI-Exam-Platform/
├── .data/                      # Local JSON persistence (exams.json, submissions.json) [Git-ignored]
├── docs/                       # Authoritative technical reference documentation
│   ├── API-REFERENCE.md        # API route contracts, request schemas, status codes
│   ├── CURRICULUM-COVERAGE.md  # 112 concepts mapped to question IDs & syllabus files
│   ├── CURRICULUM-INVENTORY.md # Detailed audit of the 18 lesson notes
│   ├── DATABASE.md             # Persistence architecture: dev file storage & production Supabase schema
│   ├── EXAMINATION-BLUEPRINT.md# 7-section model, timing calculations, 100-mark specifications
│   └── UI-UX-GUIDELINES.md     # Design tokens, color system, typography, accessibility
├── notes/                      # 18 Authoritative curriculum markdown lesson files [READ-ONLY]
├── public/
│   └── brand/                  # Vector SVG brand assets (logo, wordmark)
├── scripts/                    # CLI operational utilities
│   ├── reset-test-db.ts        # Safe development database reset and archive script
│   ├── seed-test-db.ts         # Repeatable, idempotent realistic test dataset generator
│   └── verify-testing-workflow.ts # Automated 15-step grading and verification test
├── src/
│   ├── app/                    # Next.js App Router endpoints
│   │   ├── api/
│   │   │   ├── exams/          # Exam definitions and listing endpoints
│   │   │   ├── reports/        # Server-side binary PDF generation & streaming
│   │   │   ├── results/        # Candidate result verification & rate-limiting API
│   │   │   └── submissions/    # Candidate autosave, finalize, and instructor grading
│   │   ├── check-result/       # Student Result Access Portal
│   │   ├── exam/[id]/          # Exam landing, credential generation, and taking UI
│   │   ├── instructor/         # Instructor exam manager, wizard, and grading suite
│   │   ├── layout.tsx          # Root HTML layout with typography configuration
│   │   ├── not-found.tsx       # Branded 404 error handler
│   │   └── page.tsx            # Main homepage with 3 primary action gateways
│   ├── components/             # Reusable UI component library (Button, Card, Badge, Input)
│   ├── data/                   # 54 Verified pre-seeded curriculum questions
│   ├── lib/
│   │   ├── curriculum/         # Traceability and curriculum note validation
│   │   ├── data/               # ExamRepository data abstraction layer
│   │   ├── evaluation/         # Deterministic evaluation engine for all 8 question types
│   │   ├── pdf/                # Multi-page Student and Instructor PDF generators
│   │   └── security/           # Cryptographic reference generation & scrypt hashing
│   └── types/                  # TypeScript type contracts (exam.ts, question.ts)
├── supabase/
│   └── migrations/             # Production PostgreSQL DDL with RLS policies and indexes
├── tests/                      # 68 Passing Vitest unit, integration, and lifecycle tests
├── .env.example                # Production environment variable template
├── AGENTS.md                   # Permanent instruction manual for AI coding agents
├── DECISIONS.md                # Permanent record of product and technical decisions
├── PROJECT-STATE.md            # Authoritative live snapshot of current application status
└── PROGRESS.md                 # Chronological development milestone tracker
```

---

## 4. Getting Started

### 4.1 Prerequisites
- **Node.js:** `v18.18.0` or higher (Recommended: Node.js `20.x` or `22.x` LTS).
- **npm:** `v9.x` or higher (bundled with Node.js).
- **Git:** `2.30+`.

### 4.2 Installation
```bash
# Clone the repository
git clone https://github.com/mohammeddaniyal/CI-Exam-Platform.git
cd CI-Exam-Platform

# Install strictly locked dependencies
npm install
```

### 4.3 Development Server
Start the local Next.js development server:
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 5. Development & Testing Commands

| Command | Action |
|---|---|
| `npm run dev` | Starts the Next.js local development server on port 3000. |
| `npm test` | Runs all 12 Vitest test suites (103 unit, integration, security, and lifecycle tests). |
| `npm run typecheck` | Executes strict TypeScript validation with `--noEmit` (0 errors expected). |
| `npm run build` | Compiles optimized production bundle across all static and dynamic routes. |
| `npm run start` | Serves the compiled production build locally. |
| `npm run db:seed:test` | Resets development storage and seeds the 3 intentional test scenarios (A, B, and C). |
| `npm run db:reset:test` | Backs up `.data/` to `.data/backup/` and cleans submission records. |

---

## 6. Key Application Gateways

- **Homepage:** [http://localhost:3000/](http://localhost:3000/) — Overview with three action gateways.
- **Candidate Examination Landing:** [http://localhost:3000/exam/exam-html-css-foundations](http://localhost:3000/exam/exam-html-css-foundations) — Register name and generate credentials.
- **Result Access Portal:** [http://localhost:3000/check-result](http://localhost:3000/check-result) — Enter Reference Number and Private Access Code to view published scorecards.
- **Instructor Access Sign-In:** [http://localhost:3000/instructor/login](http://localhost:3000/instructor/login) — Server-verified access key entry gating all `/instructor/*` portals.
- **Instructor Exam Manager:** [http://localhost:3000/instructor/exams](http://localhost:3000/instructor/exams) — Manage exams, durations, and active states (authenticated).
- **Instructor Exam Wizard:** [http://localhost:3000/instructor/exams/new](http://localhost:3000/instructor/exams/new) — Author custom section-based assessments (authenticated).
- **Instructor Submissions & Grading Portal:** [http://localhost:3000/instructor/submissions](http://localhost:3000/instructor/submissions) — Review submissions, grade practical code, and publish scorecards (authenticated).

### Instructor Access Key Configuration & Rotation
Set `INSTRUCTOR_ACCESS_KEY` (and `AUTH_SECRET` / optional `INSTRUCTOR_SESSION_SECRET`) in `.env.local` or deployment environment variables (see `.env.example`).
- **Fail-Closed Production:** In production (`NODE_ENV=production`), `/api/instructor/auth` refuses logins (`503`) unless `INSTRUCTOR_ACCESS_KEY` is explicitly set. In local non-production runs without `.env.local` overrides, configure `INSTRUCTOR_ACCESS_KEY` in `.env.local` or use the non-production development default in `src/lib/security/instructor-auth.ts`.
- **Key Rotation:** Updating `INSTRUCTOR_ACCESS_KEY` on the server immediately invalidates all previously issued `ci_instructor_auth` cookies via the session's key-epoch fingerprint (`kf`).

---

## 7. Testing Environment & Three Seeded Scenarios

The repository includes a dedicated development-only seed mechanism (`NODE_ENV !== 'production'`) matching the 100-mark / 60-minute exam:

```bash
npm run db:seed:test
```

This clears stale fixtures and generates **3 intentional test scenarios**:
- **Scenario A — Completed Student:** Realistic mix of objective answers with good score, all 5 practicals graded, and result published (`published`).
- **Scenario B — Pending Practical Evaluation:** Mixed correct, incorrect, and unanswered objective items with all 5 practicals submitted and pending manual review (`needs_manual_review`, not published).
- **Scenario C — Mixed Performance:** Realistic mixed objective answers with partial practical rubric marks and published feedback (`published`).

Generated credentials for local verification are written to `.test-credentials.json` (Git-ignored). To restore a clean empty submission store without scenarios, run `npm run db:reset:test`. Production environments never auto-seed dummy student submissions.

---

## 8. Production Deployment

### Vercel Deployment
1. Connect the GitHub repository to Vercel.
2. Next.js 15 App Router is detected automatically with Node.js 20+ runtime.
3. Configure environment variables from `.env.example`.

### Supabase / PostgreSQL Setup
For durable multi-region cloud persistence:
1. Create a Supabase project.
2. Execute the complete DDL migration located at:
   `supabase/migrations/20261124000001_initial_schema.sql`
3. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in Vercel.

---

## 9. Authoritative Project Memory & Documentation

For developers and AI coding agents continuing work on this platform:
- [AGENTS.md](AGENTS.md) — Permanent instruction manual, constraints, abstractions, and session protocols.
- [PROJECT-STATE.md](PROJECT-STATE.md) — Live verified snapshot of current codebase status.
- [DECISIONS.md](DECISIONS.md) — Permanent record of all ratified architectural and technical decisions.
- [PROGRESS.md](PROGRESS.md) — Chronological milestone tracker and test results.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design, two-phase grading lifecycle, and security model.
- [docs/DATABASE.md](docs/DATABASE.md) — Local persistence layer and Supabase production schema.
- [docs/API-REFERENCE.md](docs/API-REFERENCE.md) — Full API endpoint contracts and request/response specifications.
- [docs/EXAMINATION-BLUEPRINT.md](docs/EXAMINATION-BLUEPRINT.md) — 7-section question distribution and timing specification.
- [docs/CURRICULUM-COVERAGE.md](docs/CURRICULUM-COVERAGE.md) — 112 concepts mapped to syllabus files & question IDs.
- [docs/CURRICULUM-INVENTORY.md](docs/CURRICULUM-INVENTORY.md) — Syllabus teaching sequence and pedagogical boundaries.
- [docs/UI-UX-GUIDELINES.md](docs/UI-UX-GUIDELINES.md) — Design tokens, color palette, typography, and screen layouts.
