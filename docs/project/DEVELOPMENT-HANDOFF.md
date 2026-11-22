# Code Impact Exam — Comprehensive Development Handoff

**Authoritative Engineering Transition Document**  
**Repository:** [CI-Exam-Platform](https://github.com/mohammeddaniyal/CI-Exam-Platform.git)  
**Date:** November 22, 2026  
**Status:** In Active Development (Milestones P1–P3 & R1–R6 Complete; Priority 4 Next)

---

## 1. Project Overview & Purpose

The **Code Impact Exam** platform is an interactive, responsive assessment platform purpose-built for conducting technical examinations in frontend web development (specifically HTML Foundations and Modern CSS). 

The platform serves two primary personas:
1. **Instructors:** Build section-based examinations, configure question pools, monitor student progress, manually evaluate practical coding challenges using standardized criteria rubrics, and generate confidential PDF examination audit reports.
2. **Students:** Undertake timed, distraction-free assessments with real-time countdown synchronization, bidirectional section/question navigation, interactive question widgets, dual-pane practical code editors with live sandboxed preview, and instant diagnostic result feedback.

> **Brand Compliance Directive:**  
> The official entity name is strictly **Code Impact**. The phrase "Code Impact Academy" is permanently prohibited across all UI text, question prompts, rubric criteria, and generated PDF reports.

---

## 2. Technology Stack

| Layer | Technology | Version / Configuration | Purpose |
|---|---|---|---|
| **Framework** | Next.js (App Router) | `15.5.29` | Full-stack React framework, Server Components, API routes |
| **Runtime UI** | React / React DOM | `19.3.1` | Component architecture, state management |
| **Language** | TypeScript | `5.9.3` | Strict type checking (`strict: true`, zero `any` policy) |
| **Styling** | Tailwind CSS / PostCSS | `3.4.19` / `8.5.33` | Utility-first responsive styling and design tokens |
| **Icons** | Lucide React | `1.77.0` | Accessible vector iconography |
| **PDF Generation** | jsPDF | `4.2.1` | Server-side binary PDF generation for reports |
| **Testing Engine** | Vitest | `5.1.1` | Fast unit & integration test runner (`vitest run`) |
| **Data Persistence** | In-Memory / File JSON | Global Node.js Maps + `.data/*.json` | Rapid development persistence (Supabase migration planned) |

---

## 3. Current Application Architecture

### 3.1 Directory Organization
```
exam-application/
├── docs/
│   └── project/                         # Centralized architectural & project documentation
│       ├── ARCHITECTURE.md              # Target system architecture & Supabase schema
│       ├── CURRICULUM-COVERAGE-MATRIX.md# 112 concepts mapped to question IDs
│       ├── CURRICULUM-INVENTORY.md      # Detailed syllabus audit across 18 teaching files
│       ├── DECISIONS.md                 # 14 ratified architectural decisions
│       ├── DEVELOPMENT-HANDOFF.md       # (This document) Master continuity guide
│       ├── EXAMINATION-BLUEPRINT.md     # Authoritative 7-section, 54-Q, 100-mark blueprint
│       ├── EXAMINATION-ARCHITECTURE-REDESIGN.md # Extensible domain & dynamic section specs
│       ├── EXAMINATION-REDESIGN-IMPLEMENTATION-PLAN.md # Phased engineering gates
│       ├── NEW-SYSTEM-SETUP.md          # Fresh machine developer setup guide
│       ├── PRODUCT-SPECIFICATION.md     # Persona workflows & functional specs
│       ├── PROGRESS.md                  # Milestone status & test result matrix
│       ├── QUESTION-ENGINE.md           # Schema, scoring models & validation rules
│       └── UI-UX-GUIDELINES.md          # Design system, color tokens & typography
├── notes/                               # 18 Authoritative teaching lesson markdown files (READ-ONLY)
├── public/
│   └── brand/                           # Crisp vector SVG brand assets (logo, wordmark)
├── src/
│   ├── app/                             # Next.js App Router endpoints
│   │   ├── api/
│   │   │   ├── exams/                   # Exam list & creation endpoints
│   │   │   ├── reports/                 # Server-side binary PDF streaming
│   │   │   └── submissions/             # Autosave, submission & instructor grading
│   │   ├── exam/[id]/                   # Candidate landing, taking interface, and results
│   │   ├── instructor/                  # Exam management, wizard & grading portals
│   │   ├── layout.tsx                   # Root HTML shell with font configuration
│   │   ├── not-found.tsx                # Custom branded 404 handler
│   │   └── page.tsx                     # Landing page with role selector
│   ├── components/
│   │   ├── brand/                       # Reusable vector brand components
│   │   ├── content/                     # Zero-dependency XSS-safe markdown & code renderers
│   │   └── ui/                          # Button, Card, Badge, Input component primitives
│   ├── data/
│   │   └── sample-questions.ts          # 54 Authoritative pre-seeded curriculum questions
│   ├── lib/
│   │   ├── curriculum/                  # Traceability & notes validation
│   │   ├── data/                        # ExamRepository with global stores & JSON fallback
│   │   ├── evaluation/                  # Deterministic scoring engine for all 8 types
│   │   ├── pdf/                         # Multi-page student & instructor PDF generator
│   │   ├── questions/                   # Workflow states & question helpers
│   │   └── utils.ts                     # Tailwind class merging utility (`cn`)
│   └── types/
│       ├── exam.ts                      # Exam, ExamSection, ExamSubmission interfaces
│       └── question.ts                  # Question, QuestionType, Rubric interfaces
└── tests/                               # 51 Passing Vitest unit & integration suites
```

### 3.2 Data Flow Architecture
1. **Curriculum Traceability:** Questions are strictly mapped to `notes/day-XX.md` and verified at build time via `src/lib/curriculum/curriculum-validator.ts`.
2. **Dynamic Section Model:** Exams are composed of `ExamSection[]` containing ordered question IDs. Questions are rendered dynamically per section with free bidirectional navigation.
3. **Student Session Sanitization:** Prior to transmission to the browser client, `ExamRepository.getStudentExamPayload()` strips all canonical answers, explanation text, and `isCorrect` markers to prevent client-side inspection tampering.
4. **Authoritative Server Timer:** The server records `startedAt` and computes `deadlineAt = startedAt + duration`. Client submissions are validated against this server deadline.
5. **Autosave Pipeline:** Client answers are synced to `/api/submissions/[id]` on every answer change (debounced) with in-memory store updates.
6. **Evaluation Pipeline:** Upon final submission, objective questions are scored deterministically by `Evaluator.evaluateSubmission()`. Submissions with practical challenges are flagged `needs_manual_review` with provisional reporting.
7. **Instructor Manual Grading:** Instructors review practical challenges in `/instructor/submissions/[id]`, test code in an isolated live preview iframe, assign rubric scores, and lock final grades via `/api/submissions/[id]/grade`.

---

## 4. Completed Milestones

### Phase 0: Project Discovery & Syllabus Audit ✅
- Cataloged all 18 teaching files in `notes/` covering 112 discrete learning concepts across HTML (Days 00–04) and CSS (Days 05–15).
- Established documentation baseline in `docs/project/`.

### Priority 1: Question Engine & Validation ✅
- Strict type definitions (`src/types/question.ts`) with question approval state machine (`draft` -> `approved` / `rejected` -> `archived`).
- Curriculum validator verifying source note file existence and section presence.
- Deterministic scoring engine for initial 7 question types.
- 28 passing unit tests.

### Priority 2: Examination Experience & State Management ✅
- **M2.1: Foundation & Design System:** Custom Tailwind color tokens, Lucide icons, branded SVGs, UI component library.
- **M2.2: Instructor Examination Creation:** Wizard interface (`/instructor/exams/new`) supporting draft/published states, time limits, and question selection.
- **M2.3: Student Taking Experience:** Dedicated taking UI (`/exam/[id]/take`) with real-time countdown timer, pulse warning at < 5 minutes, question grid with status indicators, dual HTML/CSS editors with live preview.
- **M2.4: State & Submission:** Server deadline enforcement, debounced autosave, duplicate submission prevention, and result routing.

### Priority 3: Evaluation & Reporting ✅
- **M3.1: Automatic Evaluation Engine:** Deterministic scoring, zero fabricated marks for practical challenges, topic-wise strength (>= 80%) and revision (< 50%) insights.
- **M3.2: Instructor Grading Suite:** `/instructor/submissions/[id]` portal with candidate metadata, HTML/CSS syntax view, sandboxed live preview, rubric scoring, and finalized result locking.
- **M3.3: Professional PDF Reports:** Server-side PDF generation using `jspdf` for both Student Diagnostic Reports and Confidential Instructor Audit Sheets.

### Architecture Redesign (R1–R6) ✅
- **R1: Extensible Domain & Type System:** Added `ordering` question type, dynamic `ExamSection` model, and multi-language `QuestionDomain` union (`html`, `css`, `c`, `cpp`, `java`, `python`).
- **R2: Data Layer Adapter:** Updated `ExamRepository` with backward compatibility wrapping legacy flat exams into a single section.
- **R3: Question Bank Expansion:** Expanded from 20 to 54 authoritative questions covering 100% of the 18 curriculum files.
- **R4: Free Section Navigation:** Bi-directional section switching, question badges, and section pacing targets.
- **R5: Evaluation & Section Breakdown:** Section-wise marks tallying and PDF section header banners.
- **R6: Automated Verification:** 51 passing tests, 0 TypeScript errors, 15/15 successful Next.js production routes.

### UI/UX Master Audit & Quality Hardening ✅
- **Custom Content Pipeline:** Replaced vulnerable third-party markdown renderers with native React `<QuestionContent>`, `<CodeBlock>`, and `<InlineContent>` with HTML/CSS token styling and zero external runtime dependencies.
- **DEF-01 (Code Fence Bug):** Resolved multi-block markdown parsing on Question 47 (`CSS-D11-S04-001`).
- **DEF-02 (Option Backticks):** Formatted raw backtick strings into styled inline code badges across 65+ question choices.
- **DEF-03 (Duplicate Code Blocks):** Intelligently suppressed redundant code block display when the question statement already embed syntax.
- **DEF-04 (PDF Page Overflow):** Added dynamic height calculation and automated page breaks (`checkPageBreak`) to prevent table headers overlapping margins.
- **DEF-05 (Mobile Question Navigator):** Added collapsible toggle button for screen widths < 1024px.
- **DEF-06 (Touch Targets & Accessibility):** Ensured minimum 36px touch targets on reordering buttons and explicit focus-visible indicators.

---

## 5. Current 54-Question Examination Structure

The authoritative examination (`exam-html-css-foundations`) is structured into **7 dynamic sections** totaling **54 questions**, **100 marks**, and an allocated time of **110 minutes** (86.25 min active solving + 23.75 min buffer):

| Section | Title | Questions | Marks | Primary Focus |
|---|---|:---:|:---:|---|
| **Section 1** | HTML Fundamentals | 8 | 13 | Web history, client-server, document skeleton, doctype, tags |
| **Section 2** | HTML Semantics & Forms | 8 | 14 | Semantic structure, accessibility, input types, attributes, validation |
| **Section 3** | CSS Foundations & Selectors | 7 | 11 | Syntax, anatomy, class vs ID, combinators, specificity hierarchy |
| **Section 4** | Box Model & Display Mechanics | 8 | 14 | Content, padding, border, margin, box-sizing math, display types |
| **Section 5** | CSS Layout Systems (Flex & Grid) | 10 | 18 | Flex container/items, axes, alignment, Grid template areas, fr units |
| **Section 6** | Positioning, Pseudo-Classes & Modern CSS | 10 | 15 | Static, relative, absolute, fixed, sticky, `:hover`, `:nth-child`, variables |
| **Section 7** | Practical Coding Challenges | 3 | 15 | Practical 1 (Form), Practical 2 (Grid), Practical 3 (Flexbox Card) |
| **Total** | **7 Dynamic Sections** | **54** | **100** | **110 Minutes Allocated Duration** |

---

## 6. Question Types & Deterministic Scoring Rules

The platform supports **8 interactive question types**:

1. **`single-choice` (Binary 1/0):** Single radio selection. Full marks for exact option ID match; 0 otherwise.
2. **`multi-select` (All-or-Nothing):** Checkbox group. Full marks only if the student's selected IDs match the canonical array exactly (order-insensitive). Any extra or omitted choice awards 0 marks.
3. **`predict-output` (Binary 1/0):** Radio choice or normalized string deduction predicting visual rendering or CSS computed values.
4. **`find-error` (Binary 1/0):** Identification of syntax bugs, invalid nesting, or illegal attributes.
5. **`code-completion` (Normalized String):** Active recall fill-in-the-blank. Trims whitespace, ignores semicolon discrepancies where harmless, matches canonical string.
6. **`matching` (Proportional):** Left-to-right paired mappings. Proportional score awarded based on correct pairs: `(correctPairs / totalPairs) * marks`.
7. **`ordering` (All-or-Nothing):** Sequence arrangement via Move Up / Move Down buttons. Full marks only if the array of item IDs strictly matches canonical order.
8. **`practical` (Manual Rubric Only):** Dual HTML/CSS code editors. Automatically receives 0 marks on submission, sets submission status to `needs_manual_review`, and awaits instructor grading via predefined rubric criteria.

---

## 7. Key Architectural Decisions (Summary of Decisions 001–014)

- **Curriculum Notes Directory:** Authoritative notes live in `notes/` (18 markdown files). The reference in `src/lib/curriculum/curriculum-validator.ts` points strictly to `notes`.
- **Scope Exclusion:** JavaScript is explicitly excluded from this examination scope.
- **Server-Authoritative Timing:** Submission deadlines are computed server-side (`startedAt + duration`). Client timers are visual only.
- **Sanitized Student Payloads:** Answers, explanations, and rubric secrets are never sent to the candidate browser before submission.
- **No Negative Marking:** Beginner-friendly pedagogical model; incorrect answers yield 0 marks without deductions.
- **Server-Side PDF Generation:** PDF documents are built server-side via `jspdf` to prevent client tampering and avoid large browser bundle downloads.
- **Vector Brand Assets:** All branding relies on SVG vectors (`public/brand/`) preventing pixelation in PDF prints.
- **Extensible Domains:** Domain types support future expansion (`c`, `cpp`, `java`, `python`) without redesigning taking or evaluation engines.

---

## 8. Current Persistence Implementation & Limitations

### 8.1 Implementation
- **Data Repository:** `src/lib/data/exam-repository.ts`.
- **Memory Store:** Node.js global singleton (`global.__codeImpactExamStores`) maintaining `questionsStore`, `examsStore`, and `submissionsStore`.
- **Disk Persistence Fallback:** Automatically saves and loads from `.data/exams.json` and `.data/submissions.json`.
- **Auto-Seeding:** If stores are empty, `seedData()` automatically loads the 54 verified questions from `src/data/sample-questions.ts` and configures the standard 100-mark examination `exam-html-css-foundations`.

### 8.2 Architectural Limitations
- **Ephemeral in Serverless:** When deployed to stateless serverless hosts (such as standard Vercel serverless functions), local disk writes to `.data/` do not persist across instance reboots or multiple parallel lambdas.
- **No Concurrent File Locking:** In-memory writes to `.data/*.json` use synchronous `fs.writeFileSync`, which does not guarantee atomic write safety under heavy multi-candidate concurrency.
- **No Multi-Instructor RBAC:** All users accessing `/instructor/*` share the same view; user authentication is currently stubbed for local development.

---

## 9. Known Bugs & Technical Debt

1. **Authentication Stub:** Instructor endpoints (`/instructor/*`, `/api/submissions/[id]/grade`) currently lack server-side session authentication tokens. Anyone with the URL can access instructor grading in development.
2. **Practical Preview Execution:** The live preview iframe uses `sandbox="allow-scripts"`. While suitable for HTML/CSS rendering, future JavaScript challenges would require an isolated domain worker.
3. **Client Autosave Retries:** Autosave currently syncs on change with debouncing; an offline queue with retry exponential backoff has not yet been built.
4. **Supabase Schema Not Connected:** The database tables designed in `docs/project/ARCHITECTURE.md` are documented in SQL but not yet connected to a live Supabase client.

---

## 10. Remaining Work & Recommended Next Milestone

### Next Recommended Milestone: **Priority 4 — Advanced Assessment & Cohort Analytics**
1. **Analytics Dashboard (`/instructor/analytics`):**
   - Cohort score distribution histograms (mean, median, standard deviation).
   - Item discrimination index ($r_{pbi}$) and item difficulty index ($p$-value) to detect outlier questions.
   - Question-by-question candidate drop-off and error heatmaps.
2. **Export Capabilities:**
   - Bulk export submissions and score breakdown to CSV and Excel.
   - Batch PDF download for entire student cohorts.
3. **Assessment Customization:**
   - Randomized question order toggle per candidate.
   - Randomized choice option ordering for objective questions.

### Subsequent Milestone: **Priority 5 — Production Persistence & Security**
1. Connect Supabase PostgreSQL database using schemas in `ARCHITECTURE.md`.
2. Implement Row Level Security (RLS) policies.
3. Implement password/magic-link instructor authentication.
4. Configure production deployment pipelines (Vercel + Supabase).

---

## 11. Clear Status Matrix: What is Complete, Partial, and Pending

```
┌────────────────────────────────────────────────────────┬─────────────┐
│ Capability / Component                                 │ Status      │
├────────────────────────────────────────────────────────┼─────────────┤
│ 18 Teaching Files Curriculum Audit (HTML & CSS)        │ COMPLETED ✅│
│ 54 Curriculum Questions Authored & Validated           │ COMPLETED ✅│
│ 7 Dynamic Sections Examination Data Model              │ COMPLETED ✅│
│ 8 Interactive Question Types & Deterministic Scoring   │ COMPLETED ✅│
│ Real-Time Synced Countdown Timer with Deadline Check   │ COMPLETED ✅│
│ Free Bidirectional Question & Section Navigation       │ COMPLETED ✅│
│ Dual HTML/CSS Editors with Sandboxed Live Preview      │ COMPLETED ✅│
│ Debounced Server-Authoritative Autosave                │ COMPLETED ✅│
│ Instructor Grading Suite for Practical Rubrics         │ COMPLETED ✅│
│ Server-Side Multi-Page PDF Generation (Student & Staff)│ COMPLETED ✅│
│ Custom Zero-Dependency React Content Rendering Engine  │ COMPLETED ✅│
│ 51 Vitest Unit & Integration Tests (100% Passing)      │ COMPLETED ✅│
│ Next.js App Router 15/15 Production Route Compilation  │ COMPLETED ✅│
│ ────────────────────────────────────────────────────── │ ─────────── │
│ Local File/In-Memory Persistence (.data/*.json)        │ PARTIAL ⚠️  │
│ Instructor Authentication & Session Protection         │ PENDING ⏳  │
│ Supabase PostgreSQL & RLS Integration                  │ PENDING ⏳  │
│ Cohort Analytics & Question Discrimination Metrics     │ PENDING ⏳  │
│ Batch CSV / Cohort Zip PDF Export                      │ PENDING ⏳  │
└────────────────────────────────────────────────────────┴─────────────┘
```

> **Evidence-Based Production Assessment:**  
> The application is **feature-complete and thoroughly verified for single-server/local evaluation environments** (51/51 tests passing, zero TypeScript errors, clean production build). However, it is **not yet production-ready for multi-tenant, serverless deployment** until database persistence (Supabase) and authentication (Priority 5) are implemented.

---

## 12. Direct Instructions for the Next AI Agent

When continuing development on this repository:
1. **Preserve Curriculum Integrity:** Never alter files in `notes/`. They are authoritative reference notes.
2. **Strict Brand Adherence:** Always use "Code Impact". Never write "Code Impact Academy".
3. **Maintain Verification Standards:** After making any code changes, always verify:
   - `npm test` (all 51+ tests must pass).
   - `npm run typecheck` (`tsc --noEmit` must report 0 errors).
   - `npm run build` (`next build` must succeed across all 15 routes).
4. **Follow Phased Roadmap:** Proceed directly to **Priority 4 (Analytics & Advanced Assessment)** or **Priority 5 (Supabase Persistence)**. Do not rewrite existing evaluation, taking, or PDF rendering logic without reviewing `docs/project/EXAMINATION-BLUEPRINT.md` and `docs/project/DECISIONS.md`.
5. **Dynamic Section Rule:** Never hardcode section letters or titles into components or schemas. Always consume `exam.sections`.
