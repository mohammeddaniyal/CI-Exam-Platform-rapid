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
│  │  │  - Monaco Editor / Split-View│    │  - /api/results/verify      │  │  │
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
- **Code Editor:** Monaco Editor for practical HTML/CSS assessments.
- **PDF Generation:** Server-side `jsPDF` for candidate performance reports and instructor audit logs.
- **Cryptographic Security:** Node.js native `crypto` module (scrypt / Argon2id-compatible key derivation).
- **Testing:** Vitest with test isolation guards.

---

## 2. Directory Structure

```
CI-Exam-Platform/
├── .data/                      # Local JSON persistence (gitignored)
│   ├── exams.json              # Published and draft examination definitions
│   └── submissions.json        # Candidate submissions, answers, and evaluations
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
│   │   ├── (instructor)/       # Instructor portal route group
│   │   │   ├── dashboard/      # Metrics, candidate progress, quick actions
│   │   │   ├── exams/          # Exam builder and section configuration
│   │   │   ├── questions/      # Question bank and verification
│   │   │   └── results/        # Candidate grading queue and detail evaluation
│   │   ├── exam/
│   │   │   └── [id]/           # Candidate examination flow
│   │   │       ├── page.tsx    # Candidate entry & credential generator screen
│   │   │       └── take/       # Active exam interface (7-section dynamic layout)
│   │   ├── results/
│   │   │   └── verify/         # Candidate self-service result portal
│   │   ├── api/                # Server-side REST API handlers
│   │   │   ├── exams/          # Exam CRUD and student payloads
│   │   │   ├── submissions/    # Start, autosave, and finalize endpoints
│   │   │   ├── results/        # Credential verification endpoint
│   │   │   └── reports/        # jsPDF streaming endpoint
│   │   ├── layout.tsx          # Root HTML skeleton
│   │   └── page.tsx            # Candidate portal landing page
│   ├── components/             # Reusable UI component library
│   │   ├── exam/               # Question renderers, section navigator, timer
│   │   ├── editor/             # Monaco editor & sandboxed live preview iframe
│   │   ├── results/            # Performance breakdown, category cards
│   │   └── ui/                 # Buttons, dialogs, badges, inputs
│   ├── lib/                    # Core business logic and engines
│   │   ├── data/               # ExamRepository (persistence abstraction)
│   │   ├── evaluation/         # Auto-grader and rubric scoring engine
│   │   ├── security/           # Credential generator and password hashing
│   │   └── pdf/                # jsPDF report generation templates
│   └── types/                  # Canonical TypeScript definitions
│       ├── exam.ts             # Exam, section, and submission interfaces
│       └── question.ts         # Question, rubric, and evaluation interfaces
├── supabase/                   # Supabase database migrations
│   └── migrations/
│       └── 20261124000001_initial_schema.sql # Production PostgreSQL schema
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
- The `/api/results/verify` endpoint tracks failed attempts per Student Reference Number and IP.
- Accounts are locked for 15 minutes after 5 consecutive failed verification attempts.
- Constant-time verification comparisons prevent timing attacks.

---

## 5. Practical Code Editor & Preview Sandbox

For practical challenges (`practical` question type):
- **Editor:** Integrated Monaco Editor with full syntax highlighting, indentation, and autocomplete for HTML and CSS.
- **Sandbox Execution:** Rendered in a sandboxed `<iframe>` with `sandbox="allow-scripts"` (restricting parent DOM access, cookie access, and top-level navigation).
- **Communication:** Parent injects code into iframe via `srcdoc` or blob URL with debounce protection.

---

## 6. Official PDF Performance Reporting

Official reports are generated server-side using `jsPDF` (`src/lib/pdf/report-generator.ts`):
- **Brand Compliance:** Strictly branded as **Code Impact**.
- **Student Performance Report:** Includes student credentials, overall score, grade classification, section-by-section breakdown, and category mastery levels.
- **Instructor Audit Log:** Includes complete question-by-question breakdown, candidate answers, rubric criteria marks, and instructor feedback notes.
- **Security Guard:** `/api/reports/[submissionId]?type=student` returns HTTP 403 Forbidden if `evaluationStatus !== 'published'`. Instructors can download audit logs at any time.
