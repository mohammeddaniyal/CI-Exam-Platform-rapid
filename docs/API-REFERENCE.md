# Code Impact Exam — REST API Reference

**Authoritative Technical Reference: Endpoints, Request Schemas, and Response Formats**

---

## 1. Overview & Conventions

- **Base Path:** `/api`
- **Content-Type:** `application/json` (except PDF report downloads: `application/pdf`)
- **Error Format:** Standardized JSON error response:
  ```json
  {
    "error": "Descriptive message detailing the validation or processing failure"
  }
  ```
- **Security Principles:**
  - Client payloads during active examinations NEVER include correct answers, explanation text, or option correctness flags.
  - Candidate access codes are hashed using `scrypt` and are NEVER returned in subsequent API responses.
  - Candidate result lookups are protected by constant-time verification and brute-force rate-limiting.
  - All instructor routes (`GET/POST /api/exams`, `PUT /api/exams/[id]`, `GET /api/submissions`, `POST /api/submissions/[id]/grade`, `GET /api/reports/[submissionId]?type=instructor`, and full audit details on `GET /api/submissions/[id]`) require a valid server-signed `ci_instructor_auth` `HttpOnly` cookie and return `401 Unauthorized` when missing or expired.

---

## 1A. Instructor Authentication API

### 1A.1 Check Instructor Session Status
- **Route:** `GET /api/instructor/auth`
- **Response (200 OK):**
  ```json
  {
    "authenticated": false,
    "configured": true
  }
  ```

### 1A.2 Authenticate Instructor with Access Key
- **Route:** `POST /api/instructor/auth`
- **Rate Limit:** Max 5 failed attempts per 15-minute window per client IP (`429 Too Many Requests`).
- **Request Body:** `{ "accessKey": "..." }`
- **Response (200 OK):** Sets signed `ci_instructor_auth` `HttpOnly` cookie (`SameSite=Lax`, `Secure` in production) and returns `{ "authenticated": true }`.
- **Errors:** `400 Bad Request` (missing key), `401 Unauthorized` (invalid key), `429 Too Many Requests` (rate limit locked), `503 Service Unavailable` (`INSTRUCTOR_ACCESS_KEY` unconfigured in production).

### 1A.3 Sign Out Instructor
- **Route:** `DELETE /api/instructor/auth`
- **Response (200 OK):** Clears `ci_instructor_auth` cookie and returns `{ "authenticated": false }`.

---

## 2. Examinations API

### 2.1 List All Examinations (Instructor Only — Requires `ci_instructor_auth`)
- **Route:** `GET /api/exams`
- **Description:** Returns all examinations stored in the repository. Returns `401 Unauthorized` without a valid instructor session cookie.
- **Response (200 OK):**
  ```json
  {
    "exams": [
      {
        "id": "ci-fe-01",
        "title": "Code Impact Frontend Engineering Final Examination",
        "description": "Comprehensive HTML & CSS Examination",
        "durationMinutes": 110,
        "totalMarks": 100,
        "passingPercentage": 60,
        "status": "published",
        "sections": [ ... ]
      }
    ]
  }
  ```

### 2.2 Create New Examination (Instructor Only — Requires `ci_instructor_auth`)
- **Route:** `POST /api/exams`
- **Errors:** `401 Unauthorized` if unauthenticated; `400 Bad Request` if title, duration, or sections are missing.
- **Request Body:**
  ```json
  {
    "title": "HTML & CSS Midterm",
    "description": "Assess basic semantics",
    "instructions": "Answer all questions carefully.",
    "durationMinutes": 60,
    "passingPercentage": 60,
    "sections": [ ... ]
  }
  ```
- **Response (201 Created):** Returns created exam object.
- **Errors:** `400 Bad Request` if title, duration, or sections are missing.

### 2.3 Get Student Examination Payload / Lightweight Summary
- **Route:** `GET /api/exams/[id]` (optional query: `?summary=1`)
- **Description:**
  - Default (`GET /api/exams/[id]`): Returns the full sanitized exam payload specifically prepared for active testing (`/exam/[id]/take`). Correct answers, canonical ordering sequences, and explanations are stripped.
  - Summary mode (`GET /api/exams/[id]?summary=1`): Returns lightweight landing metadata (`examId`, `title`, `description`, `instructions`, `durationMinutes`, `totalMarks`, `questionCount`, section counts, availability, pause state, and Focus Mode disclosure) without the full question bank array.
- **Response (200 OK):**
  ```json
  {
    "session": {
      "exam": {
        "id": "ci-fe-01",
        "title": "Code Impact Frontend Engineering Final Examination",
        "durationMinutes": 110,
        "totalMarks": 100,
        "sections": [ ... ]
      },
      "questions": [
        {
          "id": "HTML-D01-S02-001",
          "statement": "What is the purpose of <!DOCTYPE html>?",
          "type": "single-choice",
          "options": [
            { "id": "opt-1", "text": "Declares HTML5 document type" }
          ],
          "marks": 1
        }
      ]
    }
  }
  ```

### 2.4 Update, Configure & Control Examination (Instructor Only — Requires `ci_instructor_auth`)
- **Route:** `PUT /api/exams/[id]`
- **Actions:**
  - `{ "action": "publish" }`: Publishes examination.
  - `{ "action": "update_settings", "settings": { ... } }`: Updates timing, availability (`accessEnabled`, `startsAt`, `endsAt`), instructions, `pausePolicy`, heartbeat intervals, and `focusMode`. Rejects structural `questionIds`/`sections` edits once student attempts exist (`409 Conflict`) unless paused with `confirmStructuralChange: true` + `structuralChangeReason`.
  - `{ "action": "pause", "reason": "..." }` / `{ "action": "resume", "reason": "..." }`: Globally pauses or resumes the examination and shifts frozen deadlines under `freeze_timer`.
  - `{ "action": "extend_global_time", "additionalMinutes": 10, "reason": "..." }`: Extends `effectiveDeadlineAt` across all non-terminal sessions.
  - `{ "action": "close", "reason": "..." }`: Closes examination and disables new student entry.

### 2.5 Lightweight Examination Settings Snapshot (Instructor Only — Requires `ci_instructor_auth`)
- **Route:** `GET /api/exams/[id]/settings`
- **Description:** Returns `{ exam, config, availability, overview }` (`totalRegistered`, `activeCount`, `pausedCount`, `suspendedCount`) for `/instructor/exams/[id]/settings` without loading student sessions, event feeds, or running deadline expiration sweeps (`401 Unauthorized` without instructor session).

### 2.6 Live Examination Monitor Snapshot (Instructor Only — Requires `ci_instructor_auth`)
- **Route:** `GET /api/exams/[id]/monitor`
- **Description:** Returns `{ exam, config, availability, overview, sessions, recentEvents }` for polling dashboards (`401 Unauthorized` without instructor session).

---

## 2A. Live Student Session & Individual Control APIs

### 2A.1 Student Session Lifecycle, Heartbeats & Focus Mode
- **Authentication:** Requires `ci_attempt_auth` HttpOnly cookie (or `ci_instructor_auth` for `GET`). Missing/invalid cookie returns `401 Unauthorized`.
- **Active-Tab Ownership:** Once `activeTabToken` is claimed, `tabId` is mandatory on `enter`, `heartbeat`, and `violation` (`403` missing, `409` superseded); only `claim_tab` transfers ownership.
- **Route:** `GET /api/submissions/[id]/session?tabId=...`
- **Route:** `POST /api/submissions/[id]/session`
- **Actions:**
  - `{ "action": "enter", "tabId": "...", "rulesAcknowledged": true, "fullscreenActive": true }`: Transitions `waiting -> active` and locks `activeTabToken` (never silently overwrites another tab's claim).
  - `{ "action": "heartbeat", "tabId": "..." }`: Refreshes `lastHeartbeatAt`, recovers `disconnected -> active`, and detects tab conflicts or expired deadlines.
  - `{ "action": "claim_tab", "tabId": "..." }`: Transfers active ownership to current tab (`Continue Examination in This Tab`).
  - `{ "action": "violation", "type": "tab_hidden" | "tab_visible" | "fullscreen_exited" | "fullscreen_entered" | "navigation_attempt", "tabId": "...", "incidentId": "..." }`: Logs focus/navigation events cleanly (navigation attempts are logged with `countedAsViolation: false` and never trigger penalties).
  - `{ "action": "navigation_attempt", "tabId": "...", "trigger": "...", "incidentId": "..." }`: Records an intercepted browser Back/Forward/shortcut attempt (`countedAsViolation: false`) without affecting `violationCount`, answers, or deadline.

### 2A.2 Individual Instructor Interventions & Private Notes (Instructor Only — Requires `ci_instructor_auth`)
- **Route:** `GET /api/submissions/[id]/control`: Returns `{ submission, exam, snapshot, events, interventions, instructorNotes }`.
- **Route:** `POST /api/submissions/[id]/control`
- **Actions:**
  - `{ "action": "extend_time", "additionalMinutes": 10, "reason": "..." }`
  - `{ "action": "suspend", "reason": "..." }` / `{ "action": "resume", "reason": "..." }`
  - `{ "action": "force_submit", "confirm": true, "reason": "..." }`
  - `{ "action": "disqualify", "confirm": true, "reason": "..." }`
  - `{ "action": "add_note", "note": "..." }` (`instructorNotes` are never returned by student endpoints).

---

## 3. Submissions API

### 3.1 List Submissions (Instructor Only — Requires `ci_instructor_auth`)
- **Route:** `GET /api/submissions`
- **Query Parameters:** `examId` (optional filter)
- **Description:** Returns lightweight submission list summaries for `/instructor/submissions` (`id`, `examId`, `studentReference`, `studentName`, `studentEmail`, `studentId`, `startedAt`, `submittedAt`, `status`, `evaluationStatus`, `isPendingReview`, `sessionStatus`, `flaggedForReview`, `violationCount`, `marksObtained`, `autoMarksObtained`, `manualMarksObtained`, `totalMarks`, `percentage`, `passed`, `resultVersion`, `publishedAt`). Omits heavy/sensitive fields (`answers`, `practicalGrades`, `interventions`, `instructorNotes`, `accessCodeHash`, `accessCodeSalt`, `activeTabToken`). Returns `401 Unauthorized` without a valid instructor session.
- **Response (200 OK):**
  ```json
  {
    "submissions": [
      {
        "id": "sub-1234567890",
        "examId": "ci-fe-01",
        "studentName": "Jane Doe",
        "studentReference": "CI-8492-3104",
        "status": "submitted",
        "evaluationStatus": "needs_manual_review",
        "marksObtained": 78,
        "startedAt": "2026-11-25T10:00:00Z"
      }
    ]
  }
  ```

### 3.2 Start Examination Submission
- **Route:** `POST /api/submissions`
- **Description:** Commences an examination session. Automatically generates a cryptographically unique Student Reference Number and Private Access Code.
- **Request Body:**
  ```json
  {
    "examId": "ci-fe-01",
    "studentName": "Alex Morgan",
    "studentEmail": "alex@example.com",
    "clientAttemptKey": "optional-uuid-for-idempotent-retries"
  }
  ```
- **Response (201 Created):**
  ```json
  {
    "submission": {
      "id": "sub-9876543210",
      "examId": "ci-fe-01",
      "studentName": "Alex Morgan",
      "studentReference": "CI-4920-8193",
      "status": "in_progress"
    },
    "studentReference": "CI-4920-8193",
    "accessCode": "AB39K82F",
    "isExistingAttempt": false
  }
  ```
  *(Note: `accessCode` is returned exactly once during initialization).*

### 3.3 Get Submission Details (Scoped by Role)
- **Route:** `GET /api/submissions/[id]` (optional query: `?tabId=...` or header `x-session-tab-id`)
- **Authentication:** Requires `ci_instructor_auth`, `ci_attempt_auth` (for unpublished in-progress/under-evaluation attempts), or signed `ci_result_auth` (for published scorecards). Unauthenticated callers receive `401 Unauthorized`. Published requests holding only `ci_attempt_auth` receive `403 Forbidden` until credential verification issues `ci_result_auth`.
- **Description:**
  - When authenticated with `ci_instructor_auth`: returns full `{ submission, exam, report }` for instructor review.
  - When authenticated as attempt owner while unpublished: returns in-progress/pending status metadata, saved answers, and tab-aware `session` snapshot (strips `exam`, `report`, `practicalGrades`, and scores).
  - When published and authorized with `ci_result_auth`: returns published summary + section breakdown only (no canonical answer keys or explanations).
- **Response (200 OK):**
  ```json
  {
    "submission": { ... },
    "exam": { ... },
    "report": { ... }
  }
  ```

### 3.4 Autosave Answer
- **Route:** `PATCH /api/submissions/[id]`
- **Description:** Debounced autosave endpoint called by candidate UI during exam navigation.
- **Request Body:**
  ```json
  {
    "questionId": "HTML-D01-S02-001",
    "value": "opt-1",
    "markedForReview": false
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "submission": { ... }
  }
  ```

### 3.5 Finalize Candidate Submission
- **Route:** `POST /api/submissions/[id]`
- **Description:** Finalizes the candidate's active examination attempt. Executes deterministic auto-grading on objective questions.
- **Request Body:**
  ```json
  {
    "action": "submit"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "submission": {
      "id": "sub-9876543210",
      "status": "submitted",
      "evaluationStatus": "needs_manual_review",
      "autoMarksObtained": 68.0,
      "submittedAt": "2026-11-25T11:45:00Z"
    }
  }
  ```

---

## 4. Evaluation & Instructor Grading API

### 4.1 Instructor Grading Actions (Instructor Only — Requires `ci_instructor_auth`)
- **Route:** `POST /api/submissions/[id]/grade`
- **Description:** Handles practical rubric grading, evaluation finalization, publication, reopening, and credential regeneration. Returns `401 Unauthorized` without a valid instructor session.

#### A. Grade Practical Question (Rubric):
- **Request Body:**
  ```json
  {
    "questionId": "HTML-D04-S01-001",
    "criteriaMarks": {
      "form-tag": 1,
      "label-binding": 1,
      "email-type": 1,
      "required-attr": 1,
      "submit-button": 1
    },
    "feedback": "Flawless semantic structure and form accessibility."
  }
  ```
- **Response (200 OK):** Returns updated submission and report.

#### B. Finalize Grading:
- **Request Body:**
  ```json
  {
    "action": "finalize"
  }
  ```
- **Response (200 OK):** Sets `evaluationStatus: 'ready_to_publish'`.

#### C. Publish Result:
- **Request Body:**
  ```json
  {
    "action": "publish"
  }
  ```
- **Response (200 OK):** Sets `evaluationStatus: 'published'` and unlocks candidate access.

#### D. Reopen Result:
- **Request Body:**
  ```json
  {
    "action": "reopen",
    "reason": "Re-checking candidate grid alignment per appeal"
  }
  ```
- **Response (200 OK):** Returns submission to `needs_manual_review`.

#### E. Regenerate Access Code (Emergency Support):
- **Request Body:**
  ```json
  {
    "action": "regenerate_access_code"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "submission": { ... },
    "newAccessCode": "K92L84PQ"
  }
  ```

---

## 5. Candidate Result Verification API

### 5.1 Verify Credentials & Fetch Official Result
- **Route:** `POST /api/results/verify`
- **Description:** Allows candidates to securely verify their Student Reference Number and Private Access Code using constant-cost async `scrypt` verification. Upon published verification, issues an HMAC-SHA256 `ci_result_auth` `HttpOnly` cookie bound to `(submissionId, resultVersion, exp)`.
- **Rate Limit:** Dual-bucket protection: max 5 failed attempts per `(clientIp, reference)` AND max 20 failed attempts per `clientIp` per 15-minute window (`429 Too Many Requests` + `Retry-After`, generic error wording; backed by PostgreSQL `public.rate_limit_buckets` under `supabase` persistence driver and prioritizing `x-vercel-forwarded-for`).
- **Request Body:**
  ```json
  {
    "studentReference": "CI-8492-3104",
    "accessCode": "AB39K82F"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "verified": true,
    "status": "published",
    "submission": {
      "studentName": "Alex Morgan",
      "studentReference": "CI-8492-3104",
      "marksObtained": 88.0,
      "totalMarks": 100.0,
      "percentage": 88.0,
      "passed": true,
      "publishedAt": "2026-11-25T14:00:00Z"
    },
    "exam": {
      "title": "Code Impact Frontend Engineering Final Examination"
    },
    "report": {
      "sections": [ ... ],
      "categoryScores": { ... }
    }
  }
  ```
- **Errors:**
  - `400 Bad Request`: Missing reference or code.
  - `403 Forbidden`: Credentials valid, but result evaluation is still pending.
  - `429 Too Many Requests`: Rate limit exceeded.

---

## 6. Official PDF Reports API

### 6.1 Download Performance Report (PDF)
- **Route:** `GET /api/reports/[submissionId]?type=student|instructor`
- **Description:** Generates and streams an official Code Impact PDF report.
- **Security Check:**
  - If `type=student`: Requires valid HMAC-signed `ci_result_auth` `HttpOnly` cookie matching `submissionId` and current `resultVersion` (or valid `ci_instructor_auth` instructor session), returning `401 Unauthorized` when missing/invalid/expired/reopened-stale, and `403 Forbidden` if disqualified or unpublished.
  - If `type=instructor`: Requires valid `ci_instructor_auth` instructor session cookie (`401 Unauthorized` otherwise).
- **Response (200 OK):**
  - `Content-Type`: `application/pdf`
  - `Content-Disposition`: `attachment; filename="Code-Impact-Student-Report-Alex_Morgan-sub-123.pdf"`

---

## 7. Health & Persistence Diagnostics API

### 7.1 Verify Supabase & Persistence Configuration
- **Route:** `GET /api/health/supabase`
- **Description:** Non-destructive health check verifying public Supabase configuration, service reachability, PostgreSQL schema readiness, and non-secret runtime persistence/security flags (`persistence: { driver, isProductionMode, serviceRoleConfigured, productionAuthReady, productionDatabaseReady }`). Never leaks URLs, keys, or secrets.
- **Status Codes:** `200 OK` when Supabase Auth responds (`healthy` or `service_reachable_no_tables`); `503 Service Unavailable` when unconfigured or unreachable.
