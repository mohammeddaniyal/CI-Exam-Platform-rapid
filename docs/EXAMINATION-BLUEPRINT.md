# Code Impact Exam — Examination Blueprint
**Authoritative Architectural Blueprint: Reconciled Timing, Question Taxonomy & 100-Mark Specification**

---

## 1. Executive Summary & Brand Compliance

This document establishes the master architectural blueprint for the **Code Impact Exam** platform. It provides the definitive examination structure, question taxonomy, section distribution, timing model, and deterministic scoring rules for assessing frontend engineering candidates across HTML (Days 00–04) and CSS (Days 05–15).

> **Brand Rule:** The official brand is strictly **Code Impact**. The phrase "Code Impact Academy" must never appear in examinations, questions, rubrics, UI, or generated performance reports.

---

## 2. Reconciled Examination Structure: One Comprehensive Examination

### 2.1 Confirmation of Core Parameters
- **Paper Format:** One unified examination organized into **7 dynamically managed sections**.
- **Navigation:** Free, bidirectional candidate navigation across all questions and sections until submission.
- **Total Questions:** Exactly **54 questions**.
- **Total Marks:** Exactly **100 marks** (100.0% clean scale).
- **Allocated Examination Duration:** Exactly **110 minutes** (1 Hour 50 Minutes).
- **Practical Challenges:** Exactly **3 challenges** (5 marks each = 15 marks), manually evaluated by instructors via predefined rubrics inside a sandboxed live preview.

---

## 3. Reconciled Timing Model

The examination timing model has been mathematically reconciled to eliminate ambiguity between item-level solving times, section-level pacing targets, and candidate review buffers.

### 3.1 Two Explicit Timing Metrics
1. **Raw Active Solving Time (86.25 minutes):** The time a prepared candidate actively spends reading, analyzing, calculating, or typing code for each question.
   - **16 Easy Questions (Recall & Basic Syntax):** 45 seconds (0.75 min) each = **12.0 minutes**.
   - **24 Medium Questions (Predict Output, Box Model Math, Matching):** 75 seconds (1.25 min) each = **30.0 minutes**.
   - **11 Hard Analytical Questions (Cascade Debugging, Multi-Axis Flexbox):** 105 seconds (1.75 min) each = **19.25 minutes**.
   - **3 Practical Challenges (Dual Code Editors & Live Preview):** 8 min (Form) + 8 min (Grid) + 9 min (Flexbox) = **25.0 minutes**.
   - **Active Solving Subtotal:** **86.25 minutes (~86 minutes)**.
2. **Reading, Orientation & Review Buffers (23.75 minutes):**
   - **Section Orientation & Reading Buffer:** Reading section-specific instructions and transitioning between sections: ~1 minute per section × 7 sections = **7.0 minutes**.
   - **Section Internal Verification:** Quick review of answered questions before navigating to next section: ~1 minute per section × 7 sections = **7.0 minutes**.
   - **Final Global Review & Confirmation Buffer:** Revisiting flagged items across the entire paper and confirming final submission = **9.75 minutes (~10 minutes)**.
   - **Buffer Subtotal:** **23.75 minutes (~24 minutes)**.
3. **Total Examination Allocated Time:**
   - $86.25 \text{ min (Active Solving)} + 23.75 \text{ min (Buffer)} = \mathbf{110.0 \text{ minutes}}$.

### 3.2 Reconciled Section Pacing & Timing Table

```
┌────────┬──────────────────────────────────┬─────┬───────────┬────────────────┬────────────────────────┐
│ Sec #  │ Section Title                    │ Qs  │ Marks     │ Active Solving │ Recommended Section    │
│        │                                  │     │           │ Time           │ Pacing Target          │
├────────┼──────────────────────────────────┼─────┼───────────┼────────────────┼────────────────────────┤
│ Sec 1  │ HTML Fundamentals                │  8  │ 13 Marks  │    8.5 min     │         11 min         │
│ Sec 2  │ HTML Semantics & Forms           │  8  │ 14 Marks  │    9.0 min     │         12 min         │
│ Sec 3  │ CSS Foundations & Selectors      │  7  │ 11 Marks  │    7.75 min    │         10 min         │
│ Sec 4  │ Box Model & Display Mechanics    │  8  │ 14 Marks  │   10.0 min     │         13 min         │
│ Sec 5  │ CSS Layout Systems (Flex & Grid) │ 10  │ 18 Marks  │   13.0 min     │         17 min         │
│ Sec 6  │ Positioning, Pseudo-Classes, Mod │ 10  │ 15 Marks  │   13.0 min     │         17 min         │
│ Sec 7  │ Practical Coding Challenges      │  3  │ 15 Marks  │   25.0 min     │         25 min         │
├────────┼──────────────────────────────────┼─────┼───────────┼────────────────┼────────────────────────┤
│ Buffer │ Final Global Review & Submit     │  —  │    —      │      —         │          5 min         │
├────────┼──────────────────────────────────┼─────┼───────────┼────────────────┼────────────────────────┤
│ TOTALS │ 7 Dynamic Sections               │ 54  │ 100 Marks │  ~86.25 min    │        110 min         │
└────────┴──────────────────────────────────┴─────┴───────────┴────────────────┴────────────────────────┘
```

- **Pacing Guidance:** During the exam, the UI displays the section pacing target to assist candidate time management without enforcing restrictive per-section locks. Candidates maintain complete freedom to navigate between sections.

---

## 4. Question Taxonomy & Interactive Types

The examination engine standardizes on **8 supported question types**: 7 existing verified types plus 1 newly approved type (`ordering`).

### 4.1 Taxonomy Matrix

| # | Type Identifier | Status | Scoring Model | Pedagogical Assessment Purpose |
|---|---|---|---|---|
| 1 | `single-choice` | **Preserved ✅** | Exact match (binary 1/0) | Fast, targeted recall of definitions, attribute roles, and syntax rules. |
| 2 | `multi-select` | **Preserved ✅** | All-or-nothing (full marks or 0) | Comprehensive property sets, element classification (e.g., inline vs block tags). |
| 3 | `predict-output` | **Preserved ✅** | Exact match (binary 1/0) | Reading code snippets, visual outcome deduction, specificity conflicts, cascade prediction. |
| 4 | `find-error` | **Preserved ✅** | Exact match (binary 1/0) | Diagnostic debugging: invalid nesting, missing semicolons, improper attribute binding. |
| 5 | `code-completion` | **Preserved ✅** | Normalized string match | Active recall of exact property names, syntax tokens, and attribute values without hints. |
| 6 | `matching` | **Preserved ✅** | Proportional (`k/N × marks`) | Relational mapping: pairing properties to axes, tags to semantic roles, units to categories. |
| 7 | `practical` | **Preserved ✅** | Manual criteria rubric | Full coding implementation in dual HTML/CSS editors with live sandboxed preview. |
| 8 | `ordering` | **Approved Type ✅** | Exact sequence (all-or-nothing) | **Procedural sequence assessment:** cascade specificity rank, HTML skeleton order, box model layers. |

### 4.2 Visual Assessment Stimuli vs. Question Data Types
- **Visual Stimuli (Diagrams & Wireframes):** Essential for assessing the CSS Box Model, Flexbox axes, and responsive layout wireframes. These are integrated as visual **stimuli** (SVG vector illustrations, code wireframes, or formatted markdown diagrams) within existing question types (`predict-output`, `single-choice`, and `find-error`) rather than creating a redundant `image-identification` question type.
- **Drag-and-Drop Matching:** Maintained as a UI presentation enhancement for `matching`. The underlying data schema remains `Record<string, string>`.
- **Drag-and-Drop Ordering:** Standardized as a dedicated question data type (`ordering`) because the underlying canonical and student answers represent an ordered sequence (`string[]`).

---

## 5. Question Bank Status & Authoring Roadmap

To ensure transparent curriculum coverage:
- **Currently Authored & Approved (20 Questions):** 20 verified questions reside in `src/data/sample-questions.ts`, covered by automated unit tests.
- **Planned for Milestone R6 Authoring (34 Questions):** 34 planned questions are specified in `CURRICULUM-COVERAGE.md §3` with complete Question IDs, types, sections, marks, target concepts, expected answers, and source notes references.
- **Curriculum Integrity:** Full 112-concept coverage will be achieved upon authoring and approving the 34 planned questions during Milestone R6.

---

## 6. Section Specifications & Question Distribution

### Section 1: HTML Fundamentals (8 Questions, 13 Marks)
- **Concepts:** Web roles, tags vs elements, attributes, `<!DOCTYPE html>`, document skeleton (`<html>`, `<head>`, `<body>`, `<title>`, `<meta charset>`), headings hierarchy (`<h1>`–`<h6>`), nesting rules, links (`<a>`, `href`, relative paths), images (`<img>`, `src`, `alt`), lists (`<ul>`, `<ol>`, `<li>`).
- **Composition:** 4 Easy, 3 Medium, 1 Hard (Active solving: ~8.5 min | Pacing target: 11 min)
- **Questions:**
  - `HTML-D00-S08-001` (find-error, 2m, Med) — Planned (R6)
  - `HTML-D00-S13-001` (matching, 3m, Med) — Planned (R6)
  - `HTML-D01-S02-001` (single-choice, 1m, Easy) — **Approved ✅**
  - `HTML-D01-S08-001` (single-choice, 2m, Med) — **Approved ✅**
  - `HTML-D01-S10-001` (ordering, 2m, Hard) — Planned (R6)
  - `HTML-D02-S01-001` (code-completion, 1m, Easy) — Planned (R6)
  - `HTML-D02-S03-001` (multi-select, 2m, Easy) — **Approved ✅**
  - `HTML-D02-S05-001` (predict-output, 1m, Easy) — Planned (R6)

### Section 2: HTML Semantics & Forms (8 Questions, 14 Marks)
- **Concepts:** Landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`, `<div>`), link vs button distinction, `<form>`, `<label>` (`for`/`id` binding), inputs (`text`, `email`), `id` vs `name`, `placeholder`, `required`, `<textarea>`, `<fieldset>`, `<legend>`, `<button type="submit">`.
- **Composition:** 3 Easy, 4 Medium, 1 Hard (Active solving: ~9.0 min | Pacing target: 12 min)
- **Questions:**
  - `HTML-D03-S01-001` (matching, 4m, Med) — **Approved ✅**
  - `HTML-D03-S07-001` (single-choice, 1m, Easy) — Planned (R6)
  - `HTML-D03-S08-001` (single-choice, 1m, Easy) — **Approved ✅**
  - `HTML-D04-S02-001` (find-error, 2m, Med) — **Approved ✅**
  - `HTML-D04-S04-001` (single-choice, 1m, Med) — Planned (R6)
  - `HTML-D04-S05-001` (multi-select, 2m, Med) — Planned (R6)
  - `HTML-D04-S06-001` (find-error, 1m, Easy) — Planned (R6)
  - `HTML-D04-S09-001` (code-completion, 2m, Hard) — **Approved ✅**

### Section 3: CSS Foundations & Selectors (7 Questions, 11 Marks)
- **Concepts:** CSS syntax, 3 ways to apply CSS (external `<link>`, `<style>`, inline `style`), element vs class (`.`) vs ID (`#`) selectors, fundamental properties (`color`, `background-color`, `font-size`, `font-weight`, `text-align`, `width`, `height`, `border` shorthand).
- **Composition:** 3 Easy, 3 Medium, 1 Hard (Active solving: ~7.75 min | Pacing target: 10 min)
- **Questions:**
  - `CSS-D05-S01-001` (find-error, 2m, Med) — Planned (R6)
  - `CSS-D05-S02-001` (matching, 3m, Med) — Planned (R6)
  - `CSS-D05-S03-001` (single-choice, 1m, Easy) — **Approved ✅**
  - `CSS-D05-S04-001` (code-completion, 1m, Easy) — Planned (R6)
  - `CSS-D05-S04-002` (predict-output, 1m, Easy) — Planned (R6)
  - `CSS-D05-R01-001` (single-choice, 1m, Easy) — Planned (R6)
  - `CSS-D05-R05-001` (predict-output, 2m, Hard) — Planned (R6)

### Section 4: Box Model & Display Mechanics (8 Questions, 14 Marks)
- **Concepts:** 4 box model layers (Content, Padding, Border, Margin), `border-radius` (px, %, 50% circle, individual corners), padding vs margin distinction, TRBL clockwise shorthands, block vs inline behaviors, `display: block / inline / inline-block`, normal flow, `<br>` anti-pattern.
- **Composition:** 2 Easy, 4 Medium, 2 Hard (Active solving: ~10.0 min | Pacing target: 13 min)
- **Questions:**
  - `CSS-D06-S01-001` (ordering, 2m, Med) — Planned (R6)
  - `CSS-D06-S03-001` (predict-output, 2m, Med) — **Approved ✅**
  - `CSS-D06-S05-001` (single-choice, 1m, Easy) — **Approved ✅**
  - `CSS-D06-S03-002` (predict-output, 2m, Hard) — Planned (R6)
  - `CSS-D06-S02-001` (code-completion, 2m, Med) — Planned (R6)
  - `CSS-D07-S04-001` (multi-select, 2m, Med) — **Approved ✅**
  - `CSS-D07-S05-001` (predict-output, 2m, Hard) — Planned (R6)
  - `CSS-D07-S06-001` (single-choice, 1m, Easy) — Planned (R6)

### Section 5: CSS Layout Systems (10 Questions, 18 Marks)
- **Concepts:** CSS Cascade & source order, specificity hierarchy (`element < class < ID`), inheritance rules, Flexbox container/items, main vs cross axis, `justify-content` (6 values), `align-items` (3 values), `gap`, `flex-wrap`, CSS Grid 2D model, `grid-template-columns`, `fr` unit, Flexbox vs Grid use cases.
- **Composition:** 2 Easy, 5 Medium, 3 Hard (Active solving: ~13.0 min | Pacing target: 17 min)
- **Questions:**
  - `CSS-D08-S03-001` (predict-output, 1m, Easy) — Planned (R6)
  - `CSS-D08-S04-001` (ordering, 2m, Hard) — Planned (R6)
  - `CSS-D08-S05-001` (predict-output, 2m, Med) — **Approved ✅**
  - `CSS-D08-S08-001` (multi-select, 2m, Med) — **Approved ✅**
  - `CSS-D09-S02-001` (code-completion, 1m, Easy) — Planned (R6)
  - `CSS-D09-S04-001` (single-choice, 2m, Med) — **Approved ✅**
  - `CSS-D09-S04-002` (predict-output, 2m, Hard) — Planned (R6)
  - `CSS-D09-S05-001` (matching, 3m, Med) — Planned (R6)
  - `CSS-D12-S01-001` (predict-output, 2m, Hard) — Planned (R6)
  - `CSS-D12-S04-001` (single-choice, 1m, Easy) — Planned (R6)

### Section 6: Positioning, Pseudo-Classes & Modern CSS (10 Questions, 15 Marks)
- **Concepts:** `position: static / relative / fixed / sticky / absolute`, `z-index`, offset coordinates, pseudo-classes (`:hover`, `:active`, `:focus`), border vs outline, `:first-child`, `:nth-child`, `@media` queries, `max-width`, viewport meta, transitions (`duration`, `:hover` placement), transforms (`scale`, `translateX`, `rotate`), CSS variables (`--`, `:root`, `var()`).
- **Composition:** 2 Easy, 5 Medium, 3 Hard (Active solving: ~13.0 min | Pacing target: 17 min)
- **Questions:**
  - `CSS-D10-S01-001` (predict-output, 2m, Med) — **Approved ✅**
  - `CSS-D10-S02-001` (predict-output, 2m, Hard) — Planned (R6)
  - `CSS-D10-S04-001` (find-error, 2m, Hard) — Planned (R6)
  - `CSS-D10-S05-001` (predict-output, 2m, Hard) — Planned (R6)
  - `CSS-D11-S00-001` (single-choice, 2m, Med) — **Approved ✅**
  - `CSS-D11-S04-001` (predict-output, 2m, Med) — Planned (R6)
  - `CSS-D13-S02-001` (predict-output, 1m, Easy) — Planned (R6)
  - `CSS-D14-S02-001` (find-error, 1m, Med) — Planned (R6)
  - `CSS-D15-S01-001` (find-error, 1m, Easy) — **Approved ✅**
  - `CSS-D15-S02-001` (code-completion, 1m, Easy) — **Approved ✅**

### Section 7: Practical Coding Challenges (3 Challenges, 15 Marks)
- **Challenge 1: Accessible Semantic Contact Form (`HTML-D04-S01-001`, 5 Marks, ~8 min)** — **Approved ✅**
  - *Rubric:* Proper form wrapping (1m), Name input bound to label via `for`/`id` (1m), Email input with `type="email"` & placeholder (1m), Name field `required` (1m), Valid `<button type="submit">` (1m).
- **Challenge 2: Responsive CSS Grid Gallery Container (`CSS-D12-S02-001`, 5 Marks, ~8 min)** — **Approved ✅**
  - *Rubric:* Uses `display: grid` (2m), `grid-template-columns: 1fr 1fr 1fr` equal columns (2m), `gap: 16px` (1m).
- **Challenge 3: Responsive Flexbox Navigation Header (`CSS-D09-S01-001`, 5 Marks, ~9 min)** — Planned (R6)
  - *Rubric:* Nav container declares `display: flex` (1m), Main axis alignment with `justify-content: space-between` (2m), Cross axis centering with `align-items: center` (1m), Spacing between links with `gap` (1m).

---

## 7. Mathematical Reconciliation Checklist

- [x] **Exact question count:** $8 + 8 + 7 + 8 + 10 + 10 + 3 = \mathbf{54 \text{ Questions}}$.
- [x] **Exact marks sum:** $13 + 14 + 11 + 14 + 18 + 15 + 15 = \mathbf{100 \text{ Marks}}$.
- [x] **Section question counts sum to 54.**
- [x] **Section marks sum to 100.**
- [x] **Reconciled Timing:** 86.25 min (active answering) + 14.0 min (section transitions) + 9.75 min (final review) = **110 Minutes**.
- [x] **Section Pacing Targets:** $11 + 12 + 10 + 13 + 17 + 17 + 25 = 105 \text{ min} + 5 \text{ min final buffer} = \mathbf{110 \text{ Minutes}}$.
