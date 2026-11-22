# Code Impact Exam — UI/UX Guidelines

---

## 1. Visual Direction

| Principle | Description |
|---|---|
| Modern | Contemporary, clean design. No dated patterns. |
| Minimal | Only essential elements on each screen. No decorative clutter. |
| Professional | Appropriate for an assessment tool. Not playful, not corporate-heavy. |
| Focus-oriented | The examination interface prioritizes concentration and readability. |
| Accessible | Adequate contrast, keyboard navigation, semantic HTML, focus indicators. |
| Responsive | Works on desktop (primary) and tablet. Mobile is secondary but functional. |

**Anti-patterns to avoid:**
- Generic dashboard layouts with unnecessary cards
- Excessive gradients, shadows, or animations
- Decorative illustrations that don't serve a function
- Cramped layouts with poor spacing
- Overly complex navigation

---

## 2. Typography

| Element | Specification |
|---|---|
| Font family | Inter (primary), system fallback stack |
| Headings | font-weight: 600–700, clear size hierarchy |
| Body text | 16px base, font-weight: 400, line-height: 1.6 |
| Code | JetBrains Mono or Fira Code, monospaced |
| Question text | 16–18px, comfortable reading |
| Small text / labels | 14px, font-weight: 500 |

### Hierarchy

```
H1: 28–32px — Page titles
H2: 22–24px — Section headings
H3: 18–20px — Sub-section headings
Body: 16px — General content
Small: 14px — Labels, metadata
Caption: 12px — Timestamps, secondary info
```

---

## 3. Colors

### Primary palette

| Token | Usage | Value (light mode) |
|---|---|---|
| `--primary` | Buttons, links, active states | Blue (e.g., #2563EB) |
| `--primary-hover` | Button hover | Darker blue (#1D4ED8) |
| `--background` | Page background | #FAFAFA or white |
| `--surface` | Cards, panels | White |
| `--border` | Borders, dividers | #E5E7EB |
| `--text-primary` | Main text | #111827 |
| `--text-secondary` | Secondary text, labels | #6B7280 |
| `--text-muted` | Disabled, placeholder | #9CA3AF |

### Semantic colors

| Token | Usage | Value |
|---|---|---|
| `--success` | Correct answers, passed | #16A34A |
| `--error` | Incorrect, errors, rejected | #DC2626 |
| `--warning` | Review, attention | #F59E0B |
| `--info` | Information, notes | #3B82F6 |

### Examination-specific

| State | Color |
|---|---|
| Answered | Green indicator |
| Unanswered | Default/gray |
| Marked for review | Orange/amber |
| Current question | Primary/blue highlight |
| Timer warning (< 5 min) | Red |

---

## 4. Spacing

Use Tailwind's spacing scale consistently:

| Use case | Spacing |
|---|---|
| Component padding | 16–24px (p-4 to p-6) |
| Section gaps | 24–32px (gap-6 to gap-8) |
| Form field gaps | 16–20px (space-y-4 to space-y-5) |
| Button padding | 8–12px vertical, 16–24px horizontal |
| Page padding | 24–48px (px-6 to px-12) |
| Max content width | 1200px for instructor, 900px for exam |

---

## 5. Key Screen Layouts

### Instructor — Question Bank

```
┌──────────────────────────────────────────────────┐
│  Sidebar (nav)  │  Main Content                  │
│                 │                                 │
│  Dashboard      │  Filters (domain, topic,        │
│  Questions      │    difficulty, status, type)    │
│  Examinations   │                                 │
│  Results        │  Question list (table/cards)    │
│                 │    - ID, statement preview       │
│                 │    - Domain, topic, difficulty   │
│                 │    - Status badge               │
│                 │    - Actions (edit, approve)     │
└──────────────────────────────────────────────────┘
```

### Instructor — Question Editor

```
┌──────────────────────────────────────────────────┐
│  Breadcrumb: Questions > Edit Question           │
├──────────────────────────────────────────────────┤
│  Source Reference: day-05.md > Section 3         │
├──────────────────────────────────────────────────┤
│  Question Type    │  Domain  │  Difficulty       │
│  [dropdown]       │  [tag]   │  [select]         │
├──────────────────────────────────────────────────┤
│  Statement                                       │
│  [rich text / markdown input]                    │
├──────────────────────────────────────────────────┤
│  Code Snippet (optional)                         │
│  [code editor]                                   │
├──────────────────────────────────────────────────┤
│  Options / Answer Configuration                  │
│  (dynamic based on question type)                │
├──────────────────────────────────────────────────┤
│  Explanation                                     │
│  [text area]                                     │
├──────────────────────────────────────────────────┤
│  Marks: [input]  │  Learning Objective: [input]  │
├──────────────────────────────────────────────────┤
│  [Save Draft]  [Approve]  [Reject]  [Cancel]     │
└──────────────────────────────────────────────────┘
```

### Student — Examination Interface

```
┌──────────────────────────────────────────────────┐
│  Code Impact    │  Exam Title     │  Timer ⏱     │
├──────────────────────────────────────────────────┤
│                                                  │
│  Question 3 of 20              [marks: 3]        │
│                                                  │
│  Question text goes here...                      │
│                                                  │
│  ┌─ Code block (if applicable) ─────────────┐   │
│  │  <div class="card">                       │   │
│  │      <p>Hello</p>                         │   │
│  │  </div>                                   │   │
│  └───────────────────────────────────────────┘   │
│                                                  │
│  ○ Option A                                      │
│  ● Option B (selected)                           │
│  ○ Option C                                      │
│  ○ Option D                                      │
│                                                  │
│  [☐ Mark for review]                             │
│                                                  │
├──────────────────────────────────────────────────┤
│  Question Navigation:                            │
│  [1✓][2✓][3●][4][5][6⚑][7]...[20]              │
│                                                  │
│  [◄ Previous]              [Next ►]  [Submit]    │
└──────────────────────────────────────────────────┘
```

### Student — Practical Question Interface

```
┌──────────────────────────────────────────────────┐
│  Question text and instructions                  │
├──────────────────────┬───────────────────────────┤
│  Code Editor         │  Live Preview             │
│  (Monaco)            │  (sandboxed iframe)       │
│                      │                           │
│  HTML tab | CSS tab  │                           │
│                      │  [Refresh Preview]        │
│                      │                           │
└──────────────────────┴───────────────────────────┘
```

---

## 6. Component Standards

### Buttons

| Variant | Usage |
|---|---|
| Primary (filled) | Main actions: Submit, Approve, Publish |
| Secondary (outline) | Secondary actions: Save Draft, Cancel |
| Destructive (red) | Reject, Delete |
| Ghost | Tertiary actions, navigation |

### Form elements

- Clear labels above inputs
- Consistent border radius (8px)
- Focus states with ring outline
- Error states with red border + message below
- Disabled states with reduced opacity

### Cards

- Subtle border or light shadow
- Consistent padding (16–24px)
- Clear visual separation from background

### Tables

- Striped rows for readability (optional)
- Sticky header for long lists
- Sortable columns where useful
- Responsive: horizontal scroll on small screens

---

## 7. Responsive Behavior

| Breakpoint | Layout |
|---|---|
| ≥ 1024px (desktop) | Full layout with sidebar navigation (instructor), two-panel editor+preview (practical questions) |
| 768–1023px (tablet) | Collapsed sidebar, single-column where needed, stacked editor/preview |
| < 768px (mobile) | Full single-column, hamburger menu, stacked panels. Exam interface remains usable but optimized for desktop. |

The examination interface is primarily designed for desktop/tablet use. Mobile support should be functional but is not the primary target.

---

## 8. Animation / Motion

- **Transitions:** Subtle transitions on hover/focus (150–200ms). Use for buttons, links, interactive elements.
- **Page transitions:** None required. Instant navigation.
- **Loading states:** Simple spinner or skeleton. No elaborate animations.
- **No unnecessary motion.** The examination environment should be calm and distraction-free.
