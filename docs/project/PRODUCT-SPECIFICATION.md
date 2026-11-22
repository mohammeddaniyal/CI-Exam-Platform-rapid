# Code Impact Exam — Product Specification

---

## 1. Instructor Workflow

### Question Preparation

1. Log in to the instructor interface (simple password-based access).
2. Browse the question bank — filter by domain, topic, difficulty, status.
3. Create new questions:
   - **Manual:** Fill in the question form (statement, type, options, answer, source reference, etc.)
   - **AI-assisted:** Select a topic/concept from the curriculum → generate candidate questions → review individually → edit if needed → approve or reject.
   - **Import:** Upload a JSON file of questions matching the data structure.
4. Edit existing draft or approved questions.
5. Archive questions no longer needed.

### Examination Creation

1. Create a new examination:
   - Title
   - Description / instructions
   - Duration (minutes)
   - Passing percentage (optional)
   - Partial credit configuration
2. Select questions from the approved question bank.
3. Configure question order (manual or randomized).
4. Review the complete examination.
5. Publish → generates a unique shareable link.
6. Share the link with students.

### Post-Examination

1. View list of submissions for each examination.
2. Review individual student submissions.
3. Mark practical questions manually (if any).
4. Download the instructor report (PDF) for each student.
5. View aggregate statistics (basic: average score, pass rate, topic breakdown).

---

## 2. Student Workflow

### Taking an Examination

```
Open link → Landing page → Enter details → Read instructions
    → Start examination → Answer questions → Submit → View/download report
```

1. **Open the examination link** in a browser.
2. **Landing page** shows: examination title, description, duration, number of questions, total marks.
3. **Enter details:** Name (required), Email (optional), Student ID (optional).
4. **Instructions page:** Read examination rules, confirm readiness.
5. **Start the examination:**
   - Countdown timer begins.
   - Question navigation panel shows all questions (numbered).
   - Answer questions in any order.
   - Indicators show: answered (green), unanswered (default), marked for review (orange).
   - Answers auto-save on change.
   - Code editor available for practical and code-completion questions.
   - HTML/CSS preview in sandboxed iframe for practical questions.
6. **Submit:**
   - Confirmation dialog before final submission.
   - Prevent duplicate submissions.
   - Timer expiry triggers auto-submission.
7. **Results page:**
   - Score summary (marks obtained, total, percentage).
   - Download student performance report (PDF).

### Reliability guarantees

- Answers persist through page refreshes (stored server-side or in local storage with server sync).
- Submission is finalized server-side.
- Network interruption: local answers preserved, synced when connection resumes.
- After submission, the student can still download their report from the results page.

---

## 3. Examination Lifecycle

```
┌─────────┐     ┌───────────┐     ┌──────────┐     ┌──────────────┐
│  Draft   │────▶│ Published │────▶│  Active  │────▶│   Closed     │
│          │     │ (link     │     │ (students│     │ (no new      │
│          │     │  ready)   │     │  taking) │     │  submissions)│
└─────────┘     └───────────┘     └──────────┘     └──────────────┘
```

| State | Description |
|---|---|
| Draft | Instructor is building the examination, selecting questions |
| Published | Examination is ready; link is active; students can access |
| Active | At least one student is currently taking the examination |
| Closed | Instructor has closed the examination; no new attempts allowed |

The instructor can close an examination manually. Auto-closing based on a deadline is a potential enhancement but not required for MVP.

---

## 4. Reporting Requirements

### Student Performance Report (PDF)

| Section | Contents |
|---|---|
| Header | Code Impact logo/branding, report title, generation date |
| Student info | Name, email (if provided), student ID (if provided) |
| Examination info | Title, date taken, duration used, total questions |
| Score summary | Total marks, marks obtained, percentage, pass/fail (if threshold set) |
| Answer summary | Correct count, incorrect count, unanswered count |
| Question-wise analysis | For each question: question text (abbreviated), student's answer, correct answer, marks awarded, ✓/✗ indicator |
| Topic-wise performance | Table showing each topic, questions attempted, marks available, marks obtained, percentage |
| Practical coding results | Code submitted, evaluation notes |
| Time analysis | Total time used, time per question (if tracked) |
| Strengths | Topics where student scored ≥ 80% |
| Weak areas | Topics where student scored < 50% |
| Revision recommendations | Based on weak areas, suggest reviewing specific notes (source files) |

### Instructor Report (PDF)

| Section | Contents |
|---|---|
| Header | Code Impact branding, report title |
| Student details | Name, email, student ID |
| Examination details | Title, date, duration, total marks |
| Complete answer review | For each question: full question text, expected answer, actual student answer, marks awarded, evaluation notes |
| Code submissions | Full code submitted for practical questions |
| Practical evaluation | Criteria checklist, marks per criterion |
| Topic-wise analysis | Same as student report |
| Time analysis | Detailed per-question timing |

### Report design standards

- Professional typography (consistent fonts, sizes)
- Clear section headings with visual hierarchy
- Well-formatted tables (no broken rows across pages)
- Proper page breaks between major sections
- Code Impact branding (consistent header/footer)
- No unnecessary blank space
- No clipped content or overlapping elements
- Color-coded indicators (green for correct, red for incorrect)

---

## 5. Feature Scope Summary

### In Scope (MVP)

- [ ] Instructor authentication (simple password)
- [ ] Question bank management (CRUD + status workflow)
- [ ] AI question generation (optional, requires API key)
- [ ] Manual question creation
- [ ] Question import (JSON)
- [ ] Examination creation and configuration
- [ ] Examination publishing with shareable link
- [ ] Student examination interface (all question types)
- [ ] Code editor with preview (for practical questions)
- [ ] Timer, navigation, autosave
- [ ] Answer submission and duplicate prevention
- [ ] Deterministic evaluation engine
- [ ] Student performance PDF report
- [ ] Instructor PDF report
- [ ] Persistent data storage (Supabase)
- [ ] Responsive design
- [ ] Basic examination statistics

### Out of Scope

- Student accounts / login
- Multiple instructor roles
- Email delivery
- Proctoring / monitoring
- Course management
- Payment systems
- Complex analytics dashboard
- Batch report generation
- API for external integrations
