# Code Impact Exam — Curriculum Inventory & Teaching Sequence

**Authoritative Inventory: 18 Markdown Lessons in `notes/`**

---

## 1. Source Notes Directory Verification

- **Authoritative Directory:** `notes/` (located in workspace root).
- **File Count:** Exactly 18 markdown files.
- **Integrity Rule:** `notes/` is the single source of curriculum truth. Files in `notes/` must never be renamed, reorganized, rewritten, or deleted.

---

## 2. Curriculum Catalog

| File Name | Topic Title | Domain | Primary Concepts Covered |
|---|---|---|---|
| `day-00.md` | Frontend Basics | HTML | Websites, browsers, frontend vs backend, HTML/CSS roles, tags vs elements, attributes |
| `day-01.md` | HTML Basics & Document Skeleton | HTML | `<!DOCTYPE html>`, `<html>`, `<head>`, `<meta charset>`, `<title>`, `<body>`, `<h1>`–`<h6>`, nesting |
| `day-02.md` | Links, Images & Lists | HTML | `<a>` and `href`, relative paths, `<img>` (`src`, `alt`), `<ul>`, `<ol>`, `<li>` |
| `day-03.md` | Semantic Structure | HTML | Landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`, `<div>`), link vs button distinction |
| `day-04.md` | HTML Forms | HTML | `<form>`, `<label>` (`for`/`id`), `<input>` types, `required`, `<textarea>`, `<button type="submit">` |
| `day-05.md` | CSS Foundations | CSS | Syntax, 3 ways to apply CSS, element/class/ID selectors, fundamental properties (`color`, `font-size`) |
| `day-05-css-reference.md` | CSS Independent Reference | CSS | Comprehensive property reference, units (`px`, `%`, `rem`, `em`), syntax lookup |
| `day-06-border-radius.md` | CSS border-radius | CSS | Rounded corners, percentages, 50% circle technique, individual corner syntax |
| `day-06-css-box-model.md` | CSS Box Model | CSS | Content, padding, border, margin, total width calculation, TRBL clockwise shorthands |
| `day-07.md` | Block, Inline & Normal Flow | CSS | Display types (`block`, `inline`, `inline-block`), normal flow, vertical collapse, `<br>` anti-pattern |
| `day-08.md` | Cascade, Specificity & Inheritance | CSS | Source order, specificity hierarchy (`inline > ID > class > element`), property inheritance |
| `day-09.md` | CSS Flexbox | CSS | Flex container/items, main axis vs cross axis, `justify-content`, `align-items`, `gap`, `flex-wrap` |
| `day-10.md` | CSS Positioning | CSS | `static`, `relative`, `absolute`, `fixed`, `sticky`, offset properties (`top`, `left`), `z-index` |
| `day-11.md` | CSS Pseudo-Classes | CSS | Dynamic states (`:hover`, `:active`, `:focus`), structural pseudo-classes (`:first-child`, `:nth-child`) |
| `day-12.md` | Introduction to CSS Grid | CSS | 2D layout model, `grid-template-columns`, `fr` flexible unit, Grid vs Flexbox decision matrix |
| `day-13.md` | Responsive Design & Media Queries | CSS | Viewport meta tag, `@media (max-width: ...)`, fluid units, mobile-first design philosophy |
| `day-14.md` | CSS Transitions & Transforms | CSS | `transition` properties (`duration`, `property`), `transform` (`scale`, `translate`, `rotate`) |
| `day-15.md` | CSS Variables (Custom Properties) | CSS | `--variable-name` syntax, `:root` global scope, `var()` resolution and fallback values |

---

## 3. Pedagogical Boundaries & Explicit Exclusions

To prevent test question creep and maintain pedagogical honesty:

1. **JavaScript Mechanics (Excluded):**
   - While `day-00.md` mentions JavaScript as the behavioral pillar of the web, JavaScript programming, syntax, DOM manipulation, and logic are **strictly excluded** from examination questions (Decision 002).
2. **HTML5 Canvas, SVG, Audio/Video (Excluded):**
   - Not taught in Days 00–15; strictly excluded.
3. **Advanced CSS Frameworks (Excluded):**
   - Tailwind CSS, Bootstrap, and CSS-in-JS are not taught in the curriculum notes and are strictly excluded from candidate questions.
4. **CSS Preprocessors (Excluded):**
   - Sass, SCSS, and Less are excluded. Questions assess standard CSS syntax as documented in `day-05.md` through `day-15.md`.
