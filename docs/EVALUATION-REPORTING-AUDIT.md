# Code Impact Exam — Comprehensive Evaluation, Reporting, Branding & UI/UX Audit

**Authoritative System Audit & Remediation Blueprint**  
**Audit Date:** November 25, 2026  
**Repository Branch:** `main`  
**Standard Brand Name:** **Code Impact** (Strictly enforced; never "Code Impact Academy")

---

## 1. Executive Summary & Audit Overview

This audit establishes the definitive baseline of defects, architectural inconsistencies, and visual design deficiencies across the **Code Impact Exam** platform. It traces the end-to-end evaluation pipeline from student answer submission to final published PDF generation, diagnoses the root causes of the section-wise counting and code-readability bugs, analyzes the official brand identity from `logo.png`, and defines the phased implementation roadmap.

---

## 2. Evaluation Pipeline Traceability Audit

### 2.1 The Marks Lifecycle
1. **Answer Capture (`/exam/[id]/take`):** Student interacts with question widgets. Answers are captured in memory and debounced-synced to `POST /api/submissions/[id]` storing `StudentAnswer` records (`value: string | string[] | Record<string, string> | { html: string; css: string }`).
2. **Submission Finalization (`ExamRepository.finalizeSubmission`):**
   - Server validates submission against `deadlineAt`.
   - Objective questions (single-choice, multi-select, predict-output, find-error, code-completion, matching, ordering) are scored deterministically by `evaluateSubmission()`.
   - Practical questions (3 coding challenges in Section 7) are assigned 0 automatic marks, setting `isPendingReview: true` and `evaluationStatus: 'needs_manual_review'`.
   - In-page confirmation displays `CI-YYYY-XXXXX` Reference Number without leaking provisional scores.
3. **Instructor Practical Grading (`/instructor/submissions/[id]`):**
   - Instructor reviews student HTML/CSS code, tests it in live sandboxed `<iframe>`, and enters criterion marks against predefined rubrics.
   - Grades are saved via `POST /api/submissions/[id]/grade` with `practicalGrades[questionId] = { criteriaMarks, marksAwarded, maxMarks, feedback }`.
   - Instructor finalizes evaluation: all practical challenges must have rubric marks before transitioning to `ready_to_publish`.
4. **Publication Gate (`ExamRepository.publishResult`):**
   - Transitions submission to `published`, sets `publishedAt`, and stamps `resultVersion = 1`.
   - Results become accessible to students on `/check-result` and downloadable via `/api/reports/[submissionId]`.

### 2.2 Question Taxonomy & Scoring Rules Verification

| # | Type | Answer Schema | Correctness Rule | Scoring Logic | Partial Credit | Unanswered / Incorrect |
|---|---|---|---|---|---|---|
| 1 | `single-choice` | `string` (e.g. `"B"`) | Exact match (case-insensitive) | Full marks or 0 | None (Binary) | 0 marks, `isCorrect: false` |
| 2 | `multi-select` | `string[]` (e.g. `["A", "C"]`) | Exact set match | Full marks or 0 (All-or-nothing) | None (Decision 012) | 0 marks, `isCorrect: false` |
| 3 | `predict-output` | `string` | Exact normalized string | Full marks or 0 | None (Binary) | 0 marks, `isCorrect: false` |
| 4 | `find-error` | `string` | Option ID match | Full marks or 0 | None (Binary) | 0 marks, `isCorrect: false` |
| 5 | `code-completion`| `string` | Normalized code string | Full marks or 0 | None (Binary) | 0 marks, `isCorrect: false` |
| 6 | `matching` | `Record<string, string>` | Pairwise match | Proportional: `(correct / total) * marks` | **Yes (Proportional)**| Proportional marks, `isPartiallyCorrect: true` |
| 7 | `ordering` | `string[]` | Strict sequence match | Full marks or 0 (All-or-nothing) | None (Sequence strict) | 0 marks, `isCorrect: false` |
| 8 | `practical` | `{ html: string; css: string }`| Rubric criteria | Manual criteria sum bounded by question marks | **Yes (Rubric-based)** | 0 marks if pending or unfulfilled |

---

## 3. Confirmed Bugs & Root Cause Analyses

### 3.1 Bug 1: The Section-Wise Counting & Objective Metrics Defect
- **Problem Statement:** Objective sections in student reports and evaluation views fail to display the total questions, attempted questions, correct, incorrect, and performance breakdown, whereas practical sections display marks.
- **Severity / Priority:** **P0 — Critical Evaluation & Reporting Defect**
- **Root Cause Analysis:**
  1. **Sparse Section Model in Evaluator (`src/lib/evaluation/evaluator.ts`):** `evaluateSubmission()` lines 530–560 only aggregates `questionsCount`, `marksAvailable`, `marksObtained`, and `percentage`. It completely omits `attemptedCount`, `unansweredCount`, `correctCount`, `incorrectCount`, `partiallyCorrectCount`, and `pendingCount`.
  2. **Data Structure Mismatch in Results Verification Route (`src/app/api/results/verify/route.ts`):** Line 108 maps `sectionSummaries: report?.sectionSummaries || []`. However, `SubmissionEvaluationReport` defines `sectionBreakdown?: Record<string, SectionBreakdown>` (an Object, not an Array, and named `sectionBreakdown`). Because `report.sectionSummaries` is `undefined`, it falls back to `[]`. Consequently, `check-result/page.tsx` receives an empty list and skips rendering the section performance table entirely.
  3. **Missing Section Performance in Instructor View (`src/app/instructor/submissions/[id]/page.tsx`):** The instructor grading page does not render `sectionBreakdown` at all. Objective questions are dumped into a flat collapsible list rather than grouped by dynamic section with section-level performance metrics.
  4. **PDF Table Incompleteness (`src/lib/pdf/report-generator.ts`):** The student PDF report only prints a 4-column summary (`Section`, `Questions`, `Score`, `Percentage`) with no separation between objective and practical sections and no attempted/correct/incorrect breakdown.
- **Affected Files:**
  - `src/types/question.ts`
  - `src/lib/evaluation/evaluator.ts`
  - `src/app/api/results/verify/route.ts`
  - `src/app/check-result/page.tsx`
  - `src/app/instructor/submissions/[id]/page.tsx`
  - `src/app/exam/[id]/result/[submissionId]/page.tsx`
  - `src/lib/pdf/report-generator.ts`
- **Remediation Plan:**
  - Expand `SectionBreakdown` in `src/types/question.ts` to include: `totalQuestions`, `attemptedCount`, `unansweredCount`, `correctCount`, `incorrectCount`, `partiallyCorrectCount`, `pendingCount`, `marksAvailable`, `marksAwarded`, `percentage`, and `isPractical`.
  - Calculate all metrics accurately per section in `src/lib/evaluation/evaluator.ts`.
  - Standardize API response in `/api/results/verify` to return `sectionBreakdown: Object.values(report.sectionBreakdown)`.
  - Group objective questions by section in the instructor grading view.
  - Update student web results and PDF tables to display complete section statistics.

---

### 3.2 Bug 2: Instructor Code Review Readability Defect (Single-Line Compression)
- **Problem Statement:** In the instructor practical grading interface (`/instructor/submissions/[id]`), student submitted HTML/CSS code appears compressed into a single unreadable horizontal line.
- **Severity / Priority:** **P0 — Critical Instructor Usability Defect**
- **Root Cause Analysis:**
  1. **Missing Preflight Wrapping (`src/app/instructor/submissions/[id]/page.tsx` line 512):** Code is rendered inside `<pre className="p-3 bg-gray-900 text-gray-100 rounded-lg text-xs font-mono overflow-x-auto max-h-48 border border-gray-800"><code>{studentCode.html}</code></pre>`. The container lacks `whitespace-pre-wrap` or explicit line formatting, and is constrained to an arbitrary `max-h-48` (192px).
  2. **Unformatted / Minified Student Submissions:** Several test submissions and real student inputs lack formatted indentations or contain long single-line tags. Without line numbers, syntax highlighting, or a beautifier/formatter option, the code stretches endlessly off-screen horizontally.
  3. **Underutilization of Existing `CodeBlock` Component:** The project already contains a custom, safe syntax highlighter (`src/components/content/code-block.tsx`), but the instructor submission page was using raw unformatted `<pre><code>`.
- **Affected Files:**
  - `src/app/instructor/submissions/[id]/page.tsx`
  - `src/components/content/code-block.tsx`
- **Remediation Plan:**
  - Implement a dedicated `CodeReviewViewer` component supporting:
    - Line numbers and syntax token highlighting for HTML and CSS.
    - Preserved whitespace and linebreaks (`whitespace-pre-wrap`).
    - An optional non-destructive "Format / Beautify" view toggle for minified submissions.
    - Full-height or comfortably expandable viewport (minimum 320px with smooth scroll).
    - Side-by-side or tabbed view for HTML and CSS with copy buttons and character/line counts.

---

### 3.3 Bug 3: Brand Asset Disconnect & Visual Inconsistency
- **Problem Statement:** The application uses a generic blue palette (`#2563EB`) and placeholder `< / >` vector code icon instead of the authentic Code Impact logo (`logo.png`).
- **Severity / Priority:** **P1 — High Brand Identity Inconsistency**
- **Root Cause Analysis:**
  - `src/components/brand/logo.tsx` and `public/brand/logo.svg` render a generic blue rounded square with `< / >` brackets.
  - `tailwind.config.ts` and `src/styles/globals.css` default to generic Tailwind blue (`#2563EB`), completely ignoring the official color palette from the actual logo.
  - PDF reports render a drawn blue rectangle rather than embedding the authentic logo image.
- **Affected Files:**
  - `logo.png` (root asset)
  - `public/brand/`
  - `src/components/brand/logo.tsx`
  - `src/styles/globals.css`
  - `tailwind.config.ts`
  - `src/lib/pdf/report-generator.ts`

---

## 4. Official Code Impact Brand Identity Analysis

Analysis of the official logo asset (`logo.png` - 479 × 478 RGBA PNG):

```
┌───────────────────────────────────────────────────────────────┐
│                                                               │
│       ██████╗  ██╗                                            │
│      ██╔════╝  ██║                                            │
│      ██║       ██║     "CI" Monogram Emblem                   │
│      ██║       ██║     Dominant Rounded Letterforms           │
│      ╚██████╗  ██║                                            │
│       ╚═════╝  ╚═╝                                            │
│                                                               │
│   Background:  #05192F (Midnight Prussian Navy, 160,951 px)   │
│   Primary "C": #FF5800 (Electric Impact Orange, 34,778 px)    │
│   "i" Stem:    #005075 (Deep Oceanic Steel Blue, 10,136 px)   │
│   "i" Dot:     #FF5800 (Matches Orange "C")                   │
└───────────────────────────────────────────────────────────────┘
```

### 4.1 Visual Character & Geometric Attributes
- **Proportions:** Square 1:1 aspect ratio with balanced weight distribution.
- **Icon Geometry:** Smooth, continuous rounded curves on letterform "C" paired with clean rounded rectangular dot and stem on "i".
- **Visual Personality:** Professional, authoritative, modern engineering assessment platform. Confident contrast between electric warm orange and deep oceanic navy.

### 4.2 Definitive Brand Palette (HEX Values)

| Role | Color Name | HEX Code | RGB | Usage |
|---|---|---|---|---|
| **Foundation Dark** | Midnight Navy | `#05192F` | `rgb(5, 25, 47)` | Dark headers, hero sections, primary cards, code editors |
| **Primary Accent** | Impact Orange | `#FF5800` | `rgb(255, 88, 0)` | Primary buttons, active tabs, progress bars, brand marks |
| **Secondary Accent**| Oceanic Steel | `#005075` | `rgb(0, 80, 117)` | Secondary badges, borders, focused states, subtle badges |
| **Light Background**| Off-White Canvas | `#F8FAFC` | `rgb(248, 250, 252)`| Clean application background |
| **Card Surface** | Pure Surface | `#FFFFFF` | `rgb(255, 255, 255)`| Cards, modals, tables, input fields |
| **Primary Text** | Slate Dark | `#0F172A` | `rgb(15, 23, 42)` | Main headings, score titles, table headers |
| **Secondary Text** | Slate Body | `#334155` | `rgb(51, 65, 85)` | Body text, labels, rubric descriptions |
| **Muted Text** | Slate Muted | `#64748B` | `rgb(100, 116, 139)`| Metadata, timestamps, placeholders |
| **Borders** | Slate Border | `#E2E8F0` | `rgb(226, 232, 240)`| Card borders, dividers, table gridlines |
| **Success** | Emerald | `#10B981` | `rgb(16, 185, 129)`| Passed badges, correct answers, published status |
| **Warning** | Amber | `#F59E0B` | `rgb(245, 158, 11)`| Needs review, pending practicals, provisional notices |
| **Error** | Crimson | `#EF4444` | `rgb(239, 68, 68)` | Needs revision, incorrect answers, validation errors |

---

## 5. Master PDF Report Design Specification

### 5.1 Architecture: Two Distinct Purpose-Built PDF Reports

```
┌───────────────────────────────────────┐   ┌───────────────────────────────────────┐
│         STUDENT REPORT PDF            │   │         INSTRUCTOR AUDIT PDF          │
├───────────────────────────────────────┤   ├───────────────────────────────────────┤
│ • Official Embedded Logo Image        │   │ • Official Embedded Logo Image        │
│ • Student Reference Number & Name     │   │ • Full Candidate Audit Metadata       │
│ • Score Cards (Marks, %, Status)      │   │ • Marks Breakdown (Auto vs Manual)    │
│ • 7-Section Performance Table         │   │ • Section-by-Section Statistics       │
│   (Objective & Practical separated)   │   │ • Practical Code Inspection           │
│ • Diagnostic Strengths & Weak Areas   │   │ • Predefined Rubric Breakdown per Q   │
│ • Curriculum Revision Recommendations │   │ • Complete Question & Answer Audit    │
│ • Focused Practical Challenges Review │   │   (Student Submitted vs Canonical)    │
│   (Rubric marks + Instructor feedback)│   │ • Full Internal Scoring Notes         │
│ • High-level Objective Summary        │   │                                       │
│   (Targeted 3-4 pages, zero bloat)    │   │ • Comprehensive Multi-Page Audit      │
└───────────────────────────────────────┘   └───────────────────────────────────────┘
```

### 5.2 Student Performance Report Structure (3–4 Pages Optimal)
- **Page 1: Header, Performance Summary & Section Breakdown**
  - Crisp official Code Impact logo embedded at top-left.
  - Document Title: "Student Performance Scorecard" with Student Reference Number.
  - Candidate details box (Name, Email, Student Ref, Exam Title, Total Marks, Pass Mark).
  - Score highlight cards (Marks Obtained, Percentage, Result Status).
  - **Dynamic 7-Section Performance Table:**
    - Objective Sections (Sec 1 to Sec 6): Name, Total Qs, Attempted, Correct, Incorrect, Marks Obtained, Section %.
    - Practical Section (Sec 7): Name, Total Challenges, Attempted, Pending/Graded, Marks Obtained, Section %.
- **Page 2: Diagnostic Insights & Curriculum Revision Plan**
  - Strengths ($\ge 80\%$) list.
  - Weak Areas ($< 50\%$) list.
  - Detailed Syllabus Revision Table mapping topics to source markdown lessons in `notes/` with actionable revision guidance.
- **Pages 3–4: Practical Coding Review & Instructor Feedback**
  - Practical Task details (Task statement, submitted code summary).
  - Criteria Rubric breakdown: Criterion description, Maximum marks, Marks awarded.
  - Personalized instructor qualitative feedback and recommendations for code structure.

---

## 6. Implementation Plan & Execution Order

1. **Step 1: Data Contracts & Evaluator Expansion**
   - Update `src/types/question.ts` with comprehensive `SectionBreakdown` fields.
   - Expand `evaluateSubmission()` in `src/lib/evaluation/evaluator.ts` to compute section attempted, unanswered, correct, incorrect, and partial counts.
2. **Step 2: Results Verification & API Alignment**
   - Align `/api/results/verify` and `ExamRepository.getEvaluationReport()` to return authoritative section breakdown.
3. **Step 3: Brand Asset Migration & Design System Tokens**
   - Copy `logo.png` to `public/brand/logo.png`.
   - Update `CodeImpactLogo` in `src/components/brand/logo.tsx`.
   - Update `tailwind.config.ts` and `src/styles/globals.css` with `#05192F` and `#FF5800`.
   - Refine UI component primitives (`Button`, `Card`, `Badge`, `Input`).
4. **Step 4: Instructor Code-Review Readability Upgrade**
   - Build a clean `CodeReviewViewer` component with syntax highlighting, line numbers, line-wrapping, and optional formatting.
   - Refactor practical code display in `/instructor/submissions/[id]/page.tsx`.
5. **Step 5: Master PDF Report Upgrade**
   - Embed official logo image in `src/lib/pdf/report-generator.ts`.
   - Implement the complete section performance table with objective and practical separation.
   - Refine Student Scorecard layout (concise, professional 3-4 pages) and Instructor Audit Record.
6. **Step 6: UI Redesign Across All Routes**
   - Refine Home (`/`), Instructor Portal (`/instructor/*`), Student Taking (`/exam/[id]/take`), and Result Verification (`/check-result`).
7. **Step 7: Verification & Testing**
   - Run Vitest suite (`npm test`), TypeScript check (`npm run typecheck`), and build (`npm run build`).
