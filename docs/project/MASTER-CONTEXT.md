# Code Impact Exam — Master Context

> **This is the permanent source of truth for the entire project. Read this file at the start of every implementation session.**

---

## 1. Product Identity

- **Product name:** Code Impact Exam
- **Brand:** Code Impact
- **Never use** "Code Impact Academy" anywhere — not in branding, titles, headers, footers, reports, PDFs, interface text, documentation, or generated content.

## 2. Product Vision

A lightweight, focused, interactive technical examination application for internal use at Code Impact. It assesses students learning frontend development (HTML & CSS only, for the initial version).

### Three primary responsibilities

1. **Excellent question preparation** — Instructor prepares examinations from questions derived from the teaching notes. AI-generated questions require manual approval before publication. Manual question creation must also be supported.
2. **Excellent interactive examination** — Students open a shareable link, enter basic details (no accounts), and take the examination in a smooth, responsive interface.
3. **Meaningful performance reports** — After submission, the system evaluates answers deterministically and generates downloadable PDF reports for both the student and the instructor.

## 3. Curriculum Restrictions

- **Source of truth:** The `notes copy/` directory (18 markdown files, day-00 through day-15, plus supplementary reference files).
- **Examinable subjects (initial version):** HTML and CSS only.
- **JavaScript is explicitly excluded** from the examination scope.
- Every question must trace back to a specific heading/section in the notes.
- Never invent concepts, test undocumented syntax, or expand the syllabus.
- Concepts mentioned but insufficiently explained in the notes should be flagged, not examined.

## 4. Approved Features

| Area | Features |
|---|---|
| Question preparation | Select topics → generate/create questions → review → edit → approve/reject → configure exam → publish |
| Examination access | Link-based, no student accounts. Collect name (required), email (optional), student ID (optional). |
| Examination interface | Landing page, instructions, timer, navigation, answered/unanswered indicators, mark-for-review, autosave, code editor, HTML/CSS preview, submission confirmation |
| Evaluation | Deterministic scoring. Distinguish auto-gradable from manually-gradable. |
| Reports | Student performance PDF, instructor PDF. Professional design with Code Impact branding. |
| Question types (MVP) | Single-choice MCQ, multiple-select MCQ, predict the output, find the error, code completion, match the following, small practical coding challenges |

## 5. Explicitly Excluded Features

Do **not** implement any of these:

- Student login / registration / accounts
- Multiple user roles
- Attendance tracking
- Course management
- Payment / subscription systems
- Proctoring / live monitoring
- Chatbots
- Email delivery of reports
- Google Drive integration
- Advanced batch analytics
- Complex administration panels
- Separate backend frameworks (NestJS, etc.)
- Docker, Redis, message queues, microservices
- Learning management system features
- Unnecessary AI integrations

## 6. Technical Direction

| Component | Choice |
|---|---|
| Framework | Next.js (App Router) |
| Language | TypeScript |
| UI | React + Tailwind CSS + shadcn/ui |
| Database | Supabase PostgreSQL |
| Hosting | Vercel |
| Code editor | Monaco Editor (or suitable lightweight alternative) |
| PDF generation | Suitable library (e.g., @react-pdf/renderer or jsPDF) |
| CSS | Tailwind CSS |

### Architectural restrictions

- No NestJS, separate VPS, Docker, Redis, message queues, or microservices.
- Use Next.js server-side functionality (API routes / Server Actions) for protected operations.
- Keep the database schema small and focused.
- Never expose secrets or database credentials in frontend code.

## 7. Important Engineering Rules

1. **Curriculum fidelity** — Questions must be traceable to source notes.
2. **Manual approval** — AI-generated questions are never auto-published.
3. **Deterministic evaluation** — All scores calculated by code, never by an LLM.
4. **Answer persistence** — Answers survive page refreshes.
5. **Duplicate submission prevention** — Server is authoritative for submission status.
6. **Student data isolation** — Students must never see correct answers or other students' data.
7. **Instructor protection** — Protected interface with simple, secure access mechanism.
8. **Source material preservation** — Never modify the `notes copy/` directory.

## 8. Working Methodology

### Session protocol

1. Read `MASTER-CONTEXT.md`.
2. Read `PROGRESS.md`.
3. Read relevant technical documentation.
4. Inspect actual implementation before modifying.

### Phase sequence

| Phase | Focus |
|---|---|
| 0 | Project discovery (current) |
| 1 | Assessment design |
| 2 | Product & technical design |
| 3 | Application implementation |
| 4 | Evaluation & reporting |
| 5 | Persistence & deployment |

Do not jump ahead without validating the previous phase.

---

> **When a future instruction conflicts with this context, identify the conflict and ask for clarification.**
