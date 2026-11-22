# Code Impact Exam — Decisions Log

---

## Decision 001: Source Notes Location

**Date:** 2026-11-21  
**Decision:** The teaching notes are in `notes copy/` directory, not `notes/` (which is an empty file).  
**Rationale:** The workspace has an empty file called `notes` and a directory called `notes copy/` containing 18 markdown files. All documentation references `notes copy/` as the source.  
**Action:** All source references use `notes copy/`. The empty `notes` file is ignored.

---

## Decision 002: No JavaScript in Examination Scope

**Date:** 2026-11-21  
**Decision:** JavaScript is explicitly excluded from the examination scope for the initial version.  
**Rationale:** The user instructions state "Do not assume JavaScript is included." The notes mention JavaScript only as a definition in day-00 and briefly in day-04 (future topic). No JavaScript concepts are taught.  
**Alternative considered:** Including basic JS concepts from day-00 definitions — rejected because definitions alone don't constitute assessable material.

---

## Decision 003: Instructor Authentication — Simple Password

**Date:** 2026-11-21  
**Decision:** Use a simple password-based authentication mechanism for the instructor interface.  
**Rationale:** This is an internal application with a single instructor. A full auth system (OAuth, multi-user, roles) adds unnecessary complexity. A hashed password in environment variables with server-side session validation is sufficient.  
**Alternative considered:** Supabase Auth with email/password — deferred to future if multi-instructor support is needed.

---

## Decision 004: Code Editor — Monaco Editor (with CodeMirror as fallback)

**Date:** 2026-11-21  
**Decision:** Use Monaco Editor for the code editing experience, with CodeMirror evaluated as a lighter alternative if bundle size is problematic.  
**Rationale:** Monaco provides VS Code-quality editing with HTML/CSS language support. However, it has a large bundle (~2MB). If this impacts student experience, CodeMirror 6 offers a lighter alternative with adequate features.  
**Action:** Start with Monaco, measure bundle impact, switch if necessary.

---

## Decision 005: Answer Autosave Strategy

**Date:** 2026-11-21  
**Decision:** Primary autosave to server via API calls on answer change (debounced). Fallback to localStorage if server is unreachable.  
**Rationale:** Server-side autosave is authoritative and survives device switches. localStorage provides offline resilience. On reconnection, local answers sync to server.  
**Alternative considered:** localStorage only — rejected because server must be authoritative for final submission state.

---

## Decision 006: Examination Timer — Server-Authoritative Deadline

**Date:** 2026-11-21  
**Decision:** The server records the examination start time and calculates the submission deadline (start + duration). The client timer is display-only. Submission is validated against the server deadline.  
**Rationale:** Client-side timers can be manipulated. The server must enforce the deadline.

---

## Decision 007: PDF Generation — Server-Side

**Date:** 2026-11-21  
**Decision:** Generate PDFs server-side (in API routes or Server Actions).  
**Rationale:** Server-side generation avoids large client-side PDF libraries, ensures consistent output, and allows access to full data without exposing sensitive answers to the client.  
**Library selection:** To be finalized in Phase 4. Candidates: `@react-pdf/renderer`, `puppeteer` (for HTML-to-PDF), `jsPDF`.

---

## Decision 008: No Negative Marking

**Date:** 2026-11-21  
**Decision:** No negative marking for incorrect answers in the initial version.  
**Rationale:** The target audience is beginner students. Negative marking may discourage attempts and doesn't align with the assessment philosophy described in the notes (learning-focused, not punitive).

---

## Decision 009: Question ID Format

**Date:** 2026-11-21  
**Decision:** Use `{DOMAIN}-D{DAY}-S{SECTION}-{SEQUENCE}` format (e.g., `HTML-D01-S08-001`).  
**Rationale:** Human-readable, sortable, traceable to source material. Encodes domain, teaching day, section number, and sequence.  
**Alternative considered:** UUIDs — rejected because traceability to source is a core requirement and human-readable IDs serve this better.

---

## Decision 010: Reference File Assessability

**Date:** 2026-11-21  
**Decision:** Concepts from `day-05-css-reference.md` that are also covered in main lesson files are fully assessable. Concepts exclusively in the reference file are assessed at awareness level only.  
**Rationale:** The reference file is designated for "independent learning." Students may not have studied all reference-only content with the same depth as lesson content.

---

## Decision 011: Practical Question Evaluation

**Date:** 2026-11-21  
**Decision:** Practical questions use a criteria checklist for evaluation. Instructor marks each criterion manually. No automated visual comparison.  
**Rationale:** Reliable automated visual comparison (screenshot diff, DOM comparison) is complex and fragile. Simple string matching doesn't capture visual correctness. A transparent criteria checklist is more accurate and fair.  
**Future possibility:** Automated structural checks (DOM element presence, CSS property values) can supplement but not replace manual evaluation.


---

## Decision 012: Multi-Select Scoring — All-or-Nothing for MVP

**Date:** 2026-11-21  
**Decision:** Multi-select MCQ questions use all-or-nothing scoring by default in the MVP.  
**Rationale:** Simpler, unambiguous scoring model for the initial release. Full marks are awarded only when the student selects exactly the correct set of options with no omissions or extra incorrect choices. Partial credit can be introduced later if needed.

---

## Decision 013: CSS Reference File 4-Tier Assessability

**Date:** 2026-11-21  
**Decision:** Concepts in `day-05-css-reference.md` are evaluated using four distinct tiers:  
1. Taught and demonstrated in core lessons: **Fully assessable**.  
2. Independent learning concepts: **Awareness-level only** (easy/medium difficulty).  
3. Future learning concepts (`em`, `rem`, `vw`, `vh`): **Excluded**.  
4. Concepts mentioned without sufficient explanation: **Excluded**.  
**Rationale:** Prevents unfair examination of topics that students were explicitly told they do not need to master immediately.

---

## Decision 014: Vector Brand Assets

**Date:** 2026-11-21  
**Decision:** Brand assets created as lightweight SVG vector files in `public/brand/logo.svg` and `public/brand/wordmark.svg`.  
**Rationale:** Guarantees crisp rendering in the web interface and server-side PDF generator without raster scaling artifacts. Uses "Code Impact" strictly, never "Academy". Can be cleanly replaced if custom assets are supplied.
