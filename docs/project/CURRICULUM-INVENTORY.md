# Code Impact Exam — Curriculum Inventory

> Source of truth: `notes copy/` directory (18 markdown files). All notes inspected on 2026-11-21.

---

## 1. Source Files

| File | Title | Domain | Lines |
|---|---|---|---|
| `day-00.md` | Frontend Basics | HTML (intro) | 93 |
| `day-01.md` | HTML Basics | HTML | 216 |
| `day-02.md` | HTML (Links, Images, Lists) | HTML | 84 |
| `day-03.md` | HTML (Semantic Structure) | HTML | 188 |
| `day-04.md` | HTML Forms | HTML | 327 |
| `day-05.md` | CSS Foundations | CSS | 495 |
| `day-05-css-reference.md` | CSS Independent Reference | CSS | 417 |
| `day-06-border-radius.md` | CSS border-radius | CSS | 233 |
| `day-06-css-box-model.md` | CSS Box Model | CSS | 421 |
| `day-07.md` | Block, Inline & Normal Flow | CSS | 437 |
| `day-08.md` | Cascade, Specificity & Inheritance | CSS | 434 |
| `day-09.md` | CSS Flexbox | CSS | 427 |
| `day-10.md` | CSS Positioning | CSS | 131 |
| `day-11.md` | CSS Pseudo-Classes | CSS | 81 |
| `day-12.md` | Introduction to CSS Grid | CSS | 114 |
| `day-13.md` | Responsive Design & Media Queries | CSS | 138 |
| `day-14.md` | CSS Transitions & Transforms | CSS | 139 |
| `day-15.md` | CSS Variables (Custom Properties) | CSS | 107 |

**Total files:** 18 | **HTML domain:** 5 files | **CSS domain:** 13 files (including reference)

---

## 2. Teaching Sequence

### HTML Sequence (Days 0–4)

| Day | Topics |
|---|---|
| 0 | What is a website, frontend, HTML, CSS, JavaScript (definition only), browser, HTML file, HTML tag vs element, attribute, opening/closing tag |
| 1 | HTML document, `<!DOCTYPE html>`, `<html>`, `<head>`, `<meta charset>`, `<title>`, `<body>`, headings h1–h6, `<p>`, nesting, attributes, basic HTML structure |
| 2 | `<a>` and `href`, relative URLs, `<img>` with `src` and `alt`, `<ul>`, `<ol>`, `<li>` |
| 3 | Semantic elements: `<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`, `<div>`, `<button>`, link vs button distinction, basic page structure |
| 4 | `<form>`, `<label>` with `for`/`id`, `<input>` (text, email), `id` vs `name`, `placeholder`, `required`, `minlength`/`maxlength`, `<textarea>`, `<button type="submit">`, `<fieldset>`, `<legend>`, `pattern` (brief introduction only) |

### CSS Sequence (Days 5–15)

| Day | Topics |
|---|---|
| 5 | CSS syntax (selector/property/value), three ways to apply CSS (inline/internal/external), `<link>`, element/class/ID selectors, class vs ID, `color`, `background-color`, `font-size`, `font-weight`, `text-align`, `width`, `height`, `border` shorthand, margin/padding basic awareness, CSS priority intro, common CSS problems, CSS mental model |
| 5-ref | `font-family`, `font-style`, `font-weight` (numeric), `text-decoration`, `line-height`, `text-align` (values), `border-radius` intro, border shorthand, margin/padding shorthand (1–4 values), CSS units (px, %, em, rem, vw, vh mentioned), `background-color` with hex, width/height with %, `0` vs `0px`, CSS shorthand concept, learning new CSS properties approach |
| 6-br | `border-radius` in depth: basic syntax, common values (px, %), creating circles with 50%, individual corners, shorthand (1–4 values), with borders |
| 6-bm | CSS Box Model: content, padding, border, margin; border shorthand and individual properties (width/style/color), border styles (solid/dashed/dotted/double/none), padding shorthand and individual properties, margin shorthand and individual properties, padding vs margin, debugging approach |
| 7 | Block vs inline elements, common block elements, common inline elements (`<span>`, `<a>`, `<strong>`, `<em>`), width/height behavior differences, `display` property (block/inline/inline-block), normal flow, `<br>` vs CSS layout |
| 8 | Cascade, source order, specificity (element < class < ID), specificity experiments, practical CSS debugging, inheritance (color, font-family inherit; margin, padding, border don't), `!important` mentioned as homework research |
| 9 | Flexbox: `display: flex`, `flex-direction` (row/column), main axis/cross axis, `justify-content` (flex-start/center/flex-end/space-between/space-around/space-evenly), `align-items` (flex-start/center/flex-end), `gap`, `flex-wrap` (nowrap/wrap) |
| 10 | CSS Positioning: `position: static`, `relative`, `fixed`, `sticky`, `absolute`, offset properties (top/right/bottom/left), `z-index`, relative vs absolute comparison |
| 11 | Pseudo-classes: `:hover`, `:active`, `:focus`, `:first-child`, `:last-child`, `:nth-child()` (number, even, odd), border vs outline |
| 12 | CSS Grid: `display: grid`, `grid-template-columns`, `fr` unit, `gap`, equal/unequal columns, Flexbox vs Grid comparison |
| 13 | Responsive design concept, media queries `@media`, `max-width`, viewport meta tag, changing grid columns at breakpoints |
| 14 | CSS transitions: `transition` property (property, duration), `:hover` with transitions; CSS transforms: `transform`, `scale()`, `translateX()`, `rotate()`, transform vs transition |
| 15 | CSS variables: custom properties with `--`, `:root`, `var()`, scoped variables, changing one variable updates all |

---

## 3. Assessable HTML Concepts

| Concept | Source | Assessability |
|---|---|---|
| HTML document structure (DOCTYPE, html, head, body) | day-00, day-01 | ✅ Full |
| `<meta charset="UTF-8">` | day-01 | ✅ Full |
| `<title>` | day-01 | ✅ Full |
| Headings h1–h6 (purpose, not just visual) | day-01 | ✅ Full |
| `<p>` paragraph | day-01 | ✅ Full |
| Nesting | day-01 | ✅ Full |
| Attributes (concept, syntax) | day-00, day-01 | ✅ Full |
| Opening / closing tags | day-00, day-01 | ✅ Full |
| `<a>` with `href` | day-02 | ✅ Full |
| Relative URLs | day-02 | ✅ Basic |
| `<img>` with `src` and `alt` | day-02 | ✅ Full |
| `<ul>`, `<ol>`, `<li>` | day-02 | ✅ Full |
| Semantic elements (header, nav, main, section, footer) | day-03 | ✅ Full |
| `<div>` as generic container | day-03 | ✅ Full |
| `<button>` | day-03 | ✅ Full |
| Link vs button (semantic difference) | day-03 | ✅ Full |
| Basic page structure pattern | day-03 | ✅ Full |
| `<form>` | day-04 | ✅ Full |
| `<label>` with `for`/`id` connection | day-04 | ✅ Full |
| `<input>` (type text, email) | day-04 | ✅ Full |
| `id` vs `name` attributes | day-04 | ✅ Full |
| `placeholder` | day-04 | ✅ Full |
| `required` | day-04 | ✅ Full |
| `minlength` / `maxlength` | day-04 | ✅ Awareness |
| `<textarea>` with `rows` | day-04 | ✅ Full |
| `<button type="submit">` | day-04 | ✅ Full |
| `<fieldset>` and `<legend>` | day-04 | ✅ Full |
| `pattern` attribute | day-04 | ⚠️ Brief intro only — assess awareness, not regex |
| `<span>` | day-07 | ✅ Full |
| `<strong>`, `<em>` | day-07 | ⚠️ Listed as inline examples, minimal explanation |
| `<br>` | day-07 | ✅ Full (what it is + when not to use) |
| `<link rel="stylesheet">` | day-05 | ✅ Full |
| `<style>` element | day-05 | ✅ Full |
| `style` attribute (inline CSS) | day-05 | ✅ Full |

## 4. Assessable CSS Concepts

| Concept | Source | Assessability |
|---|---|---|
| CSS syntax (selector, property, value) | day-05 | ✅ Full |
| Three ways to apply CSS | day-05 | ✅ Full |
| External CSS with `<link>` | day-05 | ✅ Full |
| Element selector | day-05 | ✅ Full |
| Class selector (`.`) | day-05 | ✅ Full |
| ID selector (`#`) | day-05 | ✅ Full |
| Class vs ID (purpose, syntax) | day-05 | ✅ Full |
| `color` | day-05 | ✅ Full |
| `background-color` | day-05, ref | ✅ Full |
| `font-size` | day-05 | ✅ Full |
| `font-weight` (bold, numeric) | day-05, ref | ✅ Full |
| `text-align` (left, center, right) | day-05, ref | ✅ Full |
| `width` and `height` | day-05, day-06-bm | ✅ Full |
| `border` shorthand | day-05, day-06-bm | ✅ Full |
| `font-family` with fallbacks | day-05-ref | ✅ Full |
| `font-style` (normal, italic) | day-05-ref | ✅ Full |
| `text-decoration` (none, underline) | day-05-ref | ✅ Full |
| `line-height` | day-05-ref | ✅ Full |
| `border-radius` (px, %, 50% circle) | day-05-ref, day-06-br | ✅ Full |
| Individual border-radius corners | day-06-br | ✅ Full |
| Border-radius shorthand (1–4 values) | day-06-br | ✅ Full |
| CSS units: px, % | day-05-ref | ✅ Full |
| CSS units: em, rem, vw, vh | day-05-ref | ⚠️ Mentioned only — do not assess in depth |
| Color formats (named, hex) | day-05-ref | ✅ Basic |
| Color formats (RGB, RGBA, HSL) | day-05-ref | ⚠️ Mentioned only |
| CSS shorthand concept | day-05-ref | ✅ Full |
| `0` vs `0px` | day-05-ref | ✅ Full |
| CSS Box Model (content, padding, border, margin) | day-06-bm | ✅ Full |
| Border individual properties (width, style, color) | day-06-bm | ✅ Full |
| Border styles (solid, dashed, dotted, double, none) | day-06-bm | ✅ Full |
| Padding (concept, shorthand 1–4 values, individual properties) | day-06-bm | ✅ Full |
| Margin (concept, shorthand 1–4 values, individual properties) | day-06-bm | ✅ Full |
| Padding vs Margin | day-06-bm | ✅ Full |
| Block elements (behavior, common elements) | day-07 | ✅ Full |
| Inline elements (behavior, common elements) | day-07 | ✅ Full |
| `display: block` | day-07 | ✅ Full |
| `display: inline` | day-07 | ✅ Full |
| `display: inline-block` | day-07 | ✅ Full |
| Normal flow | day-07 | ✅ Full |
| Cascade | day-08 | ✅ Full |
| Source order | day-08 | ✅ Full |
| Specificity (element < class < ID) | day-08 | ✅ Full |
| Inheritance (which properties inherit, which don't) | day-08 | ✅ Full |
| `!important` | day-08 | ⚠️ Homework research item, not taught in depth |
| `display: flex` | day-09 | ✅ Full |
| `flex-direction` (row, column) | day-09 | ✅ Full |
| Main axis / cross axis | day-09 | ✅ Full |
| `justify-content` (6 values) | day-09 | ✅ Full |
| `align-items` (3 values) | day-09 | ✅ Full |
| `gap` (flex) | day-09 | ✅ Full |
| `flex-wrap` (nowrap, wrap) | day-09 | ✅ Full |
| Axes swap with flex-direction | day-09 | ✅ Full |
| `position: static` | day-10 | ✅ Full |
| `position: relative` | day-10 | ✅ Full |
| `position: fixed` | day-10 | ✅ Full |
| `position: sticky` | day-10 | ✅ Full |
| `position: absolute` | day-10 | ✅ Full |
| Offset properties (top, right, bottom, left) | day-10 | ✅ Full |
| `z-index` | day-10 | ✅ Full |
| Relative vs absolute (layout difference) | day-10 | ✅ Full |
| Pseudo-classes concept | day-11 | ✅ Full |
| `:hover` | day-11 | ✅ Full |
| `:active` | day-11 | ✅ Full |
| `:focus` | day-11 | ✅ Full |
| Border vs outline | day-11 | ✅ Full |
| `:first-child`, `:last-child` | day-11 | ✅ Full |
| `:nth-child()` (number, even, odd) | day-11 | ✅ Full |
| `display: grid` | day-12 | ✅ Full |
| `grid-template-columns` | day-12 | ✅ Full |
| `fr` unit | day-12 | ✅ Full |
| `gap` (grid) | day-12 | ✅ Full |
| Flexbox vs Grid comparison | day-12 | ✅ Full |
| Responsive design concept | day-13 | ✅ Full |
| `@media` query syntax | day-13 | ✅ Full |
| `max-width` in media queries | day-13 | ✅ Full |
| Viewport meta tag | day-13 | ✅ Full |
| `transition` (property, duration) | day-14 | ✅ Full |
| `transform: scale()` | day-14 | ✅ Full |
| `transform: translateX()` | day-14 | ✅ Full |
| `transform: rotate()` | day-14 | ✅ Full |
| Transition vs transform | day-14 | ✅ Full |
| Transform doesn't affect layout space | day-14 | ✅ Full |
| CSS variables with `--` | day-15 | ✅ Full |
| `:root` for shared variables | day-15 | ✅ Full |
| `var()` function | day-15 | ✅ Full |
| Scoped variables | day-15 | ✅ Full |

---

## 5. Concepts NOT to Assess (Insufficient Coverage)

| Concept | Reason |
|---|---|
| Regular expressions / `pattern` details | Day-04 explicitly says "regular expressions will not be studied in depth" |
| `em`, `rem`, `vw`, `vh` units in depth | Day-05-ref says "you do not need to master them immediately" |
| RGB, RGBA, HSL color formats | Only mentioned, not taught |
| `!important` | Homework research topic, not formally taught |
| `<strong>`, `<em>` semantics in depth | Listed as inline examples but not explicitly taught |
| `box-sizing: border-box` | Referenced as future topic in day-06-bm but not taught |
| JavaScript (any) | Explicitly excluded from examination scope |
| Flexbox item properties (flex-grow, flex-shrink, flex-basis) | Not covered in notes |
| Grid row definitions, grid-template-rows | Not covered |
| Grid item placement (grid-column, grid-row) | Not covered |
| CSS animations (@keyframes) | Not covered |
| `min-width` media queries / mobile-first | Day-13 mentions as "further topics" |
| Multiple breakpoints | Day-13 mentions as "further topics" |
| Responsive images | Day-13 mentions as "further topics" |

---

## 6. Ambiguities and Notes

1. **`notes` file is empty.** The workspace has an empty file called `notes` and a directory `notes copy/` containing the actual teaching materials.
2. **Day-02 markdown formatting.** The HTML code examples in day-02 are not wrapped in fenced code blocks — they appear as raw HTML. Content is still readable and assessable.
3. **Day-05 reference file** is designated as "independent reference" for self-study. Questions from this file should be marked as awareness-level unless the concept is also covered in a main lesson file.
4. **`box-sizing`** is mentioned at the end of day-06-bm as important when combined with padding/border/width but is not explicitly taught. Do not assess it.
5. **`!important`** is a homework research item in day-08, not formally taught. If assessed, only test awareness that it exists and shouldn't be used casually.
6. **Multiple transforms** — Day-14 notes that "a new transform declaration replaces the previous transform" and that "multiple transform functions can be combined in one declaration." This is assessable.

---

## 7. Duplicate/Overlapping Coverage

| Topic | Files | Notes |
|---|---|---|
| Attributes | day-00, day-01 | Consistent; day-01 expands on day-00 |
| Opening/closing tags | day-00, day-01 | Consistent |
| `border` shorthand | day-05, day-05-ref, day-06-bm | Consistent across all three |
| `border-radius` | day-05-ref, day-06-br | day-06-br is the deep dive; day-05-ref is the overview |
| Margin/padding | day-05 (intro), day-05-ref (shorthand), day-06-bm (full treatment) | Progressive; day-06-bm is authoritative |
| `width`/`height` | day-05, day-05-ref, day-06-bm, day-07 | Consistent; day-07 adds block/inline behavior context |
| `text-align` | day-05, day-05-ref | Consistent |
| `font-weight` | day-05, day-05-ref | day-05-ref adds numeric values |
| `gap` | day-09, day-12 | Used in both Flexbox and Grid contexts — consistent |

**No conflicting explanations found.**
