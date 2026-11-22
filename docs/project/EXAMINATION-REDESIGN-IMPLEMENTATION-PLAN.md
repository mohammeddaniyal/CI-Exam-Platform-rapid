# Code Impact Exam — Redesign Implementation Plan
**Phased Implementation Roadmap, Risk Mitigation & Quality Assurance Gates**

---

## 1. Executive Summary & Verification Rules

This implementation plan details the engineering sequence for executing the **Code Impact Exam** architecture redesign upon receiving final architectural approval.

### 1.1 Strict Governance Rules
1. **Preserve Existing Workflow:** The existing 7 question types, deterministic evaluation engine, autosave, server timer, instructor grading suite, and PDF generation must remain functional at every milestone.
2. **Continuous Verification:** Every milestone must pass three verification gates before proceeding:
   - TypeScript compilation: `tsc --noEmit` (0 errors).
   - Automated test suite: `npm test` (all tests passing, 0 regressions).
   - Production build: `next build` (clean compilation across all routes).
3. **No Supabase During Redesign:** All data persistence remains in-memory via `ExamRepository`.
4. **Verified Curriculum Path:** The curriculum directory has been verified at `notes/` with all 18 teaching files intact, `CURRICULUM_DIR` updated, and all 39 tests passing.

---

## 2. Phased Milestone Roadmap

```
┌─────────────────────────────────────────────────────────────┐
│                    ARCHITECTURAL APPROVAL                   │
│                     (Gate to Start Coding)                  │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                Milestone R1: Type System & Evaluator        │
│   • Add 'ordering' QuestionType & OrderingItem schema       │
│   • Add ExamSection & update Exam.sections model            │
│   • Implement deterministic ordering evaluation logic       │
│   • Pass all 39+ automated tests                            │
└──────────────┬──────────────────────────────┬───────────────┘
               │                              │
               ▼                              ▼
┌───────────────────────────────┐ ┌───────────────────────────┐
│  Milestone R2: Data Layer     │ │ Milestone R6: Question    │
│  • ExamRepository sections    │ │ Bank Expansion            │
│  • Backward compat adapter    │ │ • 54 Validated Questions  │
│  • Session payload sanitize   │ │ • 100% Curriculum Coverage│
└──────────────┬────────────────┘ └───────────────────────────┘
               │
        ┌──────┴──────┐
        │             │
        ▼             ▼
┌───────────────┐ ┌───────────────┐
│ Milestone R3: │ │ Milestone R4: │
│ Instructor UI │ │ Student UI    │
│ • Exam Builder│ │ • Section Nav │
│   with dynamic│ │ • Accessible  │
│   sections    │ │   ordering UI │
└───────┬───────┘ └───────┬───────┘
        │                 │
        └──────┬──────────┘
               │
               ▼
┌───────────────────────────────┐
│ Milestone R5: Evaluation &    │
│ Reports                       │
│ • Section scores in results   │
│ • Section banners in PDFs     │
└───────────────────────────────┘
```

---

## 3. Milestone Specifications

### Milestone R1: Type System & Evaluator Engine
- **Prerequisite Verified:** `src/lib/curriculum/curriculum-validator.ts` line 13 points to `notes/` and all 39 tests pass.
- **Tasks:**
  1. Add `'ordering'` to `QuestionType` union in `src/types/question.ts`.
  2. Add `orderingItems?: Array<{ id: string; text: string }>` to `Question` and `SanitizedQuestion`.
  3. Define `ExamSection` interface and update `Exam.sections: ExamSection[]` in `src/types/exam.ts`.
  4. Add `getAllQuestionIds(exam: Exam): string[]` helper for backward compatibility.
  5. Add deterministic `ordering` evaluation in `src/lib/evaluation/evaluator.ts` (exact sequence match, all-or-nothing).
  6. Update `tests/question-engine.test.ts` to include unit tests for `ordering` scoring and verify all tests pass.
- **Verification Gate:** `tsc --noEmit` (0 errors), `npm test` (all tests pass).

---

### Milestone R2: Data Layer & Repository Section Support
- **Tasks:**
  1. Update `ExamRepository.createExam()` to validate and accept dynamic sections.
  2. Implement backward compatibility adapter in `ExamRepository.getExamById()`: legacy exams with flat `questionIds` are automatically wrapped in a single dynamic section (`"General Section"`).
  3. Update `ExamRepository.publishExam()` to ensure every section has $\ge 1$ approved question.
  4. Update `ExamRepository.getStudentExamPayload()` to return sections metadata alongside sanitized questions.
  5. Update `tests/exam-workflow.test.ts` with section-based exam creation and submission test coverage.
- **Verification Gate:** `tsc --noEmit` (0 errors), `npm test` passes.

---

### Milestone R3: Instructor Exam Builder Redesign
- **Tasks:**
  1. Refactor `/instructor/exams/new`:
     - Dynamic section manager: Add Section, Remove Section, Edit Section Title/Instructions, Reorder Sections.
     - Section question picker: filter approved questions by topic/domain and assign to specific sections.
     - Question reordering within sections.
     - Real-time section marks summary and cumulative exam marks counter (validating clean 100-mark target).
  2. Update exam preview component to show grouped section structure.
  3. Preserve one-click shareable link generation and status workflow.
- **Verification Gate:** Manual smoke test of exam creation and publishing; `next build` compiles successfully.

---

### Milestone R4: Student Examination Player & Ordering Component
- **Tasks:**
  1. Refactor `/exam/[id]/take`:
     - Navigation palette renders section headers, section progress indicators ("4 of 8 answered"), and jump navigation.
     - Candidate maintains free navigation across all questions and sections.
     - Global question numbering (Q1 to Q54) preserved to prevent candidate disorientation.
     - Section-specific instructions banner displayed when viewing questions in that section.
  2. Build accessible `OrderingQuestion` component (`src/components/exam/ordering-question.tsx`):
     - Interactive drag-and-drop reordering.
     - Keyboard and mobile accessible **Move Up (▲)** and **Move Down (▼)** controls for every item.
     - Autosave integration capturing ordered array of item IDs (`string[]`).
- **Verification Gate:** Test ordering interaction, verify autosave persistence on refresh, confirm submission modal counts.

---

### Milestone R5: Evaluation, Results & Section-Aware PDF Reports
- **Tasks:**
  1. Student Result Screen (`/exam/[id]/result/[submissionId]`):
     - Display section-wise score breakdown table alongside overall marks and percentage.
     - Group question-by-question review sheet by section.
     - Display `ordering` questions showing candidate's sequence versus expected sequence.
  2. Instructor Submissions & Grading (`/instructor/submissions/[id]`):
     - Section-grouped review of candidate answers.
     - Rubric criteria scoring for the 3 practical challenges preserved with live iframe preview.
  3. Server-Side PDF Generator (`src/lib/pdf/report-generator.ts`):
     - **Student Report:** Add section performance summary table and section banner headers in question sheets.
     - **Instructor Report:** Include section structure and full audit of ordering questions.
- **Verification Gate:** Generate both student and instructor PDFs via API; verify visual layout, page breaks, and text formatting.

---

### Milestone R6: Comprehensive Question Bank Authoring
- **Tasks:**
  1. Author the 34 planned questions specified in `CURRICULUM-COVERAGE-MATRIX.md` to expand the question bank to **54 verified questions**.
  2. Ensure all questions are strictly traced to `notes/` and approved.
  3. Verify clean 100-mark total across all 54 questions.
  4. Seed the expanded bank into `src/data/sample-questions.ts`.
- **Verification Gate:** `loadCurriculum()` validates all 54 questions against `notes/` with zero validation errors.

---

## 4. Risk Assessment & Mitigation Strategy

| Risk Factor | Severity | Probability | Mitigation Strategy |
|---|---|---|---|
| **Breaking Legacy Exams in Storage** | High | Low | `ExamRepository` adapter automatically maps legacy flat `questionIds` into a single section on read. |
| **Ordering Component Accessibility Failure** | Medium | Medium | Provide explicit Move Up / Move Down buttons alongside drag-and-drop, allowing full keyboard/screen-reader operation. |
| **Student Time Pressure on Practical Challenges** | High | Low | Workload audit validates that 51 objective questions take ~60 min and 3 practical challenges take ~25 min, leaving a 24-minute buffer in a 110-minute exam. |
| **Disjointed PDF Formatting on Large Papers** | Medium | Medium | `report-generator.ts` uses programmatic page break checks (`yPos > 260`) before printing section headers and table rows. |
| **Test Regressions During Redesign** | High | Low | Automated test suite is executed after every single file modification; zero broken tests tolerated. |
