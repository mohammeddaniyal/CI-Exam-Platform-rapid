# Code Impact Exam — Architectural & Technical Decisions Log

This document is the permanent, authoritative record of architectural, technical, and product decisions made for **Code Impact Exam**. It details the rationale, alternatives considered, and implementation outcomes for each decision.

---

## Decision 001: Source Notes Location (`notes/` directory)
- **Date:** November 21, 2026 (Updated Nov 23, 2026)
- **Decision:** The curriculum source of truth is located in `notes/` containing 18 markdown files. The path `notes copy/` was an early migration artifact and has been completely decommissioned.
- **Rationale:** Ensures clean repository hygiene and prevents path confusion across different operating systems.
- **Action:** `src/lib/curriculum/curriculum-validator.ts` and all documentation reference `notes/`.

---

## Decision 002: Exclusion of JavaScript from Examination Scope
- **Date:** November 21, 2026
- **Decision:** JavaScript is explicitly excluded from the examination scope.
- **Rationale:** The initial version of Code Impact Exam is targeted strictly at HTML Foundations and Modern CSS. Although JavaScript is mentioned briefly in introductory definitions, it is not taught as assessable material in this curriculum phase.
- **Alternative Considered:** Testing basic definitions from Day 00 — rejected because definitions alone do not constitute meaningful technical evaluation.

---

## Decision 003: Instructor Authentication — Simple Lightweight Password
- **Date:** November 21, 2026
- **Decision:** Use a simple password-based authentication mechanism for the instructor interface for internal use.
- **Rationale:** The platform is an internal educational assessment tool with a single instructor role. Full enterprise authentication (OAuth, multi-tenant RBAC, email verification) adds needless overhead.
- **Alternative Considered:** Multi-tenant Supabase Auth — deferred until multiple instructor accounts are required.

---

## Decision 004: Lightweight Native Code Editors with Sandboxed Preview
- **Date:** November 21, 2026
- **Decision:** Use zero-dependency, lightweight, native React textarea editors for HTML and CSS paired with an isolated `<iframe>` (`sandbox="allow-scripts"`).
- **Rationale:** Heavy web editors like Monaco Editor add ~2MB to initial bundle size and introduce client hydration overhead. A clean, responsive textarea with syntax-colored display and live iframe preview provides immediate responsiveness, zero bundle penalty, and total XSS isolation.

---

## Decision 005: Server-Authoritative Autosave Pipeline
- **Date:** November 21, 2026
- **Decision:** Primary autosave to the server via debounced API calls on answer change with in-memory store and JSON persistence.
- **Rationale:** Server-side autosave ensures answers survive browser crashes, device reboots, and accidental tab closures. The server remains the ultimate source of truth for the examination session.
- **Alternative Considered:** Client-only `localStorage` — rejected because answers must be durable and available for instructor review if a device fails mid-exam.

---

## Decision 006: Server-Authoritative Examination Deadline
- **Date:** November 21, 2026
- **Decision:** The server records `startedAt` and calculates `deadlineAt = startedAt + duration`. Client submissions are validated against the server deadline.
- **Rationale:** Client-side timers can be modified or paused by manipulating system clocks or browser dev tools. The server must strictly enforce exam deadlines.

---

## Decision 007: Server-Side Binary PDF Generation via jsPDF
- **Date:** November 21, 2026
- **Decision:** Generate official performance reports as binary PDF byte streams on the server using `jsPDF`.
- **Rationale:** Server-side PDF generation avoids shipping heavy canvas/PDF libraries to the client, guarantees pixel-identical typography across different operating systems, and allows access to full audit records without leaking answer keys to client state.

---

## Decision 008: No Negative Marking
- **Date:** November 21, 2026
- **Decision:** No negative marking for incorrect answers.
- **Rationale:** The platform assesses foundational engineering mastery. Negative marking penalizes thoughtful attempts and runs counter to the curriculum's pedagogical goals.

---

## Decision 009: Standardized Question ID Taxonomy
- **Date:** November 21, 2026
- **Decision:** Standardize question identifiers using `{DOMAIN}-D{DAY}-S{SECTION}-{SEQUENCE}` (e.g., `HTML-D01-S08-001`).
- **Rationale:** Human-readable IDs instantly communicate the domain (HTML/CSS), teaching day (D00–D15), curriculum section, and sequence. This enables deterministic traceability checks between question code and source notes.

---

## Decision 010: CSS Reference File 4-Tier Assessability
- **Date:** November 21, 2026
- **Decision:** Assess concepts from `day-05-css-reference.md` according to four explicit tiers:
  1. Core taught concepts: **Fully assessable**.
  2. Independent learning topics: **Awareness-level only**.
  3. Future topics (`em`, `rem`, `vw`, `vh`): **Excluded**.
  4. Mentioned-only properties without explanation: **Excluded**.
- **Rationale:** Protects students from being examined on concepts that were designated for future modules or self-study without classroom demonstration.

---

## Decision 011: Predefined Criteria Rubrics for Practical Evaluation
- **Date:** November 21, 2026
- **Decision:** Practical challenges are evaluated using structured, predefined criteria rubrics with numerical bounds and qualitative instructor feedback. No automated visual diffing.
- **Rationale:** Automated visual comparison (screenshot diffing, pixel matching) is notoriously brittle and fails on minor margin differences or font rasterization. A transparent rubric scored by human instructors is fair, accurate, and educational.

---

## Decision 012: Multi-Select Scoring — All-or-Nothing Rule
- **Date:** November 21, 2026
- **Decision:** Multi-select MCQ questions use all-or-nothing scoring.
- **Rationale:** In frontend development, selecting an incorrect property or omitting a required property causes broken styles. Full marks are awarded only when the student selects the exact correct combination.

---

## Decision 013: Brand Standard — Strictly "Code Impact"
- **Date:** November 21, 2026
- **Decision:** The official brand is strictly **Code Impact**. The phrase "Code Impact Academy" is permanently barred.
- **Rationale:** Brand consistency across web portals, email templates, student scorecards, and generated PDF reports.

---

## Decision 014: Scalable Vector Brand Assets
- **Date:** November 21, 2026
- **Decision:** Brand assets are authored as clean SVG files in `public/brand/logo.svg` and `public/brand/wordmark.svg`.
- **Rationale:** Ensures sharp rendering at any viewport scale and within PDF documents without pixelation or high raster image payloads.

---

## Decision 015: 7-Section Dynamic Examination Architecture & Ordering Question Type
- **Date:** November 23, 2026
- **Decision:** Transition from a flat question list to a 7-section dynamic examination model with 54 questions, 100 marks, 110 minutes duration, and an 8th question type (`ordering`).
- **Rationale:** Grouping questions into dynamic sections mirrors professional certification formats, assists pacing, and supports procedural sequence testing (e.g., HTML skeleton order, CSS cascade specificity hierarchy).

---

## Decision 016: Anonymous Cryptographic Credentials
- **Date:** November 24, 2026
- **Decision:** Eliminate user login accounts and passwords. Replace with an automatic, cryptographically secure **Student Reference Number** (`CI-YYYY-XXXXX`, 32-char alphabet) and **Private Access Code** (`XXXX-XXXX`, 40-bit entropy).
- **Rationale:** Eliminates friction for students taking internal exams, eliminates password management databases, and provides secure, self-service result retrieval.

---

## Decision 017: Memory-Hard RFC 7914 scrypt Hashing & Zero Plaintext Persistence
- **Date:** November 24, 2026
- **Decision:** Never store plaintext access codes in the database, storage files, or application logs. Hash access codes using Node.js native `crypto.scryptSync` ($N=16384, r=8, p=1$) with a fresh 16-byte random salt. Authenticate in constant time using `crypto.timingSafeEqual`.
- **Rationale:** Protects access codes against offline GPU/ASIC rainbow table attacks and protects candidate scorecards against credential compromise.

---

## Decision 018: Two-Stage Instructor Assessment Lifecycle
- **Date:** November 24, 2026
- **Decision:** Enforce a two-stage evaluation lifecycle:
  $$\text{in\_progress} \longrightarrow \text{needs\_manual\_review} \longrightarrow \text{ready\_to\_publish} \longrightarrow \text{published} \underset{\text{reopen}}{\rightleftarrows} \text{under\_review}$$
- **Rationale:** Prevents premature result exposure. An instructor must review all practical challenges and finalize the assessment before it can be published to candidates.

---

## Decision 019: In-Page Submission Confirmation Screen
- **Date:** November 24, 2026
- **Decision:** Upon submission, display an immediate in-page confirmation screen with receipt details and reference numbers instead of routing to an unfinalized score screen.
- **Rationale:** Showing preliminary marks with unreviewed practical challenges counted as 0 causes student confusion and panic. The confirmation screen assures students their work is saved and directs them to check `/check-result` once published.

---

## Decision 020: Standalone Result Access Portal (`/check-result`) with Rate Limiting
- **Date:** November 24, 2026
- **Decision:** Candidates access their scorecards through a dedicated portal at `/check-result` using their Student Reference Number and Private Access Code, protected by rate limiting (max 5 failed attempts per 15 min).
- **Rationale:** Provides a secure, branded self-service portal for students while preventing brute-force guessing of access codes.

---

## Decision 021: Persistence Isolation Between Automated Test Runs and Development Data
- **Date:** November 24, 2026
- **Decision:** Vitest automated test runs are kept in-memory (`if (process.env.VITEST) return;` in persistence handlers) so test fixtures never pollute `.data/exams.json` or `.data/submissions.json`.
- **Rationale:** Running tests repeatedly previously appended throwaway test submissions and exams to the development storage, cluttering the instructor dashboard. Test isolation ensures clean data hygiene.
