# Code Impact Exam — UI/UX Guidelines & Design System

**Authoritative Design Guidelines: Visual Hierarchy, Tokens, and Component Standards**

---

## 1. Visual Direction & Design Principles

| Principle | Guideline |
|---|---|
| **Clean & Distraction-Free** | Assessment screens must prioritize candidate focus. Minimize superfluous decorative elements, banners, and animations. |
| **Brand Compliance** | The official brand is strictly **Code Impact**. The phrase "Code Impact Academy" must never appear. |
| **Homepage Positioning** | Communicate clearly to students and parents using non-technical educational positioning (*"Curriculum-Based Assessment — Understand. Apply. Demonstrate."*) across the 3 core workflow cards (`Student Examination`, `Check Your Result`, `Instructor Workspace`). |
| **Fullscreen & Navigation UX** | Request fullscreen solely on explicit user click, exit cleanly across every terminal path (`submitted`, `force_submitted`, `expired`, `disqualified`), keep active answers/fullscreen intact if a submit fails, and guard active sessions cleanly against accidental Back/Forward navigation with a non-punitive warning banner (`4s` cooldown) detached immediately once terminal. |
| **Semantic Clarity** | Use strong typographic hierarchy and color cues to indicate question states, time warnings, and submission status. |
| **Keyboard Accessibility** | All forms, multiple-choice options, tabs, and navigation controls must be operable via standard keyboard interactions. |
| **Responsive Usability** | Optimized for desktop environments (minimum 1024px width) for dual-pane code editing, with adaptive layouts for tablets. |

---

## 2. Design Tokens & Color Palette

### 2.1 Brand Identity & Primary Palette

| Token | Hex Value | Usage |
|---|---|---|
| `--brand-navy` | `#05192F` (Prussian Navy) | Dark headers, hero cards, prominent titles, primary brand ground |
| `--brand-orange` | `#FF5800` (Electric Impact Orange) | Primary CTA buttons, active accents, key brand highlights, pass indicators |
| `--brand-steel` | `#005075` (Oceanic Steel) | Secondary action buttons, section badges, technical indicators, audit borders |
| `--primary` | `#FF5800` (Impact Orange) | Primary actions, interactive highlights |
| `--primary-hover` | `#E04D00` (Deep Orange) | Hover state for primary buttons |
| `--background` | `#FAFAFA` (Zinc 50) | Main application background |
| `--surface` | `#FFFFFF` (White) | Cards, panels, dialog surfaces |
| `--border` | `#E5E7EB` (Gray 200) | Card dividers, input borders, question separators |
| `--text-primary` | `#05192F` (Navy 950) | Headings, primary question statements, active text |
| `--text-secondary`| `#4B5563` (Gray 600) | Instructions, metadata, secondary labels |
| `--text-muted` | `#9CA3AF` (Gray 400) | Inactive indicators, placeholders |

### 2.2 Semantic & State Indicators

| Token | Hex Value | Usage |
|---|---|---|
| `--success` | `#16A34A` (Green 600) | Answered questions, passed evaluations, correct answers in reports |
| `--warning` | `#F59E0B` (Amber 500) | Questions marked for review, pending instructor evaluation |
| `--error` | `#DC2626` (Red 600) | Validation errors, failed evaluations, timer warning (< 5 min) |
| `--info` | `#3B82F6` (Blue 500) | Section orientation notes, informational callouts |

---

## 3. Typography & Font Hierarchy

- **Interface Font:** `Inter`, system fallback stack (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto`).
- **Code & Monospace Font:** `JetBrains Mono`, `Fira Code`, `ui-monospace`.

### 3.1 Typographic Scale
- **H1 (Page Titles):** 28px–32px, `font-weight: 700`, line height 1.25.
- **H2 (Section Headers):** 20px–24px, `font-weight: 600`, line height 1.3.
- **H3 (Sub-headers / Card Titles):** 16px–18px, `font-weight: 600`, line height 1.4.
- **Body Text:** 15px–16px, `font-weight: 400`, line height 1.6.
- **Labels & Microcopy:** 13px–14px, `font-weight: 500`.
- **Code Blocks:** 14px, line height 1.5 with syntax token highlights.

---

## 4. Key Interface Layouts

### 4.1 Candidate Examination Screen
```
┌─────────────────────────────────────────────────────────────────────────────┐
│ Code Impact Exam    Section 1: HTML Fundamentals (Q 3/8)      ⏱ 01:24:12    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│ [Section 1] [Section 2] [Section 3] [Section 4] [Section 5] [Section 6] [P] │
│                                                                             │
│ Question 3 of 54                                         [Marks: 2.0]       │
│ Which of the following is the correct syntax for an image tag?              │
│                                                                             │
│ ○ <image src="photo.jpg" alt="Photo">                                       │
│ ● <img src="photo.jpg" alt="Photo">                                         │
│ ○ <img href="photo.jpg" alt="Photo">                                        │
│ ○ <pic file="photo.jpg" alt="Photo">                                        │
│                                                                             │
│ [☐ Mark for Review]                                                         │
│                                                                             │
├─────────────────────────────────────────────────────────────────────────────┤
│ [◄ Previous]                       [Next ►]              [Submit Exam ⮞]    │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Practical Split-Pane Interface
```
┌─────────────────────────────────────────────────────────────────────────────┐
│ Challenge 1 of 3: Accessible Semantic Contact Form             [Marks: 5.0] │
├──────────────────────────────────────┬──────────────────────────────────────┤
│ Code Editor (Monaco)                 │ Sandboxed Live Preview               │
│ [HTML] [CSS]                         │ [↻ Refresh]                          │
│ 1 <form action="/submit">            │ ┌──────────────────────────────────┐ │
│ 2   <label for="name">Name</label>   │ │ Name                             │ │
│ 3   <input id="name" required>       │ │ [                      ]         │ │
│ 4   <button type="submit">Send</button>│ │ [ Send ]                       │ │
│ 5 </form>                            │ └──────────────────────────────────┘ │
└──────────────────────────────────────┴──────────────────────────────────────┘
```

---

## 5. Candidate Credential Display & Copy Screen

When a candidate begins an examination:
1. **Modal / Card Presentation:** A high-contrast credential card clearly displays:
   - **Student Reference Number:** e.g., `CI-8492-3104`
   - **Private Access Code:** e.g., `AB39K82F`
2. **One-Click Copy:** Dedicated copy buttons with immediate visual feedback (`Copied!`).
3. **Download Confirmation:** Option to download a local `.txt` backup containing their credentials.
4. **Explicit Acknowledgement:** Checkbox confirming *"I have saved my reference number and private access code"* before entering the active examination room.

---

## 6. Official PDF Styling Standards

Generated via `jsPDF`:
- Clean margins: 15mm left/right/top/bottom on standard A4 paper.
- Brand header bar: Blue `#2563EB` square glyph with **Code Impact** wordmark.
- Candidate summary box: Light gray background `#F9FAFB` with `#E5E7EB` border.
- Performance progress bars: Distinct color coding for Excellent (Green), Satisfactory (Blue), and Needs Improvement (Amber).
- Official verification seal & timestamp.
