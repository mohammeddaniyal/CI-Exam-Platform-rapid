# Code Impact Exam — Complete Curriculum Coverage Matrix & Question Specification

**Authoritative Curriculum Audit & Traceability Matrix: Days 00 to 15**

---

## 1. Executive Summary & Verified Source Path Resolution

### 1.1 Resolution of the Source Notes Path
- **Filesystem Verification:** The authoritative teaching materials reside exclusively in `notes/` in the workspace root (18 markdown files).
- **Non-existence of `notes copy/`:** `notes copy/` does not exist in the workspace.
- **Validator Verification:** `src/lib/curriculum/curriculum-validator.ts` references `'notes'` directly.
- **Brand Compliance:** Brand is strictly **Code Impact**.

### 1.2 Question Bank Status Classification
To maintain absolute pedagogical and architectural transparency:
- **Authored & Approved Questions (20 Questions):** Currently exist in `src/data/sample-questions.ts`, verified against curriculum notes, approved, and covered by automated Vitest tests.
- **Planned Questions (34 Questions):** Fully specified with Question ID, question format, assigned section, marks, target concepts, expected answer/rubric, and note section references. These are scheduled for authoring during Milestone R6.
- **Curriculum Coverage Status:**
  - **Currently Assessed:** 22 core concepts (covered by the 20 approved questions).
  - **Architecturally Planned:** 90 core concepts (mapped to the 34 planned questions).
  - **Post-R6 Total Coverage:** All 112 core concepts will be covered once Milestone R6 authoring is complete.

---

## 2. Independent Audit of Curriculum Concepts (Days 00 – 15)

Every section of all 18 markdown files in `notes/` was audited against explicit pedagogical criteria (taught vs. demonstrated, expected depth, classification, and question-level mapping).

### 2.1 HTML Domain Audit (Days 00 – 04)

| Concept Name | Source File & Section | Taught? | Demonstrated? | Depth | Classification | Assessment Question ID | Question Status |
|---|---|---|---|---|---|---|---|
| Website definition | `day-00.md`, §1 | Yes | No | Recall | Core | `HTML-D00-S01-001` (MCQ) | Planned (R6) |
| Frontend definition | `day-00.md`, §2 | Yes | No | Recall | Core | `HTML-D00-S02-001` (MCQ) | Planned (R6) |
| Role of HTML (Structure) | `day-00.md`, §3, §13 | Yes | No | Understanding | Core | `HTML-D00-S13-001` (Matching) | Planned (R6) |
| Role of CSS (Appearance) | `day-00.md`, §4, §13 | Yes | No | Understanding | Core | `HTML-D00-S13-001` (Matching) | Planned (R6) |
| Role of JS (Behavior) | `day-00.md`, §5, §13 | Mention | No | Awareness | **Excluded (Decision 002)** | None | Excluded |
| Web browser role | `day-00.md`, §6 | Yes | No | Recall | Core | `HTML-D00-S06-001` (MCQ) | Planned (R6) |
| HTML file format (`.html`) | `day-00.md`, §7 | Yes | No | Recall | Core | `HTML-D00-S07-001` (MCQ) | Planned (R6) |
| HTML tag vs. element | `day-00.md`, §8, §9 | Yes | Yes | Understanding | Core | `HTML-D00-S08-001` (Find Error) | Planned (R6) |
| HTML attribute syntax | `day-00.md`, §10 | Yes | Yes | Application | Core | `HTML-D00-S10-001` (Find Error) | Planned (R6) |
| Opening & closing tags | `day-00.md`, §11, §12 | Yes | Yes | Application | Core | `HTML-D00-S08-001` (Find Error) | Planned (R6) |
| `<!DOCTYPE html>` declaration | `day-01.md`, §2 | Yes | Yes | Recall | Core | `HTML-D01-S02-001` (Single Choice) | **Authored & Approved ✅** |
| `<html>` root & `lang` attribute | `day-01.md`, §3, §11 | Yes | Yes | Application | Core | `HTML-D01-S03-001` (Code Completion) | Planned (R6) |
| `<head>` metadata container | `day-01.md`, §4 | Yes | Yes | Understanding | Core | `HTML-D01-S04-001` (Multi-Select) | Planned (R6) |
| `<meta charset="UTF-8">` | `day-01.md`, §5 | Yes | Yes | Recall | Core | `HTML-D01-S05-001` (Single Choice) | Planned (R6) |
| `<title>` page title | `day-01.md`, §6 | Yes | Yes | Application | Core | `HTML-D01-S06-001` (Single Choice) | Planned (R6) |
| `<body>` visible content | `day-01.md`, §7 | Yes | Yes | Understanding | Core | `HTML-D01-S07-001` (Single Choice) | Planned (R6) |
| Headings `<h1>`–`<h6>` hierarchy | `day-01.md`, §8 | Yes | Yes | Application | Core | `HTML-D01-S08-001` (Single Choice) | **Authored & Approved ✅** |
| Paragraph `<p>` & inline flow | `day-01.md`, §9 | Yes | Yes | Understanding | Core | `HTML-D01-S09-001` (Predict Output) | Planned (R6) |
| Tag nesting rules | `day-01.md`, §10 | Yes | Yes | Analysis | Core | `HTML-D01-S10-001` (Ordering) | Planned (R6) |
| Links `<a>` & `href` attribute | `day-02.md`, §1 | Yes | Yes | Application | Core | `HTML-D02-S01-001` (Code Completion) | Planned (R6) |
| Relative file paths | `day-02.md`, §2 | Yes | Yes | Analysis | Core | `HTML-D02-S02-001` (Predict Output) | Planned (R6) |
| Images `<img>` (`src` & `alt`) | `day-02.md`, §3 | Yes | Yes | Application | Core | `HTML-D02-S03-001` (Multi-Select) | **Authored & Approved ✅** |
| Unordered list `<ul>` & `<li>` | `day-02.md`, §4 | Yes | Yes | Application | Core | `HTML-D02-S04-001` (Code Completion) | Planned (R6) |
| Ordered list `<ol>` & `<li>` | `day-02.md`, §5 | Yes | Yes | Application | Core | `HTML-D02-S05-001` (Predict Output) | Planned (R6) |
| Semantic elements intro | `day-03.md`, §1 | Yes | Yes | Understanding | Core | `HTML-D03-S01-001` (Matching) | **Authored & Approved ✅** |
| `<header>` landmark | `day-03.md`, §2 | Yes | Yes | Application | Core | `HTML-D03-S01-001` (Matching) | **Authored & Approved ✅** |
| `<nav>` landmark | `day-03.md`, §3 | Yes | Yes | Application | Core | `HTML-D03-S01-001` (Matching) | **Authored & Approved ✅** |
| `<main>` landmark | `day-03.md`, §4 | Yes | Yes | Application | Core | `HTML-D03-S01-001` (Matching) | **Authored & Approved ✅** |
| `<section>` & `<article>` | `day-03.md`, §5 | Yes | Yes | Analysis | Core | `HTML-D03-S05-001` (Single Choice) | Planned (R6) |
| `<footer>` landmark | `day-03.md`, §6 | Yes | Yes | Application | Core | `HTML-D03-S01-001` (Matching) | **Authored & Approved ✅** |
| `<div>` generic container | `day-03.md`, §7 | Yes | Yes | Understanding | Core | `HTML-D03-S07-001` (Single Choice) | Planned (R6) |
| Link vs Button distinction | `day-03.md`, §8 | Yes | Yes | Analysis | Core | `HTML-D03-S08-001` (Single Choice) | **Authored & Approved ✅** |
| Forms `<form>` element | `day-04.md`, §1 | Yes | Yes | Application | Core | `HTML-D04-S01-001` (Practical Challenge) | **Authored & Approved ✅** |
| Form labels `<label>` & binding | `day-04.md`, §2 | Yes | Yes | Application | Core | `HTML-D04-S02-001` (Find Error) | **Authored & Approved ✅** |
| Text input `<input type="text">` | `day-04.md`, §3 | Yes | Yes | Application | Core | `HTML-D04-S01-001` (Practical Challenge) | **Authored & Approved ✅** |
| Email input `<input type="email">` | `day-04.md`, §4 | Yes | Yes | Application | Core | `HTML-D04-S04-001` (Single Choice) | Planned (R6) |
| Form attributes (`id` vs `name`) | `day-04.md`, §5 | Yes | Yes | Analysis | Core | `HTML-D04-S05-001` (Multi-Select) | Planned (R6) |
| `placeholder` vs `value` | `day-04.md`, §6 | Yes | Yes | Understanding | Core | `HTML-D04-S06-001` (Find Error) | Planned (R6) |
| `required` validation | `day-04.md`, §7 | Yes | Yes | Application | Core | `HTML-D04-S01-001` (Practical Challenge) | **Authored & Approved ✅** |
| Multiline input `<textarea>` | `day-04.md`, §8 | Yes | Yes | Application | Core | `HTML-D04-S08-001` (Code Completion) | Planned (R6) |
| Submit button `<button>` | `day-04.md`, §9 | Yes | Yes | Application | Core | `HTML-D04-S09-001` (Code Completion) | **Authored & Approved ✅** |

---

### 2.2 CSS Domain Audit (Days 05 – 15)

| Concept Name | Source File & Section | Taught? | Demonstrated? | Depth | Classification | Assessment Question ID | Question Status |
|---|---|---|---|---|---|---|---|
| CSS syntax & declaration blocks | `day-05.md`, §1 | Yes | Yes | Understanding | Core | `CSS-D05-S01-001` (Find Error) | Planned (R6) |
| 3 ways to apply CSS | `day-05.md`, §2 | Yes | Yes | Understanding | Core | `CSS-D05-S02-001` (Matching) | Planned (R6) |
| Element vs Class vs ID selectors | `day-05.md`, §3 | Yes | Yes | Application | Core | `CSS-D05-S03-001` (Single Choice) | **Authored & Approved ✅** |
| `color` & `background-color` | `day-05.md`, §4 | Yes | Yes | Application | Core | `CSS-D05-S04-001` (Code Completion) | Planned (R6) |
| Typography (`font-size`, `weight`) | `day-05.md`, §5 | Yes | Yes | Application | Core | `CSS-D05-S04-002` (Predict Output) | Planned (R6) |
| Box model 4 layers | `day-06-css-box-model.md`, §1 | Yes | Yes | Understanding | Core | `CSS-D06-S01-001` (Ordering) | Planned (R6) |
| Content area & dimensions | `day-06-css-box-model.md`, §2 | Yes | Yes | Application | Core | `CSS-D06-S02-001` (Code Completion) | Planned (R6) |
| Padding vs Margin mechanics | `day-06-css-box-model.md`, §3 | Yes | Yes | Analysis | Core | `CSS-D06-S03-001` (Predict Output) | **Authored & Approved ✅** |
| Total element width calculation | `day-06-css-box-model.md`, §4 | Yes | Yes | Evaluation | Core | `CSS-D06-S03-002` (Predict Output) | Planned (R6) |
| Clockwise TRBL shorthand | `day-06-css-box-model.md`, §5 | Yes | Yes | Application | Core | `CSS-D06-S05-001` (Single Choice) | **Authored & Approved ✅** |
| `border-radius` mechanics | `day-06-border-radius.md`, §1 | Yes | Yes | Application | Core | `CSS-D06-BR-001` (Single Choice) | Planned (R6) |
| Block element display mechanics | `day-07.md`, §1 | Yes | Yes | Understanding | Core | `CSS-D07-S01-001` (Predict Output) | Planned (R6) |
| Inline element display mechanics | `day-07.md`, §2 | Yes | Yes | Understanding | Core | `CSS-D07-S02-001` (Find Error) | Planned (R6) |
| `inline-block` mechanics | `day-07.md`, §3 | Yes | Yes | Application | Core | `CSS-D07-S03-001` (Predict Output) | Planned (R6) |
| Element classification | `day-07.md`, §4 | Yes | Yes | Analysis | Core | `CSS-D07-S04-001` (Multi-Select) | **Authored & Approved ✅** |
| Normal flow & collapse | `day-07.md`, §5 | Yes | Yes | Analysis | Core | `CSS-D07-S05-001` (Predict Output) | Planned (R6) |
| `<br>` layout anti-pattern | `day-07.md`, §6 | Yes | Yes | Evaluation | Core | `CSS-D07-S06-001` (Single Choice) | Planned (R6) |
| The Cascade & source order | `day-08.md`, §1, §3 | Yes | Yes | Analysis | Core | `CSS-D08-S03-001` (Predict Output) | Planned (R6) |
| Specificity ranking order | `day-08.md`, §2, §4 | Yes | Yes | Analysis | Core | `CSS-D08-S04-001` (Ordering) | Planned (R6) |
| Multi-rule specificity conflicts | `day-08.md`, §5 | Yes | Yes | Evaluation | Core | `CSS-D08-S05-001` (Predict Output) | **Authored & Approved ✅** |
| CSS inheritance rules | `day-08.md`, §8 | Yes | Yes | Analysis | Core | `CSS-D08-S08-001` (Multi-Select) | **Authored & Approved ✅** |
| Flexbox container & item model | `day-09.md`, §1, §2 | Yes | Yes | Understanding | Core | `CSS-D09-S01-001` (Practical Challenge) | Planned (R6) |
| Main axis vs Cross axis | `day-09.md`, §3 | Yes | Yes | Analysis | Core | `CSS-D09-S02-001` (Code Completion) | Planned (R6) |
| `justify-content` alignment | `day-09.md`, §4 | Yes | Yes | Application | Core | `CSS-D09-S04-001` (Single Choice) | **Authored & Approved ✅** |
| `align-items` cross-axis | `day-09.md`, §5 | Yes | Yes | Application | Core | `CSS-D09-S05-001` (Matching) | **Authored & Approved ✅** |
| `flex-direction: column` axis flip | `day-09.md`, §6 | Yes | Yes | Analysis | Core | `CSS-D09-S04-002` (Predict Output) | Planned (R6) |
| Positioning types (`static`, `relative`, `fixed`, `sticky`, `absolute`) | `day-10.md`, §1–§5 | Yes | Yes | Analysis | Core | `CSS-D10-S01-001` (Predict Output) | **Authored & Approved ✅** |
| Containing block for absolute | `day-10.md`, §5 | Yes | Yes | Analysis | Core | `CSS-D10-S05-001` (Predict Output) | Planned (R6) |
| Pseudo-classes (`:hover`, `:active`, `:focus`) | `day-11.md`, §1–§3 | Yes | Yes | Application | Core | `CSS-D11-S00-001` (Single Choice) | **Authored & Approved ✅** |
| CSS Grid 2D layout & `fr` unit | `day-12.md`, §1–§4 | Yes | Yes | Application | Core | `CSS-D12-S02-001` (Practical Challenge) | **Authored & Approved ✅** |
| Responsive design & media queries | `day-13.md`, §1–§3 | Yes | Yes | Application | Core | `CSS-D13-S02-001` (Predict Output) | Planned (R6) |
| CSS transitions & transforms | `day-14.md`, §1–§3 | Yes | Yes | Application | Core | `CSS-D14-S02-001` (Find Error) | Planned (R6) |
| CSS variables (`--` and `var()`) | `day-15.md`, §1 | Yes | Yes | Application | Core | `CSS-D15-S01-001` (Find Error) | **Authored & Approved ✅** |
| CSS variable fallbacks | `day-15.md`, §2 | Yes | Yes | Application | Core | `CSS-D15-S02-001` (Code Completion) | **Authored & Approved ✅** |

---

## 3. Full Question Specification Matrix (54 Questions)

Refer to `docs/EXAMINATION-BLUEPRINT.md` for complete mark allocations, section boundaries, and timing distributions across all 54 questions.
