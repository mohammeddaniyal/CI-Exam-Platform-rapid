# Code Impact Exam — Examination Blueprint
**Authoritative Architectural Blueprint: 60-Minute / 100-Mark Examination Specification**

---

## 1. Executive Summary & Brand Compliance

This document establishes the master architectural blueprint for the **Code Impact Exam** (`exam-html-css-foundations`). Designed specifically as the students' **first introductory frontend examination**, the paper totals **exactly 100 marks** across **35 active questions** in **60 minutes**:
- **Objective Sections (Sections 1–6):** **30 selected questions | 70 marks | ~35 minutes** (~31.4 min active beginner solving + ~3.6 min review buffer).
- **Practical Coding Section (Section 7):** **5 beginner concept-based coding challenges | 30 marks | ~25 minutes** (`5 + 6 + 6 + 6 + 7 = 30 marks`).

All **59 curated bank items** remain in `src/data/sample-questions.ts` (`status: 'approved'`), clearly partitioned via `src/data/exam-blueprint.ts` between the 35 active examination items, 21 reusable excluded objective items, and 3 replaced legacy practicals.

> **Brand Rule:** The official brand is strictly **Code Impact**. The phrase "Code Impact Academy" must never appear in examinations, questions, rubrics, UI, or generated performance reports.

---

## 2. Active 60-Minute / 100-Mark Examination Structure

### 2.1 Core Examination Parameters
- **Paper Format:** One unified examination organized into **7 dynamically managed sections** (`src/data/exam-blueprint.ts`).
- **Navigation:** Free, bidirectional candidate navigation across all questions and sections until submission.
- **Total Examination Duration:** **60 minutes** (`ACTIVE_EXAM_DURATION_MINUTES = 60`).
- **Objective Allocation (Sections 1–6):** **30 questions** | **70 marks** | **~35 minutes**.
- **Practical Allocation (Section 7):** **5 concept-based challenges** | **30 marks** | **~25 minutes**.
- **Grand Total:** **35 questions** | **100 marks** | **60 minutes**.
- **Reusable / Replaced Question Bank:** **21 unused objective questions** + **3 retired legacy practicals** (`HTML-D04-S01-001`, `CSS-D12-S02-001`, `CSS-D09-S01-001`) preserved in `SAMPLE_QUESTIONS` for backward compatibility and custom instructor quizzes.

---

## 3. Reconciled Timing & Marks Model

### 3.1 Section-Wise Breakdown (Sections 1–7)

```text
┌────────┬────────────────────────────────────────────┬─────┬──────────┬─────────────────┬─────────────────┐
│ Sec #  │ Section Title                              │ Qs  │ Marks    │ Active Solving  │ Paced Target    │
├────────┼────────────────────────────────────────────┼─────┼──────────┼─────────────────┼─────────────────┤
│ Sec 1  │ HTML Fundamentals                          │  5  │ 10 Marks │  315s (5.25m)   │     6.00 min    │
│ Sec 2  │ HTML Semantics & Forms                     │  4  │ 11 Marks │  270s (4.50m)   │     5.00 min    │
│ Sec 3  │ CSS Foundations & Selectors                │  4  │ 10 Marks │  240s (4.00m)   │     4.50 min    │
│ Sec 4  │ Box Model & Display Mechanics              │  5  │ 13 Marks │  330s (5.50m)   │     6.25 min    │
│ Sec 5  │ CSS Layout Systems (Flex & Grid)           │  6  │ 13 Marks │  355s (5.92m)   │     6.50 min    │
│ Sec 6  │ Positioning, Pseudo-Classes & Modern CSS   │  6  │ 13 Marks │  375s (6.25m)   │     6.75 min    │
├────────┼────────────────────────────────────────────┼─────┼──────────┼─────────────────┼─────────────────┤
│ Obj    │ Objective Subtotal (Sections 1–6)          │ 30  │ 70 Marks │ 1,885s (31.42m) │    35.00 min    │
│ Sec 7  │ Practical Coding Challenges                │  5  │ 30 Marks │ 1,500s (25.00m) │    25.00 min    │
├────────┼────────────────────────────────────────────┼─────┼──────────┼─────────────────┼─────────────────┤
│ TOTALS │ Complete Examination                       │ 35  │ 100 Marks│ 3,385s (56.42m) │    60.00 min    │
└────────┴────────────────────────────────────────────┴─────┴──────────┴─────────────────┴─────────────────┘
```

- **Objective Buffer:** $31.42 \text{ min active} + ~3.58 \text{ min transition & review} = 35.0 \text{ minutes}$.
- **Domain Distribution (Full 100-Mark Paper):**
  - **HTML (Days 00–04):** 9 objective (21m) + 2 practical (11m) = **11 questions | 32 Marks (32.0%)**.
  - **CSS (Days 05–15):** 21 objective (49m) + 3 practical (19m) = **24 questions | 68 Marks (68.0%)**.

---

## 4. Question Taxonomy

### 4.1 Objective Types (30 Questions | 70 Marks)

| # | Question Type | Scoring Model | Count | Marks | Pedagogical Role |
|---|---|---|:---:|:---:|---|
| 1 | `predict-output` | Exact match | **10** | 25 | Tracing output: `text-align`, `border-radius`, TRBL shorthand, `inline` sizing, specificity, `flex-direction`, `fr`, `relative`, `:nth-child`, media queries. |
| 2 | `single-choice` | Exact match | **6** | 8 | Conceptual discrimination: `<!DOCTYPE html>`, `<h1>` hierarchy, `<a>` vs `<button>`, selectors, Flexbox axes, Flexbox vs Grid. |
| 3 | `find-error` | Exact match | **5** | 13 | Debugging syntax & layout rules: nesting, `for`/`id`, semicolon, `absolute` ancestor, `transition` base rule. |
| 4 | `multi-select` | All-or-nothing | **3** | 6 | Set classification: `<img>` attributes, block element behaviors, CSS inheritance. |
| 5 | `code-completion` | Normalized string | **2** | 5 | Active recall: `<legend>` inside `<fieldset>` and `var(--brand-color)`. |
| 6 | `matching` | Proportional (`k/N`) | **2** | 7 | Relational mapping: semantic HTML landmarks and CSS integration methods. |
| 7 | `ordering` | Exact sequence | **2** | 6 | Structural ordering: HTML5 document skeleton and 4 Box Model layers. |
| **Obj** | **Objective Total** | **Deterministic** | **30** | **70** | **Complete conceptual & analytical coverage** |

### 4.2 Practical Coding Challenges (5 Challenges | 30 Marks | 25 Minutes)

Each practical provides explicit HTML and CSS starter code (`starterHtml` and `starterCss`) inside dual editor tabs with isolated live Browser Preview, clear steps, explicit constraints, and predefined rubric criteria supporting partial credit:

| # | ID | Topic & Concept | Source (`notes/`) | Diff | Marks | Est. Time |
|---|---|---|---|:---:|:---:|:---:|
| 1 | `HTML-D02-S04-001` | Course Resource Links List (`<ul>`, `<li>`, `<a href>`) | `day-02.md` §4 | easy | **5** | 4 min (240s) |
| 2 | `HTML-D04-S02-002` | Accessible Email Input (`<label for>`, `<input id required>`, `<button type="submit">`) | `day-04.md` §2 | medium | **6** | 5 min (300s) |
| 3 | `CSS-D06-S03-003` | Notice Card Box Model (`padding`, `border`, `border-radius`, `margin`) | `day-06-css-box-model.md` §5 | medium | **6** | 5 min (300s) |
| 4 | `CSS-D09-S04-003` | Centering Buttons with Flexbox (`display: flex`, `justify-content`, `align-items`, `gap`) | `day-09.md` §9 | medium | **6** | 5 min (300s) |
| 5 | `CSS-D12-S02-002` | Two-Column Grid Layout (`display: grid`, `grid-template-columns: 2fr 1fr`, `gap`) | `day-12.md` Main & Sidebar | medium | **7** | 6 min (360s) |
| **Sum** | **5 Practical Challenges** | **Manual Instructor Rubric (Partial Credit Supported)** | **Days 02, 04, 06, 09, 12** | **—** | **30** | **25 min (1,500s)** |

---

## 5. Section Specifications & Complete Question Roster

### Section 1: HTML Fundamentals — 5 Qs | 10 Marks | 315s active (6.0 min paced)
- `HTML-D00-S08-001` (`find-error`, med, **2m**, 60s)
- `HTML-D01-S02-001` (`single-choice`, easy, **1m**, 45s)
- `HTML-D01-S08-001` (`single-choice`, med, **2m**, 60s)
- `HTML-D01-S10-001` (`ordering`, hard, **3m**, 90s)
- `HTML-D02-S03-001` (`multi-select`, easy, **2m**, 60s)

### Section 2: HTML Semantics & Forms — 4 Qs | 11 Marks | 270s active (5.0 min paced)
- `HTML-D03-S01-001` (`matching`, med, **4m**, 90s)
- `HTML-D03-S08-001` (`single-choice`, easy, **1m**, 45s)
- `HTML-D04-S02-001` (`find-error`, med, **3m**, 75s)
- `HTML-D04-S09-001` (`code-completion`, med, **3m**, 60s)

### Section 3: CSS Foundations & Selectors — 4 Qs | 10 Marks | 240s active (4.5 min paced)
- `CSS-D05-S01-001` (`find-error`, med, **3m**, 60s)
- `CSS-D05-S02-001` (`matching`, med, **3m**, 75s)
- `CSS-D05-S03-001` (`single-choice`, easy, **1m**, 45s)
- `CSS-D05-R05-001` (`predict-output`, med, **3m**, 60s)

### Section 4: Box Model & Display Mechanics — 5 Qs | 13 Marks | 330s active (6.25 min paced)
- `CSS-D06-S01-001` (`ordering`, med, **3m**, 75s)
- `CSS-D06-S03-001` (`predict-output`, med, **2m**, 50s)
- `CSS-D06-S03-002` (`predict-output`, med, **3m**, 60s)
- `CSS-D07-S04-001` (`multi-select`, med, **2m**, 70s)
- `CSS-D07-S05-001` (`predict-output`, hard, **3m**, 75s)

### Section 5: CSS Layout Systems (Flex & Grid) — 6 Qs | 13 Marks | 355s active (6.5 min paced)
- `CSS-D08-S05-001` (`predict-output`, med, **2m**, 60s)
- `CSS-D08-S08-001` (`multi-select`, med, **2m**, 60s)
- `CSS-D09-S04-001` (`single-choice`, med, **2m**, 50s)
- `CSS-D09-S04-002` (`predict-output`, med, **3m**, 65s)
- `CSS-D12-S01-001` (`predict-output`, med, **3m**, 75s)
- `CSS-D12-S04-001` (`single-choice`, easy, **1m**, 45s)

### Section 6: Positioning, Pseudo-Classes & Modern Features — 6 Qs | 13 Marks | 375s active (6.75 min paced)
- `CSS-D10-S02-001` (`predict-output`, med, **2m**, 60s)
- `CSS-D10-S04-001` (`find-error`, med, **3m**, 75s)
- `CSS-D11-S04-001` (`predict-output`, med, **3m**, 70s)
- `CSS-D13-S02-001` (`predict-output`, easy, **1m**, 50s)
- `CSS-D14-S02-001` (`find-error`, med, **2m**, 60s)
- `CSS-D15-S02-001` (`code-completion`, med, **2m**, 60s)

### Section 7: Practical Coding Challenges — 5 Challenges | 30 Marks | 1,500s (25.0 min)
1. `HTML-D02-S04-001` — **5 Marks** (4 min): Unordered list (`<ul>`, `<li>`) of two `<a href>` resource links (`html.html`, `css.html`).
   - *Rubric:* `<ul>` wrapper (1m), Two `<li>` items (2m), Accurate `href` links & text (2m).
2. `HTML-D04-S02-002` — **6 Marks** (5 min): Accessible email input & submit button inside `.newsletter-form`.
   - *Rubric:* `<label for="student-email">` bound to `<input id="student-email">` (2m), `type="email"`, `placeholder="Enter email"`, `required` (2m), `<button type="submit">Subscribe</button>` (2m).
3. `CSS-D06-S03-003` — **6 Marks** (5 min): Box Model card spacing (`padding`, `border`, `border-radius`, `margin`) on `.notice-card`.
   - *Rubric:* `padding: 20px` (2m), `border: 2px solid black` (2m), `border-radius: 12px` (1m), `margin: 16px` (1m).
4. `CSS-D09-S04-003` — **6 Marks** (5 min): Flexbox horizontal + vertical centering with `gap` on `.action-bar`.
   - *Rubric:* `display: flex` (2m), `justify-content: center` + `align-items: center` (2m), `gap: 16px` (2m).
5. `CSS-D12-S02-002` — **7 Marks** (6 min): Two-column CSS Grid (`2fr 1fr`) with `gap: 16px` on `.layout`.
   - *Rubric:* `display: grid` (2m), `grid-template-columns: 2fr 1fr` (3m), `gap: 16px` (2m).

### Reusable / Replaced Question Bank (24 Non-Active Items)
- **21 Unused Objective Items:** Retained `approved` in `SAMPLE_QUESTIONS` via `UNUSED_QUESTION_BANK_ITEMS`.
- **3 Replaced Legacy Practicals:** `HTML-D04-S01-001` (too broad full form), `CSS-D09-S01-001` (violated beginner "no complete navbar" boundary), and `CSS-D12-S02-001` (no starter HTML tab scaffolding).

---

## 6. Mathematical Reconciliation Checklist

- [x] **Active question count:** $5 + 4 + 4 + 5 + 6 + 6 + 5 = \mathbf{35 \text{ Questions}}$ ($30$ objective $+ 5$ practical) + **24 bank/retired items** = **59 total bank items**.
- [x] **Exact Objective Marks:** $10 + 11 + 10 + 13 + 13 + 13 = \mathbf{70 \text{ Marks}}$.
- [x] **Exact Practical Marks:** $5 + 6 + 6 + 6 + 7 = \mathbf{30 \text{ Marks}}$.
- [x] **Grand Total Marks:** $70 + 30 = \mathbf{100 \text{ Marks}}$.
- [x] **Total Timing Budget:** $35.0 \text{ min (Objective)} + 25.0 \text{ min (Practical)} = \mathbf{60.0 \text{ Minutes}}$.
