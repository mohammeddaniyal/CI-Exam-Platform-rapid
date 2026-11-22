# Code Impact Exam — Complete Curriculum Coverage Matrix & Question-Level Specification
**Authoritative Curriculum Audit & Traceability Matrix: Days 00 to 15**

---

## 1. Executive Summary & Verified Source Path Resolution

### 1.1 Resolution of the Source Notes Path
- **Filesystem Verification:** The authoritative teaching materials reside exclusively in `/Users/aitsmac/exam-application/notes/` (a directory containing 18 markdown files timestamped `Nov 21 19:03:23 2026`).
- **Non-existence of `notes copy/`:** `notes copy/` does not exist in the workspace.
- **Validator Correction:** `src/lib/curriculum/curriculum-validator.ts` line 13 was updated from `'notes copy'` to `'notes'`.
- **Test Suite Verification:** Following this correction, the full test suite (`npm test`) was executed:
  - `tests/exam-workflow.test.ts`: **5 passed**
  - `tests/question-engine.test.ts`: **28 passed**
  - `tests/evaluation-reporting.test.ts`: **6 passed**
  - **Total: 39 passed (0 failures)**.
  - TypeScript strict compilation (`tsc --noEmit`): **0 errors**.

### 1.2 Question Bank Status Classification
To maintain absolute pedagogical and architectural honesty:
- **Authored & Approved Questions (20 Questions):** Currently exist in `src/data/sample-questions.ts`, verified against notes, reviewed, approved, and covered by automated tests.
- **Planned Questions (34 Questions):** Fully specified with Question ID, question format, assigned section, marks, target concepts, expected answer/rubric, and note section. These will be authored and approved during Milestone R6.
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
| `<title>` page title in tab | `day-01.md`, §6 | Yes | Yes | Understanding | Core | `HTML-D01-S06-001` (Single Choice) | Planned (R6) |
| `<body>` visible content | `day-01.md`, §7 | Yes | Yes | Recall | Core | `HTML-D01-S07-001` (Single Choice) | Planned (R6) |
| Headings `<h1>`–`<h6>` hierarchy | `day-01.md`, §8 | Yes | Yes | Understanding | Core | `HTML-D01-S08-001` (Single Choice) | **Authored & Approved ✅** |
| Paragraph `<p>` | `day-01.md`, §9 | Yes | Yes | Recall | Core | `HTML-D01-S09-001` (Single Choice) | Planned (R6) |
| Element nesting & hierarchy | `day-01.md`, §10 | Yes | Yes | Analysis | Core | `HTML-D01-S10-001` (Ordering) | Planned (R6) |
| Document structure sequence | `day-01.md`, §13 | Yes | Yes | Synthesis | Core | `HTML-D01-S10-001` (Ordering) | Planned (R6) |
| Anchor `<a>` & `href` attribute | `day-02.md`, §1 | Yes | Yes | Application | Core | `HTML-D02-S01-001` (Code Completion) | Planned (R6) |
| Relative URLs | `day-02.md`, §2 | Yes | Yes | Understanding | Core | `HTML-D02-S01-001` (Code Completion) | Planned (R6) |
| Image `<img>` & `src` attribute | `day-02.md`, §3 | Yes | Yes | Application | Core | `HTML-D02-S03-001` (Multi-Select) | **Authored & Approved ✅** |
| `alt` attribute for accessibility | `day-02.md`, §3 | Yes | Yes | Understanding | Core | `HTML-D02-S03-001` (Multi-Select) | **Authored & Approved ✅** |
| Void/self-closing element nature | `day-02.md`, §3 | Yes | Yes | Recall | Core | `HTML-D02-S03-002` (Single Choice) | Planned (R6) |
| Unordered list `<ul>` & `<li>` | `day-02.md`, §4 | Yes | Yes | Application | Core | `HTML-D02-S05-001` (Predict Output) | Planned (R6) |
| Ordered list `<ol>` & `<li>` | `day-02.md`, §5 | Yes | Yes | Application | Core | `HTML-D02-S05-001` (Predict Output) | Planned (R6) |
| Semantic HTML purpose | `day-03.md`, §1 | Yes | Yes | Understanding | Core | `HTML-D03-S01-001` (Matching) | **Authored & Approved ✅** |
| `<header>` introductory region | `day-03.md`, §2 | Yes | Yes | Understanding | Core | `HTML-D03-S01-001` (Matching) | **Authored & Approved ✅** |
| `<nav>` navigation links | `day-03.md`, §3 | Yes | Yes | Understanding | Core | `HTML-D03-S01-001` (Matching) | **Authored & Approved ✅** |
| `<main>` primary content | `day-03.md`, §4 | Yes | Yes | Understanding | Core | `HTML-D03-S01-001` (Matching) | **Authored & Approved ✅** |
| `<section>` thematic grouping | `day-03.md`, §5 | Yes | Yes | Understanding | Core | `HTML-D03-S05-001` (Single Choice) | Planned (R6) |
| `<footer>` page/section footer | `day-03.md`, §6 | Yes | Yes | Understanding | Core | `HTML-D03-S01-001` (Matching) | **Authored & Approved ✅** |
| `<div>` generic container | `day-03.md`, §7 | Yes | Yes | Understanding | Core | `HTML-D03-S07-001` (Single Choice) | Planned (R6) |
| Link (`<a>`) vs. Button (`<button>`) | `day-03.md`, §8 | Yes | Yes | Analysis | Core | `HTML-D03-S08-001` (Single Choice) | **Authored & Approved ✅** |
| Basic page structure pattern | `day-03.md`, §9 | Yes | Yes | Synthesis | Core | `HTML-D04-S01-001` / `CSS-D09-S01-001` | **Authored / Planned** |
| `<form>` container | `day-04.md`, §1 | Yes | Yes | Application | Core | `HTML-D04-S01-001` (Practical) | **Authored & Approved ✅** |
| `<label>` & `for` attribute | `day-04.md`, §2 | Yes | Yes | Application | Core | `HTML-D04-S02-001` (Find Error) | **Authored & Approved ✅** |
| `for`/`id` binding mechanism | `day-04.md`, §2 | Yes | Yes | Analysis | Core | `HTML-D04-S02-001` (Find Error) | **Authored & Approved ✅** |
| `<input type="text">` | `day-04.md`, §3 | Yes | Yes | Application | Core | `HTML-D04-S01-001` (Practical) | **Authored & Approved ✅** |
| `<input type="email">` | `day-04.md`, §3 | Yes | Yes | Application | Core | `HTML-D04-S01-001` (Practical) | **Authored & Approved ✅** |
| `id` vs. `name` attributes | `day-04.md`, §4 | Yes | Yes | Understanding | Core | `HTML-D04-S04-001` (Single Choice) | Planned (R6) |
| `placeholder` attribute | `day-04.md`, §5 | Yes | Yes | Understanding | Core | `HTML-D04-S01-001` (Practical) | **Authored & Approved ✅** |
| `required` attribute | `day-04.md`, §5 | Yes | Yes | Application | Core | `HTML-D04-S01-001` (Practical) | **Authored & Approved ✅** |
| `minlength` & `maxlength` | `day-04.md`, §5 | Yes | Yes | Recall | Awareness-Only | `HTML-D04-S05-001` (Multi-Select) | Planned (R6) |
| `<textarea>` & `rows` | `day-04.md`, §6 | Yes | Yes | Application | Core | `HTML-D04-S06-001` (Find Error) | Planned (R6) |
| `<button type="submit">` | `day-04.md`, §7 | Yes | Yes | Application | Core | `HTML-D04-S01-001` (Practical) | **Authored & Approved ✅** |
| `<fieldset>` grouping | `day-04.md`, §10 | Yes | Yes | Application | Core | `HTML-D04-S09-001` (Code Completion) | **Authored & Approved ✅** |
| `<legend>` fieldset caption | `day-04.md`, §11 | Yes | Yes | Application | Core | `HTML-D04-S09-001` (Code Completion) | **Authored & Approved ✅** |
| `pattern` attribute | `day-04.md`, §12 | Mention | No | Awareness | Awareness-Only | Optional Awareness Item | Excluded from Scoring |

---

### 2.2 CSS Domain Audit (Days 05 – 15)

| Concept Name | Source File & Section | Taught? | Demonstrated? | Depth | Classification | Assessment Question ID | Question Status |
|---|---|---|---|---|---|---|---|
| CSS rule syntax (sel/prop/val) | `day-05.md`, §1 | Yes | Yes | Syntax | Core | `CSS-D05-S01-001` (Find Error) | Planned (R6) |
| Three ways to apply CSS | `day-05.md`, §2 | Yes | Yes | Understanding | Core | `CSS-D05-S02-001` (Matching) | Planned (R6) |
| External CSS (`<link>`) | `day-05.md`, §2 | Yes | Yes | Application | Core | `CSS-D05-S04-001` (Code Completion) | Planned (R6) |
| Internal CSS (`<style>`) | `day-05.md`, §2 | Yes | Yes | Recall | Core | `CSS-D05-S02-001` (Matching) | Planned (R6) |
| Inline CSS (`style="..."`) | `day-05.md`, §2 | Yes | Yes | Understanding | Core | `CSS-D05-S02-001` (Matching) | Planned (R6) |
| Element selector | `day-05.md`, §3 | Yes | Yes | Application | Core | `CSS-D08-S04-001` (Ordering) | Planned (R6) |
| Class selector (`.`) | `day-05.md`, §3 | Yes | Yes | Application | Core | `CSS-D05-S03-001` (Single Choice) | **Authored & Approved ✅** |
| ID selector (`#`) | `day-05.md`, §3 | Yes | Yes | Application | Core | `CSS-D05-S03-001` (Single Choice) | **Authored & Approved ✅** |
| Class vs. ID differences | `day-05.md`, §3 | Yes | Yes | Understanding | Core | `CSS-D05-S03-001` (Single Choice) | **Authored & Approved ✅** |
| `color` property | `day-05.md`, §4 | Yes | Yes | Application | Core | `CSS-D05-S04-002` (Predict Output) | Planned (R6) |
| `background-color` | `day-05.md`, §4 | Yes | Yes | Application | Core | `CSS-D05-S04-002` (Predict Output) | Planned (R6) |
| `font-size` & pixel unit | `day-05.md`, §4 | Yes | Yes | Application | Core | `CSS-D05-S04-002` (Predict Output) | Planned (R6) |
| `font-weight` keywords | `day-05.md`, §4 | Yes | Yes | Recall | Core | `CSS-D05-S04-003` (Single Choice) | Planned (R6) |
| `text-align` (`left`, `center`, `right`)| `day-05.md`, §4 | Yes | Yes | Application | Core | `CSS-D05-R05-001` (Predict Output) | Planned (R6) |
| `width` & `height` declarations | `day-05.md`, §4 | Yes | Yes | Application | Core | `CSS-D05-R05-001` (Predict Output) | Planned (R6) |
| `border` shorthand | `day-05.md`, §4 | Yes | Yes | Application | Core | `CSS-D06-S02-001` (Code Completion) | Planned (R6) |
| Missing semicolon gotcha | `day-05.md`, §6 | Yes | Yes | Debugging | Core | `CSS-D05-S01-001` (Find Error) | Planned (R6) |
| `font-family` & fallbacks | `day-05-css-reference.md`, §1 | Yes | Yes | Understanding | Core | `CSS-D05-R01-001` (Single Choice) | Planned (R6) |
| `font-style` (`italic`, `normal`) | `day-05-css-reference.md`, §1 | Yes | Yes | Recall | Awareness-Only | `CSS-D05-R01-002` (Single Choice) | Planned (R6) |
| Numeric `font-weight` (400, 700) | `day-05-css-reference.md`, §1 | Yes | Yes | Understanding | Awareness-Only | `CSS-D05-R01-003` (Matching) | Planned (R6) |
| `text-decoration` (`none`, `underline`) | `day-05-css-reference.md`, §2 | Yes | Yes | Application | Core | `CSS-D05-R02-001` (Code Completion) | Planned (R6) |
| `line-height` spacing | `day-05-css-reference.md`, §2 | Yes | Yes | Understanding | Awareness-Only | `CSS-D05-R02-002` (Single Choice) | Planned (R6) |
| CSS shorthand philosophy | `day-05-css-reference.md`, §4 | Yes | Yes | Understanding | Core | `CSS-D06-S02-001` (Code Completion) | Planned (R6) |
| `0` vs `0px` omission | `day-05-css-reference.md`, §5 | Yes | Yes | Syntax | Core | `CSS-D05-R05-002` (Single Choice) | Planned (R6) |
| Units: `px` and `%` | `day-05-css-reference.md`, §6 | Yes | Yes | Calculation | Core | `CSS-D06-S03-001` / `CSS-D12-S01-001` | **Authored / Planned** |
| Units: `em`, `rem`, `vw`, `vh` | `day-05-css-reference.md`, §6 | Mention | No | Future | **Excluded (Decision 013)** | None | Excluded |
| Color: Hex (`#fff`) | `day-05-css-reference.md`, §7 | Yes | Yes | Application | Core | `CSS-D05-R07-001` (Code Completion) | Planned (R6) |
| Color: `rgb()` / `hsl()` | `day-05-css-reference.md`, §7 | Mention | No | Mention | **Insufficient** | None | Excluded |
| `border-radius` basic syntax | `day-06-border-radius.md`, §1 | Yes | Yes | Application | Core | `CSS-D06-S01-002` (Code Completion) | Planned (R6) |
| Common length/percent values | `day-06-border-radius.md`, §2 | Yes | Yes | Understanding | Core | `CSS-D06-S03-001` (Predict Output) | **Authored & Approved ✅** |
| Circle creation (`50%` equal dims) | `day-06-border-radius.md`, §3 | Yes | Yes | Calculation | Core | `CSS-D06-S03-001` (Predict Output) | **Authored & Approved ✅** |
| Oval on unequal dimensions | `day-06-border-radius.md`, §3 | Yes | Yes | Understanding | Core | `CSS-D06-S03-003` (Predict Output) | Planned (R6) |
| Individual corner properties | `day-06-border-radius.md`, §4 | Yes | Yes | Syntax | Core | `CSS-D06-S04-001` (Matching) | Planned (R6) |
| Clockwise shorthand (1, 2, 4 values) | `day-06-border-radius.md`, §5 | Yes | Yes | Analysis | Core | `CSS-D06-S03-002` (Predict Output) | Planned (R6) |
| `border-radius` with `border` | `day-06-border-radius.md`, §6 | Yes | Yes | Visual | Core | `CSS-D06-S06-001` (Predict Output) | Planned (R6) |
| 4 Box Model layers | `day-06-css-box-model.md`, §0 | Yes | Yes | Concept | Core | `CSS-D06-S01-001` (Ordering) | Planned (R6) |
| Content box area | `day-06-css-box-model.md`, §1 | Yes | Yes | Recall | Core | `CSS-D06-S01-001` (Ordering) | Planned (R6) |
| Border properties & width/style/color | `day-06-css-box-model.md`, §2 | Yes | Yes | Application | Core | `CSS-D06-S02-001` (Code Completion) | Planned (R6) |
| Border styles (`solid`, `dashed`, etc.) | `day-06-css-box-model.md`, §2 | Yes | Yes | Recall | Core | `CSS-D06-S02-002` (Single Choice) | Planned (R6) |
| Padding role (inner space) | `day-06-css-box-model.md`, §3 | Yes | Yes | Application | Core | `CSS-D06-S05-001` (Single Choice) | **Authored & Approved ✅** |
| Padding shorthand (TRBL clockwise) | `day-06-css-box-model.md`, §3 | Yes | Yes | Calculation | Core | `CSS-D06-S03-002` (Predict Output) | Planned (R6) |
| Margin role (outer space) | `day-06-css-box-model.md`, §4 | Yes | Yes | Application | Core | `CSS-D06-S05-001` (Single Choice) | **Authored & Approved ✅** |
| Margin shorthand (TRBL clockwise) | `day-06-css-box-model.md`, §4 | Yes | Yes | Calculation | Core | `CSS-D06-S03-002` (Predict Output) | Planned (R6) |
| Padding vs. Margin distinction | `day-06-css-box-model.md`, §5 | Yes | Yes | Analysis | Core | `CSS-D06-S05-001` (Single Choice) | **Authored & Approved ✅** |
| Box model debugging method | `day-06-css-box-model.md`, §9 | Yes | Yes | Debugging | Core | `CSS-D06-S09-001` (Find Error) | Planned (R6) |
| `box-sizing: border-box` | `day-06-css-box-model.md`, §10 | Mention | No | Future | **Insufficient** | None | Excluded |
| Normal flow concept | `day-07.md`, §1 | Yes | Yes | Concept | Core | `CSS-D07-S01-001` (Single Choice) | Planned (R6) |
| Block elements behavior | `day-07.md`, §2 | Yes | Yes | Understanding | Core | `CSS-D07-S04-001` (Multi-Select) | **Authored & Approved ✅** |
| Common block elements list | `day-07.md`, §2 | Yes | Yes | Classification | Core | `CSS-D07-S04-001` (Multi-Select) | **Authored & Approved ✅** |
| Inline elements behavior | `day-07.md`, §3 | Yes | Yes | Understanding | Core | `CSS-D07-S03-001` (Multi-Select) | Planned (R6) |
| Common inline elements list | `day-07.md`, §3 | Yes | Yes | Classification | Core | `CSS-D07-S03-001` (Multi-Select) | Planned (R6) |
| `width`/`height` on inline elements | `day-07.md`, §5 | Yes | Yes | Crucial Gotcha | Core | `CSS-D07-S05-001` (Predict Output) | Planned (R6) |
| `display: block` override | `day-07.md`, §6 | Yes | Yes | Application | Core | `CSS-D07-S06-001` (Single Choice) | Planned (R6) |
| `display: inline` override | `day-07.md`, §6 | Yes | Yes | Application | Core | `CSS-D07-S06-001` (Single Choice) | Planned (R6) |
| `display: inline-block` hybrid | `day-07.md`, §6 | Yes | Yes | Application | Core | `CSS-D07-S06-001` (Single Choice) | Planned (R6) |
| `<br>` misuse vs. CSS layout | `day-07.md`, §7 | Yes | Yes | Best Practice | Core | `CSS-D07-S06-001` (Single Choice) | Planned (R6) |
| CSS Cascade definition | `day-08.md`, §2 | Yes | Yes | Concept | Core | `CSS-D08-S02-001` (Single Choice) | Planned (R6) |
| Source Order rule | `day-08.md`, §3 | Yes | Yes | Resolution | Core | `CSS-D08-S03-001` (Predict Output) | Planned (R6) |
| Specificity order (`element < class < ID`) | `day-08.md`, §4 | Yes | Yes | Analysis | Core | `CSS-D08-S04-001` (Ordering) | Planned (R6) |
| Specificity conflict resolution | `day-08.md`, §5 | Yes | Yes | Analysis | Core | `CSS-D08-S05-001` (Predict Output) | **Authored & Approved ✅** |
| CSS conflict debugging steps | `day-08.md`, §6 | Yes | Yes | Debugging | Core | `CSS-D08-S06-001` (Find Error) | Planned (R6) |
| Inheritance concept | `day-08.md`, §7 | Yes | Yes | Concept | Core | `CSS-D08-S08-001` (Multi-Select) | **Authored & Approved ✅** |
| Inherited properties (`color`, `font-family`) | `day-08.md`, §8 | Yes | Yes | Classification | Core | `CSS-D08-S08-001` (Multi-Select) | **Authored & Approved ✅** |
| Non-inherited properties (`margin`, `border`) | `day-08.md`, §8 | Yes | Yes | Classification | Core | `CSS-D08-S08-001` (Multi-Select) | **Authored & Approved ✅** |
| `!important` declaration | `day-08.md`, Homework | Mention | No | Homework | Awareness-Only | `CSS-D08-S08-002` (Single Choice) | Planned (R6) |
| Flexbox purpose & container/item | `day-09.md`, §1 | Yes | Yes | Concept | Core | `CSS-D09-S01-002` (Single Choice) | Planned (R6) |
| `display: flex` container | `day-09.md`, §2 | Yes | Yes | Application | Core | `CSS-D09-S02-001` (Code Completion) | Planned (R6) |
| `flex-direction: row` (default) | `day-09.md`, §3 | Yes | Yes | Application | Core | `CSS-D09-S04-001` (Single Choice) | **Authored & Approved ✅** |
| `flex-direction: column` | `day-09.md`, §3 | Yes | Yes | Application | Core | `CSS-D09-S04-002` (Predict Output) | Planned (R6) |
| Main vs. Cross Axis concept | `day-09.md`, §4 | Yes | Yes | Spatial Model | Core | `CSS-D09-S04-001` (Single Choice) | **Authored & Approved ✅** |
| Axis swap on column direction | `day-09.md`, §4 | Yes | Yes | Deduction | Core | `CSS-D09-S04-002` (Predict Output) | Planned (R6) |
| `justify-content` (main axis) | `day-09.md`, §5 | Yes | Yes | Application | Core | `CSS-D09-S05-001` (Matching) | Planned (R6) |
| `justify-content` 6 values | `day-09.md`, §5 | Yes | Yes | Visual Alignment | Core | `CSS-D09-S05-001` (Matching) | Planned (R6) |
| `align-items` (cross axis) | `day-09.md`, §6 | Yes | Yes | Application | Core | `CSS-D09-S04-001` (Single Choice) | **Authored & Approved ✅** |
| `align-items` 3 values | `day-09.md`, §6 | Yes | Yes | Visual Alignment | Core | `CSS-D09-S06-001` (Predict Output) | Planned (R6) |
| `gap` in Flexbox | `day-09.md`, §7 | Yes | Yes | Application | Core | `CSS-D09-S01-001` (Practical) | Planned (R6) |
| `flex-wrap: nowrap` vs `wrap` | `day-09.md`, §8 | Yes | Yes | Application | Core | `CSS-D09-S08-001` (Single Choice) | Planned (R6) |
| Real-world flex UI patterns | `day-09.md`, §12 | Yes | Yes | Synthesis | Core | `CSS-D09-S01-001` (Practical) | Planned (R6) |
| `position: static` behavior | `day-10.md`, §1 | Yes | Yes | Concept | Core | `CSS-D10-S01-001` (Predict Output) | **Authored & Approved ✅** |
| Inefficacy of offsets on `static` | `day-10.md`, §1 | Yes | Yes | Rule | Core | `CSS-D10-S01-001` (Predict Output) | **Authored & Approved ✅** |
| `position: relative` & offset movement | `day-10.md`, §1 | Yes | Yes | Spatial Behavior | Core | `CSS-D10-S02-001` (Predict Output) | Planned (R6) |
| Space preservation with `relative` | `day-10.md`, §1, Extra | Yes | Yes | Spatial Behavior | Core | `CSS-D10-S02-001` (Predict Output) | Planned (R6) |
| `position: fixed` viewport anchoring | `day-10.md`, §2 | Yes | Yes | Application | Core | `CSS-D10-S02-002` (Single Choice) | Planned (R6) |
| `position: sticky` boundary docking | `day-10.md`, §3 | Yes | Yes | Application | Core | `CSS-D10-S03-001` (Single Choice) | Planned (R6) |
| `position: absolute` flow removal | `day-10.md`, §4 | Yes | Yes | Application | Core | `CSS-D10-S04-001` (Find Error) | Planned (R6) |
| Nearest positioned ancestor | `day-10.md`, §4 | Yes | Yes | Architecture | Core | `CSS-D10-S04-001` (Find Error) | Planned (R6) |
| `z-index` stacking order | `day-10.md`, §5 | Yes | Yes | 3D Stacking | Core | `CSS-D10-S05-001` (Predict Output) | Planned (R6) |
| `position` requirement for `z-index` | `day-10.md`, §5 | Yes | Yes | Rule | Core | `CSS-D10-S05-002` (Find Error) | Planned (R6) |
| Relative vs. Absolute comparison | `day-10.md`, Extra | Yes | Yes | Analysis | Core | `CSS-D10-S02-001` (Predict Output) | Planned (R6) |
| Pseudo-class concept & `:` syntax | `day-11.md`, Intro | Yes | Yes | Syntax | Core | `CSS-D11-S01-001` (Single Choice) | Planned (R6) |
| `:hover` pointer interaction | `day-11.md`, `:hover` | Yes | Yes | Application | Core | `CSS-D14-S02-001` (Find Error) | Planned (R6) |
| `:active` pressed state | `day-11.md`, `:active` | Yes | Yes | Application | Core | `CSS-D11-S01-002` (Single Choice) | Planned (R6) |
| `:focus` keyboard accessibility | `day-11.md`, `:focus` | Yes | Yes | Accessibility | Core | `CSS-D11-S00-001` (Single Choice) | **Authored & Approved ✅** |
| Border vs. Outline on `:focus` | `day-11.md`, `:focus` | Yes | Yes | Box Model Impact | Core | `CSS-D11-S00-001` (Single Choice) | **Authored & Approved ✅** |
| `:first-child` & `:last-child` | `day-11.md`, children | Yes | Yes | Positional Selector | Core | `CSS-D11-S04-001` (Predict Output) | Planned (R6) |
| Sibling-matching constraint | `day-11.md`, children | Yes | Yes | Gotcha | Core | `CSS-D11-S04-001` (Predict Output) | Planned (R6) |
| `:nth-child(n)` integer index | `day-11.md`, `:nth-child`| Yes | Yes | Application | Core | `CSS-D11-S04-001` (Predict Output) | Planned (R6) |
| `:nth-child(even)` & `:nth-child(odd)`| `day-11.md`, `:nth-child`| Yes | Yes | Application | Core | `CSS-D11-S04-001` (Predict Output) | Planned (R6) |
| `:nth-child` counts all sibling tags | `day-11.md`, `:nth-child`| Yes | Yes | Crucial Gotcha | Core | `CSS-D11-S04-002` (Find Error) | Planned (R6) |
| CSS Grid 2D layout concept | `day-12.md`, Intro | Yes | Yes | Concept | Core | `CSS-D12-S04-001` (Single Choice) | Planned (R6) |
| `display: grid` declaration | `day-12.md`, Columns | Yes | Yes | Application | Core | `CSS-D12-S02-001` (Practical) | **Authored & Approved ✅** |
| `grid-template-columns` syntax | `day-12.md`, Columns | Yes | Yes | Application | Core | `CSS-D12-S02-001` (Practical) | **Authored & Approved ✅** |
| `fr` fractional unit mechanics | `day-12.md`, What is `fr`| Yes | Yes | Calculation | Core | `CSS-D12-S01-001` (Predict Output) | Planned (R6) |
| `gap` in CSS Grid | `day-12.md`, Columns | Yes | Yes | Application | Core | `CSS-D12-S02-001` (Practical) | **Authored & Approved ✅** |
| Unequal column layouts (`2fr 1fr`) | `day-12.md`, Sidebar | Yes | Yes | Application | Core | `CSS-D12-S01-001` (Predict Output) | Planned (R6) |
| Flexbox vs. CSS Grid comparison | `day-12.md`, Table | Yes | Yes | Architecture | Core | `CSS-D12-S04-001` (Single Choice) | Planned (R6) |
| Responsive web design concept | `day-13.md`, Intro | Yes | Yes | Concept | Core | `CSS-D13-S01-001` (Single Choice) | Planned (R6) |
| Viewport `<meta>` tag | `day-13.md`, HTML | Yes | Yes | Architecture | Core | `CSS-D13-S01-002` (Find Error) | Planned (R6) |
| `@media` query syntax | `day-13.md`, Media Query| Yes | Yes | Syntax | Core | `CSS-D13-S02-001` (Predict Output) | Planned (R6) |
| `max-width` condition logic | `day-13.md`, max-width | Yes | Yes | Logic | Core | `CSS-D13-S02-001` (Predict Output) | Planned (R6) |
| Viewport vs item width target | `day-13.md`, max-width | Yes | Yes | Understanding | Core | `CSS-D13-S02-001` (Predict Output) | Planned (R6) |
| Breakpoint grid column switch | `day-13.md`, Responsive | Yes | Yes | Synthesis | Core | `CSS-D13-S02-001` (Predict Output) | Planned (R6) |
| Media query syntax mistakes | `day-13.md`, Mistake | Yes | Yes | Debugging | Core | `CSS-D13-S01-002` (Find Error) | Planned (R6) |
| Transition purpose (gradual change) | `day-14.md`, Intro | Yes | Yes | Concept | Core | `CSS-D14-S01-001` (Single Choice) | Planned (R6) |
| `transition` property & duration | `day-14.md`, Syntax | Yes | Yes | Syntax | Core | `CSS-D14-S02-001` (Find Error) | Planned (R6) |
| Placement in base rule vs `:hover` | `day-14.md`, Syntax | Yes | Yes | Gotcha | Core | `CSS-D14-S02-001` (Find Error) | Planned (R6) |
| `transform` property purpose | `day-14.md`, Transform | Yes | Yes | Concept | Core | `CSS-D14-S05-001` (Predict Output) | Planned (R6) |
| `transform: scale()` | `day-14.md`, Functions | Yes | Yes | Application | Core | `CSS-D14-S05-001` (Predict Output) | Planned (R6) |
| `transform: translateX()` | `day-14.md`, Functions | Yes | Yes | Application | Core | `CSS-D14-S05-002` (Predict Output) | Planned (R6) |
| `transform: rotate()` | `day-14.md`, Functions | Yes | Yes | Application | Core | `CSS-D14-S05-003` (Predict Output) | Planned (R6) |
| Transition vs. Transform roles | `day-14.md`, Table | Yes | Yes | Synthesis | Core | `CSS-D14-S01-002` (Matching) | Planned (R6) |
| Transform space preservation | `day-14.md`, Layout | Yes | Yes | Box Model Impact | Core | `CSS-D14-S05-001` (Predict Output) | Planned (R6) |
| Transform declaration replacement | `day-14.md`, Functions | Yes | Yes | Rule | Core | `CSS-D14-S05-004` (Single Choice) | Planned (R6) |
| CSS Variables purpose (DRY) | `day-15.md`, Intro | Yes | Yes | Concept | Core | `CSS-D15-S01-002` (Single Choice) | Planned (R6) |
| Variable declaration (`--name: val`) | `day-15.md`, Declare | Yes | Yes | Syntax | Core | `CSS-D15-S01-001` (Find Error) | **Authored & Approved ✅** |
| Double-hyphen (`--`) requirement | `day-15.md`, Syntax | Yes | Yes | Rule | Core | `CSS-D15-S01-001` (Find Error) | **Authored & Approved ✅** |
| `:root` global scope selector | `day-15.md`, Declare | Yes | Yes | Scope | Core | `CSS-D15-S02-001` (Code Completion) | **Authored & Approved ✅** |
| `var(--name)` value retrieval | `day-15.md`, Reuse | Yes | Yes | Application | Core | `CSS-D15-S02-001` (Code Completion) | **Authored & Approved ✅** |
| Single variable change updates all | `day-15.md`, Change | Yes | Yes | Mental Model | Core | `CSS-D15-S02-002` (Single Choice) | Planned (R6) |
| Locally scoped custom properties | `day-15.md`, Scoped | Yes | Yes | Scope | Core | `CSS-D15-S02-003` (Predict Output) | Planned (R6) |

---

## 3. Detailed Question-Level Specification Plan (54 Total Questions)

### Section 1: HTML Fundamentals (8 Questions, 13 Marks)
| Question ID | Type | Marks | Target Concepts | Expected Answer / Rubric Summary | Source File & Section | Current Status |
|---|---|---|---|---|---|---|
| `HTML-D00-S08-001` | `find-error` | 2 | Tag vs Element, closing tag syntax | Identifies mismatched or unclosed tag | `day-00.md`, §8, §9, §12 | Planned (R6) |
| `HTML-D00-S13-001` | `matching` | 3 | HTML, CSS, JS distinct web roles | Matches HTML→Structure, CSS→Appearance, JS→Behavior | `day-00.md`, §13 | Planned (R6) |
| `HTML-D01-S02-001` | `single-choice` | 1 | `<!DOCTYPE html>` modern standard declaration | Option B: Tells browser to use modern HTML standard | `day-01.md`, §2 | **Authored & Approved ✅** |
| `HTML-D01-S08-001` | `single-choice` | 2 | Headings `<h1>`–`<h6>` structural hierarchy | Option C: Headings reflect content hierarchy, not size | `day-01.md`, §8 | **Authored & Approved ✅** |
| `HTML-D01-S10-001` | `ordering` | 2 | HTML skeleton parse sequence | Exact sequence: `[doctype, html, head, title, body]` | `day-01.md`, §10, §13 | Planned (R6) |
| `HTML-D02-S01-001` | `code-completion` | 1 | `<a>` hyperlink syntax & relative destination | Normalized text: `href="contact.html"` | `day-02.md`, §1, §2 | Planned (R6) |
| `HTML-D02-S03-001` | `multi-select` | 2 | `<img>` essential attributes (`src`, `alt`) | Exactly options `['A', 'C']` (`src` and `alt`) | `day-02.md`, §3 | **Authored & Approved ✅** |
| `HTML-D02-S05-001` | `predict-output` | 1 | `<ol>` vs `<ul>` rendering differences | Option showing numbered sequence (1, 2, 3) vs bullets | `day-02.md`, §4, §5 | Planned (R6) |

### Section 2: HTML Semantics & Forms (8 Questions, 14 Marks)
| Question ID | Type | Marks | Target Concepts | Expected Answer / Rubric Summary | Source File & Section | Current Status |
|---|---|---|---|---|---|---|
| `HTML-D03-S01-001` | `matching` | 4 | Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<footer>`) | 4-pair exact mapping to page region definitions | `day-03.md`, §1–§6 | **Authored & Approved ✅** |
| `HTML-D03-S07-001` | `single-choice` | 1 | `<div>` as generic non-semantic container | Option stating use `<div>` when no semantic tag fits | `day-03.md`, §7 | Planned (R6) |
| `HTML-D03-S08-001` | `single-choice` | 1 | Link vs. Button semantic distinction | Option B: Link navigates, button performs an action | `day-03.md`, §8 | **Authored & Approved ✅** |
| `HTML-D04-S02-001` | `find-error` | 2 | `<label>` explicit binding via `for` and `id` | Option B: Label `for` does not match input `id` | `day-04.md`, §2 | **Authored & Approved ✅** |
| `HTML-D04-S04-001` | `single-choice` | 1 | `id` (element identifier) vs `name` (form submission data) | Distinguishes DOM/CSS reference from form data payload | `day-04.md`, §4 | Planned (R6) |
| `HTML-D04-S05-001` | `multi-select` | 2 | Input validation attributes (`required`, `type="email"`, `placeholder`) | Exact selection of boolean & behavioral attributes | `day-04.md`, §3, §5 | Planned (R6) |
| `HTML-D04-S06-001` | `find-error` | 1 | `<textarea>` closing tag & `rows` vs `<input>` | Identifies self-closing error or missing closing tag | `day-04.md`, §6 | Planned (R6) |
| `HTML-D04-S09-001` | `code-completion` | 2 | `<fieldset>` and `<legend>` caption pairing | Normalized string: `legend` | `day-04.md`, §10, §11 | **Authored & Approved ✅** |

### Section 3: CSS Foundations & Selectors (7 Questions, 11 Marks)
| Question ID | Type | Marks | Target Concepts | Expected Answer / Rubric Summary | Source File & Section | Current Status |
|---|---|---|---|---|---|---|
| `CSS-D05-S01-001` | `find-error` | 2 | CSS syntax (missing `;`, mismatched `{}`) | Identifies missing semicolon causing invalid cascade | `day-05.md`, §1, §6 | Planned (R6) |
| `CSS-D05-S02-001` | `matching` | 3 | 3 ways to apply CSS (external `<link>`, `<style>`, `style="..."`) | Matches 3 methods to their syntax and placement | `day-05.md`, §2 | Planned (R6) |
| `CSS-D05-S03-001` | `single-choice` | 1 | Class selector (`.`) vs. ID selector (`#`) | Option B: Class targets multiple; ID targets one | `day-05.md`, §3 | **Authored & Approved ✅** |
| `CSS-D05-S04-001` | `code-completion` | 1 | External stylesheet `<link rel="stylesheet">` | Normalized string: `rel="stylesheet"` | `day-05.md`, §2 | Planned (R6) |
| `CSS-D05-S04-002` | `predict-output` | 1 | `color` and `background-color` visual outcome | Identifies text color vs container background | `day-05.md`, §4 | Planned (R6) |
| `CSS-D05-R01-001` | `single-choice` | 1 | `font-family` fallbacks mechanism | Identifies fallback order when primary font fails | `day-05-css-reference.md`, §1 | Planned (R6) |
| `CSS-D05-R05-001` | `predict-output` | 2 | `text-align: center` & `width` on block element | Predicts centered text inside a constrained box | `day-05.md`, §4 | Planned (R6) |

### Section 4: Box Model & Display Mechanics (8 Questions, 14 Marks)
| Question ID | Type | Marks | Target Concepts | Expected Answer / Rubric Summary | Source File & Section | Current Status |
|---|---|---|---|---|---|---|
| `CSS-D06-S01-001` | `ordering` | 2 | Concentric Box Model layers (inside-out) | Exact sequence: `[content, padding, border, margin]` | `day-06-css-box-model.md`, §0 | Planned (R6) |
| `CSS-D06-S03-001` | `predict-output` | 2 | `border-radius: 50%` on equal dimensions (circle) | Option B: Circle with diameter equal to box size | `day-06-border-radius.md`, §3 | **Authored & Approved ✅** |
| `CSS-D06-S05-001` | `single-choice` | 1 | Padding (inside border) vs. Margin (outside border) | Option B: Adjust `padding` when text touches border | `day-06-css-box-model.md`, §5 | **Authored & Approved ✅** |
| `CSS-D06-S03-002` | `predict-output` | 2 | Padding/Margin TRBL clockwise shorthand calculation | Predicts exact pixel offsets (e.g. 10px 20px) | `day-06-css-box-model.md`, §3, §4 | Planned (R6) |
| `CSS-D06-S02-001` | `code-completion` | 2 | `border` shorthand decomposition (`width style color`) | Normalized string: `2px solid red` | `day-06-css-box-model.md`, §2 | Planned (R6) |
| `CSS-D07-S04-001` | `multi-select` | 2 | Block elements default behavior (new line, full width) | Options `['A', 'B', 'C']` | `day-07.md`, §2 | **Authored & Approved ✅** |
| `CSS-D07-S05-001` | `predict-output` | 2 | `width`/`height` inefficacy on inline elements | Predicts inline `<span>` dimensions remain unapplied | `day-07.md`, §5 | Planned (R6) |
| `CSS-D07-S06-001` | `single-choice` | 1 | `display: inline-block` behavior vs `<br>` spacing | Option explaining inline flow with block dimensioning | `day-07.md`, §6, §7 | Planned (R6) |

### Section 5: CSS Layout Systems (10 Questions, 18 Marks)
| Question ID | Type | Marks | Target Concepts | Expected Answer / Rubric Summary | Source File & Section | Current Status |
|---|---|---|---|---|---|---|
| `CSS-D08-S03-001` | `predict-output` | 1 | Source Order rule ("last rule wins" at equal strength) | Predicts latter declared color wins | `day-08.md`, §3 | Planned (R6) |
| `CSS-D08-S04-001` | `ordering` | 2 | Specificity hierarchy rank (`element < class < ID < inline`) | Exact sequence: `[element, class, id, inline]` | `day-08.md`, §4 | Planned (R6) |
| `CSS-D08-S05-001` | `predict-output` | 2 | Specificity conflict resolution (`#id` beats `.class`) | Option C: Green (ID selector wins) | `day-08.md`, §5 | **Authored & Approved ✅** |
| `CSS-D08-S08-001` | `multi-select` | 2 | Inherited vs. non-inherited properties (`color` vs `margin`) | Exactly options `['A', 'B']` (`color` and `font-family`) | `day-08.md`, §8 | **Authored & Approved ✅** |
| `CSS-D09-S02-001` | `code-completion` | 1 | `display: flex` container declaration | Normalized string: `display: flex` | `day-09.md`, §2 | Planned (R6) |
| `CSS-D09-S04-001` | `single-choice` | 2 | Main vs. Cross Axis alignment properties | Option B: `justify-content`→main; `align-items`→cross | `day-09.md`, §4 | **Authored & Approved ✅** |
| `CSS-D09-S04-002` | `predict-output` | 2 | `flex-direction: column` axis swap & vertical alignment | Predicts vertical centering with `justify-content` | `day-09.md`, §4 | Planned (R6) |
| `CSS-D09-S05-001` | `matching` | 3 | `justify-content` values (`space-between`, `center`, etc.) | Matches 3 values to item distribution illustrations | `day-09.md`, §5 | Planned (R6) |
| `CSS-D12-S01-001` | `predict-output` | 2 | CSS Grid `fr` unit fractional distribution | Calculates pixel widths for `2fr 1fr` columns | `day-12.md`, §3 | Planned (R6) |
| `CSS-D12-S04-001` | `single-choice` | 1 | Flexbox (1D) vs. CSS Grid (2D) architectural role | Option contrasting 1-directional with row+col grid | `day-12.md`, §4 | Planned (R6) |

### Section 6: Positioning, Pseudo-Classes & Modern CSS (10 Questions, 15 Marks)
| Question ID | Type | Marks | Target Concepts | Expected Answer / Rubric Summary | Source File & Section | Current Status |
|---|---|---|---|---|---|---|
| `CSS-D10-S01-001` | `predict-output` | 2 | `position: static` ignores offsets (`top`, `left`) | Option C: Element does not move at all | `day-10.md`, §1 | **Authored & Approved ✅** |
| `CSS-D10-S02-001` | `predict-output` | 2 | `position: relative` shifts visually but preserves space | Predicts visual shift while adjacent flow stays intact | `day-10.md`, §1 | Planned (R6) |
| `CSS-D10-S04-001` | `find-error` | 2 | `position: absolute` relative to nearest positioned ancestor | Identifies missing `position: relative` on parent container | `day-10.md`, §4 | Planned (R6) |
| `CSS-D10-S05-001` | `predict-output` | 2 | `z-index` stacking order on positioned elements | Predicts which overlapping card appears in front | `day-10.md`, §5 | Planned (R6) |
| `CSS-D11-S00-001` | `single-choice` | 2 | `:focus` outline vs. border box-sizing impact | Option B: Outline does not take layout space | `day-11.md`, §3 | **Authored & Approved ✅** |
| `CSS-D11-S04-001` | `predict-output` | 2 | `:nth-child(even)` & `:first-child` sibling selection | Predicts which table rows receive background color | `day-11.md`, §4, §5 | Planned (R6) |
| `CSS-D13-S02-001` | `predict-output` | 1 | Media query `@media (max-width: 600px)` breakpoint logic | Predicts single-column stack on 500px viewport | `day-13.md`, §2, §4 | Planned (R6) |
| `CSS-D14-S02-001` | `find-error` | 1 | `transition` placement in base rule vs `:hover` | Identifies sudden snap-back when transition is only on `:hover` | `day-14.md`, §1 | Planned (R6) |
| `CSS-D15-S01-001` | `find-error` | 1 | CSS variable double-hyphen (`--`) requirement | Option B: Variable must begin with `--` | `day-15.md`, §5 | **Authored & Approved ✅** |
| `CSS-D15-S02-001` | `code-completion` | 1 | `var(--name)` value retrieval from `:root` | Normalized string: `var(--brand-color)` | `day-15.md`, §3 | **Authored & Approved ✅** |

### Section 7: Practical Coding Challenges (3 Challenges, 15 Marks)
| Question ID | Type | Marks | Practical Tasks & Rubric Focus | Expected Practical Evaluation Rubric Criteria | Source Traceability | Current Status |
|---|---|---|---|---|---|---|
| `HTML-D04-S01-001` | `practical` | 5 | Semantic HTML Contact Form | 1. Proper `<form>` wrapping (1m)<br>2. Text input with connected `<label for="...">` (1m)<br>3. Email input with `type="email"` & placeholder (1m)<br>4. Required attribute applied correctly (1m)<br>5. Valid `<button type="submit">` (1m) | `day-04.md`, §1, §2, §3, §5, §7 | **Authored & Approved ✅** |
| `CSS-D12-S02-001` | `practical` | 5 | CSS Grid Responsive Gallery Container | 1. `display: grid` applied to container (2m)<br>2. `grid-template-columns: 1fr 1fr 1fr` equal columns (2m)<br>3. `gap: 16px` between items (1m) | `day-12.md`, §2, §3, §4 | **Authored & Approved ✅** |
| `CSS-D09-S01-001` | `practical` | 5 | Flexbox Navigation Bar with Space Distribution | 1. Nav container uses `display: flex` (1m)<br>2. Main axis alignment using `justify-content: space-between` (2m)<br>3. Vertical centering with `align-items: center` (1m)<br>4. Spacing between links with `gap` (1m) | `day-09.md`, §2, §4, §5, §6, §7 | Planned (R6) |

---

## 4. Reconciled Examination Timing Model

### 4.1 Component Breakdown
To eliminate past ambiguity, the timing model distinguishes between **Active Solving Time**, **Section Orientation Buffer**, and the **Final Review Buffer**:

1. **Active Solving Time (86.25 minutes):**
   - **16 Easy Questions @ 45s (0.75 min):** 12.0 min
   - **24 Medium Questions @ 75s (1.25 min):** 30.0 min
   - **11 Hard Analytical Questions @ 105s (1.75 min):** 19.25 min
   - **3 Practical Challenges @ ~8.3 min:** 25.0 min (8 min + 8 min + 9 min)
   - **Subtotal:** 86.25 minutes (~86 minutes).
2. **Section Orientation & Reading Buffer (14 minutes):**
   - Candidate reading section instructions & transitioning between sections: 1 min per section × 7 sections = 7 minutes.
   - Per-section checking before moving forward: 1 min per section × 7 sections = 7 minutes.
3. **Final Global Review Buffer (9.75 minutes):**
   - Candidate reviewing flagged/marked-for-review questions across the whole paper and confirming submission: ~10 minutes.
4. **Total Examination Allocated Time:**
   - 86.25 min (active solving) + 14.0 min (section transitions) + 9.75 min (final review) = **110.0 minutes**.

### 4.2 Section-by-Section Reconciled Time Allocation Table
```
┌────────┬──────────────────────────────────┬─────┬──────────────┬────────────────┬────────────────────────┐
│ Sec #  │ Section Title                    │ Qs  │ Marks        │ Active Solving │ Recommended Section    │
│        │                                  │     │              │ Time           │ Pacing Target          │
├────────┼──────────────────────────────────┼─────┼──────────────┼────────────────┼────────────────────────┤
│ Sec 1  │ HTML Fundamentals                │  8  │   13 Marks   │    8.5 min     │         11 min         │
│ Sec 2  │ HTML Semantics & Forms           │  8  │   14 Marks   │    9.0 min     │         12 min         │
│ Sec 3  │ CSS Foundations & Selectors      │  7  │   11 Marks   │    7.75 min    │         10 min         │
│ Sec 4  │ Box Model & Display Mechanics    │  8  │   14 Marks   │   10.0 min     │         13 min         │
│ Sec 5  │ CSS Layout Systems (Flex & Grid) │ 10  │   18 Marks   │   13.0 min     │         17 min         │
│ Sec 6  │ Positioning, Pseudo-Classes, Mod │ 10  │   15 Marks   │   13.0 min     │         17 min         │
│ Sec 7  │ Practical Coding Challenges      │  3  │   15 Marks   │   25.0 min     │         25 min         │
├────────┼──────────────────────────────────┼─────┼──────────────┼────────────────┼────────────────────────┤
│ Buffer │ Final Global Review & Submission │  —  │    —         │      —         │          5 min         │
├────────┼──────────────────────────────────┼─────┼──────────────┼────────────────┼────────────────────────┤
│ TOTALS │ 7 Dynamic Sections               │ 54  │  100 Marks   │  ~86.25 min    │        110 min         │
└────────┴──────────────────────────────────┴─────┴──────────────┴────────────────┴────────────────────────┘
```
