# Code Impact Exam — Question Engine

---

## 1. Supported Question Types

| # | Type | Code | Description | Auto-gradable |
|---|---|---|---|---|
| 1 | Single-choice MCQ | `single-choice` | One correct answer from options | ✅ Yes |
| 2 | Multiple-select MCQ | `multi-select` | One or more correct answers; student selects all that apply | ✅ Yes |
| 3 | Predict the output | `predict-output` | Given HTML/CSS code, predict what renders or what value applies | ✅ Yes |
| 4 | Find the error | `find-error` | Identify the mistake in given code | ✅ Yes (if answer is from options) |
| 5 | Code completion | `code-completion` | Fill in missing code to achieve a described result | ⚠️ Partial (exact-match for simple; manual for complex) |
| 6 | Match the following | `matching` | Match items from two columns | ✅ Yes |
| 7 | Practical coding | `practical` | Write HTML/CSS to achieve a visual or structural result | ❌ Manual / criteria-based |

### Type-to-concept suitability

| Concept area | Best question types |
|---|---|
| HTML structure / semantics | single-choice, predict-output, find-error, code-completion |
| CSS selectors / specificity | single-choice, predict-output, multi-select |
| CSS Box Model | predict-output, find-error, single-choice |
| Flexbox / Grid layout | predict-output, practical, matching |
| CSS positioning | predict-output, single-choice |
| Pseudo-classes | predict-output, multi-select |
| Transitions / transforms | matching, predict-output |
| CSS variables | code-completion, predict-output |
| Forms | code-completion, find-error, practical |

---

## 2. Question Data Structure

```typescript
interface Question {
  // Identity
  id: string;                    // Unique ID, e.g. "HTML-D01-S08-001"
  version: number;               // Version for edits
  
  // Source traceability
  sourceFile: string;            // e.g. "day-01.md"
  sourceSection: string;         // e.g. "8. Headings"
  additionalSources?: string[];  // If question spans multiple sections
  
  // Classification
  domain: "html" | "css";
  topic: string;                 // e.g. "HTML Basics"
  concept: string;               // e.g. "Headings h1-h6"
  learningObjective: string;     // e.g. "Understand heading levels represent content hierarchy, not visual size"
  
  // Question content
  type: QuestionType;
  difficulty: "easy" | "medium" | "hard";
  marks: number;
  timeEstimateSeconds: number;   // Suggested time
  
  statement: string;             // The question text (supports markdown)
  codeSnippet?: string;          // Code block shown with the question
  codeLanguage?: "html" | "css" | "html-css";
  
  // Answer configuration (varies by type)
  options?: Option[];            // For MCQ types
  matchingPairs?: MatchPair[];   // For matching type
  correctAnswer: string | string[];  // Expected answer(s)
  starterCode?: string;         // For code-completion and practical
  evaluationCriteria?: string[]; // For practical questions
  
  // Educational content
  explanation: string;           // Shown after submission
  
  // Workflow
  status: "draft" | "approved" | "rejected" | "archived";
  createdBy: "ai" | "manual";
  createdAt: string;
  approvedAt?: string;
  rejectionReason?: string;
}

interface Option {
  id: string;        // e.g. "A", "B", "C", "D"
  text: string;      // Option text (supports markdown/code)
  isCorrect: boolean;
}

interface MatchPair {
  left: string;
  right: string;
}

type QuestionType = 
  | "single-choice" 
  | "multi-select" 
  | "predict-output" 
  | "find-error" 
  | "code-completion" 
  | "matching" 
  | "practical";
```

---

## 3. Question ID Convention

Format: `{DOMAIN}-D{DAY}-S{SECTION}-{SEQUENCE}`

Examples:
- `HTML-D01-S08-001` → HTML, Day 01, Section 8 (Headings), question #1
- `CSS-D09-S05-003` → CSS, Day 09, Section 5 (justify-content), question #3

For cross-section questions: use the primary section and list additional sources in `additionalSources`.

---

## 4. Evaluation Rules

### Auto-graded types

| Type | Evaluation method |
|---|---|
| `single-choice` | Exact match of selected option ID (case-insensitive) |
| `multi-select` | **All-or-nothing scoring** (MVP default): Full marks awarded only if the student selects exactly all correct options and no incorrect options. Any omission or incorrect selection scores 0 marks. |
| `predict-output` | Exact match of selected option ID or normalized code string comparison |
| `find-error` | Exact match of identified error option or token |
| `matching` | Proportional scoring: each correct pair scores `(correctPairs / totalPairs) * marks` |
| `code-completion` | Whitespace-collapsed, symbol-standardized, quote-standardized comparison against accepted answers |

### Manual/criteria-based types

| Type | Evaluation method |
|---|---|
| `practical` | Checklist of structural/visual criteria. Each criterion has assigned marks. Instructor reviews and marks. |

### Scoring rules

1. All marks are positive integers.
2. No negative marking for incorrect answers (initial version).
3. Unanswered questions receive 0 marks.
4. For multi-select: partial credit is optional and configurable per exam.
5. Total score = sum of marks awarded across all questions.
6. Percentage = (marks obtained / total marks) × 100, rounded to 1 decimal.

---

## 5. Difficulty Guidelines

| Level | Criteria | Example |
|---|---|---|
| Easy | Direct recall or identification of a single taught concept | "What does `<p>` represent?" |
| Medium | Application or combination of 2 concepts, or predicting behavior of given code | "What color will this text be?" (involving specificity) |
| Hard | Analyzing code with multiple interacting concepts, finding subtle errors, or practical application | "Given this Flexbox container with flex-direction: column, where will items be positioned with justify-content: center?" |

Difficulty is based on **concept complexity as taught**, not on introducing untaught material.

---

## 6. Question Generation & Approval Workflow

```
┌─────────────┐    ┌──────────────┐    ┌────────────┐    ┌──────────┐
│ Select       │───▶│ Generate     │───▶│ Review     │───▶│ Approve  │
│ Topics &     │    │ Questions    │    │ & Edit     │    │ or       │
│ Concepts     │    │ (AI/Manual)  │    │            │    │ Reject   │
└─────────────┘    └──────────────┘    └────────────┘    └──────────┘
                                                               │
                                              ┌────────────────┤
                                              ▼                ▼
                                       ┌──────────┐    ┌──────────────┐
                                       │ Question │    │ Rejected     │
                                       │ Bank     │    │ (with reason)│
                                       └──────────┘    └──────────────┘
                                              │
                                              ▼
                                       ┌──────────────┐
                                       │ Select for   │
                                       │ Examination  │
                                       └──────────────┘
```

### Rules

1. **AI generation is optional.** If the external AI API is not configured, the instructor uses manual question creation or JSON import.
2. **AI-generated questions start in `draft` status.** They are never auto-published.
3. **Manual approval is mandatory.** The instructor reviews each question, can edit it, then approves or rejects with a reason.
4. **Only `approved` questions can be assigned to an examination.**
5. **Questions can be archived** (soft-deleted) but not permanently destroyed, to maintain traceability.

### AI generation guardrails

When AI is used:
- Provide the specific note section content as context.
- Instruct the AI to only use concepts from the provided material.
- Validate that generated questions reference valid source files and sections.
- Flag any question that references concepts not found in the notes.

---

## 7. Source Traceability Requirements

Every question displayed to the instructor must show:
- Source file name
- Source section heading
- Domain (HTML/CSS)
- Topic and concept
- Learning objective

The instructor must be able to filter questions by:
- Domain
- Topic
- Day/source file
- Difficulty
- Status (draft/approved/rejected)
- Question type
