# Code Impact Exam — Complete Curriculum Coverage Matrix & Question Bank Status

**Authoritative Curriculum Audit & Traceability Matrix: Days 00 to 15**

---

## 1. Executive Summary & Source Notes Resolution

- **Filesystem Verification:** The authoritative teaching materials reside exclusively in `notes/` in the workspace root (**18 markdown files**: `day-00.md` through `day-15.md`, plus Day 5 CSS reference and Day 6 split notes).
- **Validator Verification:** `src/lib/curriculum/curriculum-validator.ts` resolves source files directly against `notes/`.
- **Brand Compliance:** Brand is strictly **Code Impact** (never "Code Impact Academy").
- **Scope Boundary:** HTML (Days 00–04) and Modern CSS (Days 05–15). JavaScript (`day-00.md` §5) is excluded per Decision 002.

### 1.2 Active 100-Mark Exam vs. Bank Partition (59 Total Questions)
Following both the 60-minute objective reduction and the beginner practical redesign:
- **Active Objective Sections (Sections 1–6):** **30 questions | 70 marks | ~35 minutes**.
- **Active Practical Coding Section (Section 7):** **5 concept-based challenges | 30 marks | ~25 minutes**.
- **Grand Total Active Exam:** **35 questions | 100 marks | 60 minutes**.
- **Unused / Replaced Bank Items:** **21 unused objective items** + **3 replaced legacy practicals** (`HTML-D04-S01-001`, `CSS-D09-S01-001`, `CSS-D12-S02-001`) retained in `SAMPLE_QUESTIONS` (`status: 'approved'`) for backward compatibility and custom instructor quizzes.

---

## 2. Syllabus Coverage Audit (`notes/` vs. Active Exam)

Status legend:
- **Active Objective** — Included in the 30-question objective paper (70 marks).
- **Active Practical** — Assessed hands-on in one of the 5 beginner practical challenges (30 marks).
- **Unused Bank Only** — Exists in `SAMPLE_QUESTIONS` (`approved`) but excluded from `exam-html-css-foundations`.
- **Omitted / Gap** — Intentionally left out of the first exam to maintain beginner 60-minute focus.

### 2.1 HTML Domain Coverage (Days 00 – 04)

| Concept Name | Source File & Section | Active Exam Status | Active / Bank Question ID | Notes & Pedagogical Rationale |
|---|---|---|---|---|
| Web roles (HTML / CSS / JS / Browser) | `day-00.md`, §1–§6, §13 | **Unused Bank Only** | `HTML-D00-S13-001` | Introductory vocabulary trimmed; JS excluded per Decision 002. |
| Tags vs. Elements & Proper Nesting | `day-00.md`, §8–§12 | **Active Objective** | `HTML-D00-S08-001` (2m) | Diagnostic `find-error` on nested closing tags. |
| `<!DOCTYPE html>` declaration | `day-01.md`, §2 | **Active Objective** | `HTML-D01-S02-001` (1m) | Core HTML5 document standard. |
| HTML5 Skeleton (`<!DOCTYPE>`, `<html>`, `<head>`, `<meta>`, `<title>`, `<body>`) | `day-01.md`, §1, §3–§7 | **Active Objective** | `HTML-D01-S10-001` (3m) | Top-to-bottom structural ordering. |
| Headings hierarchy (`<h1>`–`<h6>`) | `day-01.md`, §8 | **Active Objective** | `HTML-D01-S08-001` (2m) | Semantic importance vs. sizing. |
| Hyperlinks (`<a>`, `href`) & Unordered lists (`<ul>`, `<li>`) | `day-02.md`, §1, §4 | **Active Practical** | **`HTML-D02-S04-001` (5m)** | **Practical Challenge 1** closes Day 2 list & link coverage gap (`D02-S01-001` / `D02-S05-001` in unused bank). |
| Relative file paths (`folder/page.html`) | `day-02.md`, §2 | **Practical (Partial)** | `HTML-D02-S04-001` (5m) | Same-folder relative links (`html.html`, `css.html`) practiced; subfolder paths omitted. |
| Images (`<img>`, `src`, `alt`) | `day-02.md`, §3 | **Active Objective** | `HTML-D02-S03-001` (2m) | Essential attributes multi-select. |
| Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<footer>`) | `day-03.md`, §1–§4, §6 | **Active Objective** | `HTML-D03-S01-001` (4m) | 4-part landmark matching (`<article>` not in `day-03.md`). |
| Link `<a>` vs `<button>` distinction | `day-03.md`, §8 | **Active Objective** | `HTML-D03-S08-001` (1m) | Navigation vs. action role distinction. |
| `<label for>` and `<input id>` binding | `day-04.md`, §2 | **Active Objective + Practical** | `HTML-D04-S02-001` (3m) & **`HTML-D04-S02-002` (6m)** | Audited diagnostically in MCQ + built hands-on in **Practical Challenge 2**. |
| `<form>`, `type="email"`, `placeholder`, `required`, `<button type="submit">` | `day-04.md`, §1, §3, §5, §7 | **Active Practical** | **`HTML-D04-S02-002` (6m)** | Focused 1-field accessible form inside `.newsletter-form` (replaces oversized legacy `HTML-D04-S01-001`). |
| `<fieldset>` & `<legend>` | `day-04.md`, §8–§9 | **Active Objective** | `HTML-D04-S09-001` (3m) | Active code-completion recall. |
| `<textarea>`, `name`, `minlength`/`maxlength`, `pattern` | `day-04.md`, §4, §6, §10 | **Omitted / Bank** | `HTML-D04-S04-001`, `D04-S06-001` | Trimmed or designated non-memorized awareness in `day-04.md`. |

---

### 2.2 CSS Domain Coverage (Days 05 – 15)

| Concept Name | Source File & Section | Active Exam Status | Active / Bank Question ID | Notes & Pedagogical Rationale |
|---|---|---|---|---|
| CSS syntax (`property: value;`) | `day-05.md`, §1 | **Active Objective** | `CSS-D05-S01-001` (3m) | Missing semicolon bug trace. |
| 3 ways to apply CSS (inline, `<style>`, `<link>`) | `day-05.md`, §2 | **Active Objective** | `CSS-D05-S02-001` (3m) | Matching CSS inclusion mechanisms. |
| Element, Class (`.`), ID (`#`) selectors | `day-05.md`, §3 | **Active Objective** | `CSS-D05-S03-001` (1m) | Reusable class vs. specific ID selection. |
| Typography & `text-align` on block containers | `day-05.md`, §4 | **Active Objective** | `CSS-D05-R05-001` (3m) | Centering inline text inside a block box. |
| Reference lookup concepts (`font-family`, `line-height`, units) | `day-05-css-reference.md` | **Unused Bank Only** | `CSS-D05-R01-001` | Reference-only file per Decision 010. |
| Four Box Model layers | `day-06-css-box-model.md`, §1, §8 | **Active Objective** | `CSS-D06-S01-001` (3m) | Content $\rightarrow$ Padding $\rightarrow$ Border $\rightarrow$ Margin order. |
| `padding`, `border` shorthand, `border-radius`, `margin` | `day-06-css-box-model.md` §2–§5 & `day-06-border-radius.md` §1 | **Active Practical + Objective** | **`CSS-D06-S03-003` (6m)** & `CSS-D06-S03-002` (3m) | **Practical Challenge 3** directly tests `padding`, `border`, `border-radius`, and `margin` on `.notice-card`, closing the `border` shorthand gap. |
| `border-radius: 50%` circle geometry | `day-06-border-radius.md`, §3 | **Active Objective** | `CSS-D06-S03-001` (2m) | Square dimensions + `50%` prediction. |
| Block vs. Inline sizing & stacking | `day-07.md`, §2–§5 | **Active Objective** | `CSS-D07-S04-001` (2m), `CSS-D07-S05-001` (3m) | Block flow multi-select + inline width/height trap. |
| Specificity ranking & CSS inheritance | `day-08.md`, §5, §8 | **Active Objective** | `CSS-D08-S05-001` (2m), `CSS-D08-S08-001` (2m) | Multi-rule conflict trace & inherited property set. |
| Flexbox axes, `flex-direction`, `justify-content`, `align-items`, `gap` | `day-09.md`, §2–§7, §9 | **Active Objective + Practical** | `CSS-D09-S04-001` (2m), `D09-S04-002` (3m), **`CSS-D09-S04-003` (6m)** | **Practical Challenge 4** tests horizontal/vertical centering + `gap` on `.action-bar` (replaces oversized navbar `CSS-D09-S01-001`). |
| `position: relative` & `position: absolute` containing block | `day-10.md`, §1, §4 | **Active Objective** | `CSS-D10-S02-001` (2m), `CSS-D10-S04-001` (3m) | Offset behavior & missing `relative` ancestor bug. |
| `position: fixed`, `sticky`, `z-index` | `day-10.md`, §2, §3, §5 | **Omitted / Bank** | `CSS-D10-S05-001` | Deferred from this first exam to prevent positioning overload. |
| Structural pseudo-classes (`:nth-child`) | `day-11.md` | **Active Objective** | `CSS-D11-S04-001` (3m) | Even child styling trace (`:hover`/`:focus` deferred to bank). |
| CSS Grid (`display: grid`, `grid-template-columns`, `fr`, `gap`) | `day-12.md` | **Active Objective + Practical** | `CSS-D12-S01-001` (3m), `D12-S04-001` (1m), **`CSS-D12-S02-002` (7m)** | **Practical Challenge 5** assesses proportional `2fr 1fr` Main & Sidebar layout + `16px` gap with starter HTML provided. |
| Responsive `@media (max-width: ...)` queries | `day-13.md` | **Active Objective** | `CSS-D13-S02-001` (1m) | Viewport breakpoint evaluation. |
| CSS Transitions (`transition` placement on base rule) | `day-14.md`, Part 1 | **Active Objective** | `CSS-D14-S02-001` (2m) | Smooth hover-out behavior debugging. |
| CSS Transforms (`scale()`, `translateX()`, `rotate()`) | `day-14.md`, Part 2 | **Omitted (Future Expansion)** | — | Omitted from first beginner practicals (interactive hover states difficult to audit statically). |
| CSS Variables (`:root`, `--name`, `var()`) | `day-15.md` | **Active Objective** | `CSS-D15-S02-001` (2m) | Custom property syntax completion. |

---

## 3. Summary of Practical Redesign Coverage Gains
Replacing the 3 oversized/incomplete legacy practicals with the 5 concept-based challenges closed three curriculum blind spots left after objective reduction:
1. **HTML `<ul>`/`<li>` + `<a>` links** (`HTML-D02-S04-001` — previously had 0 active items).
2. **HTML form attributes (`type="email"`, `placeholder`, `required`, `<label for>`)** (`HTML-D04-S02-002` — scoped cleanly to 1 field instead of building an entire form from scratch).
3. **CSS `border` shorthand + `padding` vs. `margin` hands-on** (`CSS-D06-S03-003` — closed the `border` shorthand gap).
4. **Flexbox centering & `gap`** (`CSS-D09-S04-003` — tests centering without building a full navbar).
5. **CSS Grid unequal `2fr 1fr` layout** (`CSS-D12-S02-002` — provides starter HTML + CSS tabs cleanly).
