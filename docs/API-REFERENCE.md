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

### 2.3 Get Student Examination Payload
- **Route:** `GET /api/exams/[id]`
- **Description:** Returns a sanitized exam payload specifically prepared for candidate testing. Correct answers, rubrics, and explanations are stripped.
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

### 2.4 Update / Publish Examination (Instructor Only — Requires `ci_instructor_auth`)
- **Route:** `PUT /api/exams/[id]`
- **Request Body:**
  ```json
  {
    "action": "publish"
  }
  ```
- **Response (200 OK):** Returns updated exam object.

---

## 3. Submissions API

### 3.1 List Submissions (Instructor Only — Requires `ci_instructor_auth`)
- **Route:** `GET /api/submissions`
- **Query Parameters:** `examId` (optional filter)
- **Description:** Returns candidate submissions. Credential hashes and salts are stripped. Returns `401 Unauthorized` without a valid instructor session.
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
- **Route:** `GET /api/submissions/[id]`
- **Description:**
  - When authenticated with `ci_instructor_auth`: returns full `{ submission, exam, report }` for instructor review.
  - When called publicly by the candidate UI: while unpublished, returns only in-progress/pending status metadata and saved answers (strips `exam`, `report`, `practicalGrades`, and scores); when published, returns published summary + section breakdown only (no canonical answer keys or explanations).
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
- **Description:** Allows candidates to securely verify their Student Reference Number and Private Access Code.
- **Rate Limit:** 5 failed attempts per reference number per 15-minute window.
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
  - If `type=student`: Blocked with `403 Forbidden` if result is not published.
  - If `type=instructor`: Requires valid `ci_instructor_auth` instructor session cookie (`401 Unauthorized` otherwise).
- **Response (200 OK):**
  - `Content-Type`: `application/pdf`
  - `Content-Disposition`: `attachment; filename="Code-Impact-Student-Report-Alex_Morgan-sub-123.pdf"`
