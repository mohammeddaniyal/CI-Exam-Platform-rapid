# Code Impact Exam — Examination Architecture Redesign
**Impact Analysis, Extensible Domain Design, and Migration Specification**

---

## 1. Architecture Impact Summary

This architectural specification details the system design for transitioning the **Code Impact Exam** platform from a flat-list question structure to an extensible, **section-based examination architecture**, incorporating an 8th interactive question type (`'ordering'`).

### 1.1 Core Architectural Principles
1. **Dynamic Section Model:** Sections are first-class, dynamic entities managed within an examination (`ExamSection[]`). The system must **never hardcode "Section A", "Section B", or "Section C"** into components, database schemas, or API routes.
2. **Subject-Agnostic Extensibility:** While currently configured for HTML and CSS, the architecture supports future subjects (such as C, C++, Java, and Python) through an extensible domain registry (`QuestionDomain`), without rewriting examination player components, timers, autosave mechanisms, or PDF reporting engines.
3. **Preservation of Existing Workflow:** All 7 existing question types, deterministic scoring rules, autosave mechanisms, instructor grading workflows, and PDF generators remain intact and backward-compatible.
4. **No Supabase During Redesign:** In-memory repository persistence (`ExamRepository`) is preserved throughout this redesign phase. Supabase database migrations are explicitly deferred.
5. **Brand Integrity:** The brand is strictly **Code Impact**. The phrase "Code Impact Academy" is permanently barred.

---

## 2. Source Path Discrepancy Resolution & Verification

### 2.1 Verified Evidence
- The workspace filesystem contains `/Users/aitsmac/exam-application/notes` (a directory containing all 18 teaching files, timestamped `Nov 21 19:03:23 2026`).
- The directory `notes copy/` does **not exist** anywhere in the workspace.
- The reference to `notes copy/` in `src/lib/curriculum/curriculum-validator.ts` line 13 previously caused 7 test failures in `tests/question-engine.test.ts`.
- **Completed Action:** `src/lib/curriculum/curriculum-validator.ts` line 13 has been updated from `'notes copy'` to `'notes'`.
- **Test Suite Results:**
  - `npm test`: **All 39 tests passed (0 failures)**.
  - `tsc --noEmit`: **0 errors**.

---

## 3. Data Model Refactoring

### 3.1 New `ExamSection` Model (`src/types/exam.ts`)
```typescript
/**
 * Represents a dynamically configured section within an examination.
 * Sections are dynamic entities, not hardcoded into UI or scoring logic.
 */
export interface ExamSection {
  /** Unique section identifier, e.g., "sec-html-basics" */
  id: string;

  /** Display title, e.g., "Section 1: HTML Fundamentals" */
  title: string;

  /** Optional pedagogical scope description */
  description?: string;

  /** Optional section-specific instructions displayed to students */
  instructions?: string;

  /** Ordered array of question IDs assigned to this section */
  questionIds: string[];

  /** Display sequence order (1-based index) */
  order: number;
}
```

### 3.2 Updated `Exam` Model (`src/types/exam.ts`)
```typescript
export interface Exam {
  id: string;
  title: string;
  description: string;
  instructions: string;
  durationMinutes: number; // 110 minutes
  passingPercentage?: number;
  allowPartialCredit?: boolean;
  status: ExamStatus;
  
  /** Dynamic list of sections belonging to this examination */
  sections: ExamSection[];
  
  totalMarks: number; // 100 marks
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  closedAt?: string;
}

/**
 * Backward compatibility helper: extracts flattened question IDs across all sections.
 */
export function getAllQuestionIds(exam: Exam): string[] {
  if (!exam.sections || !Array.isArray(exam.sections)) {
    return (exam as any).questionIds || [];
  }
  return exam.sections.flatMap(s => s.questionIds);
}
```

### 3.3 Extensible `QuestionDomain` (`src/types/question.ts`)
To ensure future compatibility with other programming subjects without requiring a separate examination application:
```typescript
export type QuestionDomain = 
  | 'html' 
  | 'css' 
  | 'c' 
  | 'cpp' 
  | 'java' 
  | 'python';
```

### 3.4 New `ordering` Question Schema (`src/types/question.ts`)
```typescript
export type QuestionType =
  | 'single-choice'
  | 'multi-select'
  | 'predict-output'
  | 'find-error'
  | 'code-completion'
  | 'matching'
  | 'practical'
  | 'ordering'; // New approved type

export interface OrderingItem {
  id: string;   // e.g., "item-1"
  text: string; // Markdown / code label, e.g., "1. <!DOCTYPE html>"
}

export interface Question {
  // ... existing fields
  orderingItems?: OrderingItem[]; // Displayed to candidates in randomized order
  
  // For 'ordering', correctAnswer is string[] (canonical item ID sequence)
  correctAnswer: string | string[] | Record<string, string>;
}
```

### 3.5 Updated Sanitized Session Payload (`src/types/exam.ts`)
```typescript
export interface SanitizedQuestion {
  id: string;
  domain: QuestionDomain;
  topic: string;
  concept: string;
  type: QuestionType;
  difficulty: 'easy' | 'medium' | 'hard';
  marks: number;
  statement: string;
  codeSnippet?: string;
  codeLanguage?: 'html' | 'css' | 'html-css';
  options?: Array<{ id: string; text: string }>;
  matchingPairs?: Array<{ id: string; left: string; right: string }>;
  orderingItems?: Array<{ id: string; text: string }>; // Scrambled order
  starterCode?: string;
  practicalCriteria?: Array<{ id: string; description: string; marks: number }>;
}

export interface StudentExamSession {
  examId: string;
  title: string;
  description: string;
  instructions: string;
  durationMinutes: number; // 110 minutes
  totalMarks: number;      // 100 marks
  sections: Array<{
    id: string;
    title: string;
    description?: string;
    instructions?: string;
    questionIds: string[];
  }>;
  questions: SanitizedQuestion[]; // Universal flat array indexed by questionId
}
```

---

## 4. Ordering Question Type Specification

### 4.1 Pedagogical Role
The `ordering` question format tests candidate mastery of strict procedural sequences, concentric hierarchies, and algorithmic browser resolution rules:
1. **Cascade Specificity Hierarchy:** Sorting selectors from lowest to highest specificity (`element < class < ID < inline`).
2. **HTML Parse Order:** Arranging document skeleton tags (`DOCTYPE` → `html` → `head` → `title` → `body`).
3. **CSS Box Model Layers:** Arranging concentric box layers from innermost to outermost (`Content` → `Padding` → `Border` → `Margin`).

### 4.2 Data & Answer Schema
- **Input Items:** `orderingItems: [{ id: "c1", text: "Padding" }, { id: "c2", text: "Content" }, ...]`
- **Candidate Submission:** `StudentAnswer.value = ["c2", "c1", ...]` (array of IDs in candidate's sequence)
- **Evaluation Rule:** Exact sequence match (all-or-nothing). Award `marksAvailable` if every element matches canonical position; otherwise `0`.

### 4.3 Accessible Candidate Interaction
- The student interface provides drag-and-drop rearrangement.
- **Accessibility Fallback:** For mobile and keyboard-only users, each item includes accessible **Move Up (▲)** and **Move Down (▼)** buttons, ensuring full WCAG compliance.

---

## 5. Visual Assessment Stimuli Architecture

To clarify visual assessment capabilities without introducing redundant data schemas:
1. **Diagrams as Stimulus:** Visual diagrams (such as Box Model illustrations and Flexbox axis wireframes) are embedded directly within questions using vector SVG, formatted markdown, or code blocks.
2. **Drag-and-Drop Matching:** Matching questions evaluate key-value pairs (`Record<string, string>`). Drag-and-drop is handled entirely at the UI component level (`src/components/exam/matching-question.tsx`) without altering the data schema.

---

## 6. End-to-End Component Impact Analysis

| System Component | File Path | Scope of Redesign | Compatibility & Fallback Strategy |
|---|---|---|---|
| **Type Definitions** | `src/types/exam.ts`, `src/types/question.ts` | Add `ExamSection`, `'ordering'` type, `orderingItems`, update `Exam.sections`. | Helper `getAllQuestionIds()` allows existing consumers to treat exam as linear list. |
| **Evaluator Engine** | `src/lib/evaluation/evaluator.ts` | Add `case 'ordering'` deterministic handler (exact array match). | All 7 existing evaluator branches remain completely untouched. |
| **Exam Repository** | `src/lib/data/exam-repository.ts` | Update `createExam`, `getExamById`, and `publishExam` to support sections. | Legacy exams without sections are automatically wrapped in a single `"General Section"` on read. |
| **Instructor Builder** | `src/app/instructor/exams/new/page.tsx` | UI to add/reorder dynamic sections, assign questions per section, and view section marks. | Instructors can still create single-section or multi-section exams freely. |
| **Student Player** | `src/app/exam/[id]/take/page.tsx` | Render section tabs/headers in question palette; free navigation; render `ordering` component. | Global question numbering (Q1–Q54) preserved to avoid candidate confusion. |
| **Instructor Grading** | `src/app/instructor/submissions/[id]/page.tsx` | Group questions by section in rubric review; display `ordering` candidate vs expected order. | Rubric criteria scoring and feedback persistence remain identical. |
| **PDF Report Generator** | `src/lib/pdf/report-generator.ts` | Add section banner headers in question review tables; section score breakdown table. | Existing topic-wise analysis and recommendation engine preserved. |
| **Curriculum Validator** | `src/lib/curriculum/curriculum-validator.ts` | Updated `CURRICULUM_DIR` to `'notes'`. Verified with test suite. | Verified: 39/39 tests passing. |

---

## 7. Future Subject Extensibility (C, C++, Java, Python)

The architecture is explicitly decoupled from web-specific assumptions:
1. **Extensible Domain:** `QuestionDomain` supports `'c' | 'cpp' | 'java' | 'python'`.
2. **Section Independence:** An exam for C programming can define sections such as "Pointers & Memory", "Control Flow", and "Data Structures".
3. **Practical Evaluation Boundary:** Practical questions in other languages will use standard criteria rubrics marked by instructors, without assuming an in-browser compilation sandbox exists for native languages.
