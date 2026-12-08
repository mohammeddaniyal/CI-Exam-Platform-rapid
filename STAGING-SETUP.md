# Staging Deployment & Database Initialization Guide

> **Safety Warning:** Never point staging deployments or database scripts at production Supabase (`CI-Exam-Portal-V1`) or push this branch to `main`. Initialize a completely new, empty Supabase project for staging.

---

## 1. Environment Topology

| Environment | Git Branch | Vercel Project | Supabase Project |
| :--- | :--- | :--- | :--- |
| **Production** | `main` | Existing Production Vercel | Existing Production Supabase (untouched) |
| **Staging** | `feature/temporary-bba-c-bca-exams` | New Staging Vercel Project | New Staging Supabase Project |

---

## 2. Step 1 — Initialize a Fresh Staging Supabase Project

1. In Supabase Dashboard, create a **new project** (e.g., `CI-Exam-Portal-Staging`).
2. Copy the staging project's:
   - Project URL (`NEXT_PUBLIC_SUPABASE_URL`)
   - Publishable / Anon Key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
   - Service Role Secret Key (`SUPABASE_SERVICE_ROLE_KEY`)
3. Apply all **10 migrations in exact chronological filename order** via Supabase CLI (`supabase link --project-ref <staging-ref>` + `supabase db push`) OR by executing each file in Supabase SQL Editor:
   1. `supabase/migrations/20261124000001_initial_schema.sql`
   2. `supabase/migrations/20261128000001_live_session_control.sql`
   3. `supabase/migrations/20261129000001_security_hardening_columns.sql`
   4. `supabase/migrations/20261129000002_production_schema_alignment.sql`
   5. `supabase/migrations/20261129000003_transactional_rpcs.sql`
   6. `supabase/migrations/20261129000004_table_grants.sql`
   7. `supabase/migrations/20261203000001_sec01_answer_and_publish_hardening.sql`
   8. `supabase/migrations/20261208000001_descriptive_and_bba_support.sql`
   9. `supabase/migrations/20261208000002_exam_sessions_and_instructors.sql`
   10. `supabase/migrations/20261208000003_student_identity_shuffle_recovery_and_bba_v2.sql`

### What This Initializes Automatically
- All core exam tables, session control/event/intervention tables, `rate_limit_buckets`, `instructors` (seeded with `inst-daniyal` and `inst-sachin`), `exam_sessions`, and `students` with strict `service_role` RLS & grants.
- All transactional RPCs including `fn_save_student_answer`, `fn_finalize_grading`, `fn_publish_result`, `fn_start_exam_session`, `fn_regenerate_exam_session_credentials`, `fn_close_exam_session`, `fn_find_or_create_student_profile`, `fn_verify_student_identity`, `fn_authorize_attempt_recovery`, `fn_start_session_submission`, and `fn_start_submission`.

---

## 3. Step 2 — Seed Staging Question Catalog & Published Exams

Once migrations succeed, seed the 105 static questions and active published exam blueprints (`exam-html-css-foundations` and `exam-bba-ai-digital-skills-v2`) into the staging Supabase database:

```bash
# Point temporary shell variables strictly at STAGING (do NOT modify production)
NEXT_PUBLIC_SUPABASE_URL="https://<staging-ref>.supabase.co" \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="<staging-publishable-key>" \
SUPABASE_SERVICE_ROLE_KEY="<staging-service-role-key>" \
npm run db:sync:supabase
```

- Expected output: `Questions synced: 105` and published exam blueprints synced without errors (`exam-bba-ai-digital-skills-v2` at **100 marks**: 40 MCQs = 70 marks, 5 descriptive `BBA-D41`..`BBA-D45` × 6 = 30 marks, 40 passing marks).
- Note: Even if skipped manually, `SupabasePostgresAdapter.ensureCatalogSeeded()` detects blueprint `total_marks` parity mismatches and self-syncs updated static weights on the first server request without altering completed historical 90-mark submissions.

---

## 4. Step 3 — Create & Configure Staging Vercel Project

- **Git Branch:** `feature/temporary-bba-c-bca-exams`
- **Framework Preset:** `Next.js`
- **Root Directory:** `.`
- **Build Command:** `npm run build` (default)
- **Install Command:** `npm ci` (default)
- **Node.js Runtime:** `20.x` (or `22.x` matching local environment)

### Required Vercel Staging Environment Variables

Generate strong random secrets locally:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Configure these variables in the Vercel Staging Project settings (**Environment: Preview / Production for staging project**):

| Variable | Required | Rules / Notes |
| :--- | :--- | :--- |
| `NODE_ENV` | Automatic (`production` on Vercel) | Automatically set during Vercel builds |
| `NEXT_PUBLIC_APP_URL` | Recommended | Your staging Vercel URL (`https://<staging-domain>.vercel.app`) |
| `NEXT_PUBLIC_SUPABASE_URL` | **Required** | Staging Supabase project HTTPS URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Required** | Staging Supabase publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Required (Server-only)** | Staging Supabase service-role secret key |
| `PERSISTENCE_DRIVER` | **Required** | Set to `supabase` |
| `AUTH_SECRET` | **Required (Server-only)** | `>= 32` random non-placeholder characters |
| `INSTRUCTOR_ACCESS_KEY` | **Required (Server-only)** | `>= 12` random non-placeholder characters (shared portal fallback) |
| `INSTRUCTOR_KEY_DANIYAL` | **Required for Session Actions** | `>= 12` random characters (grants `inst-daniyal` session ownership) |
| `INSTRUCTOR_KEY_SACHIN` | **Required for Session Actions** | `>= 12` random characters (grants `inst-sachin` session ownership) |
| `INSTRUCTOR_SESSION_SECRET` | Optional | If set, must be `>= 32` characters (defaults to `AUTH_SECRET`) |
| `ALLOW_SUPABASE_TEST_RESET` | Optional / Safety | Set to `false` |
| `SUPABASE_INTEGRATION_TEST` | Optional / Safety | Set to `0` |

Optional rate-limit overrides (defaults shown in `.env.example`):
`INSTRUCTOR_AUTH_MAX_ATTEMPTS=5`, `INSTRUCTOR_AUTH_WINDOW_MINUTES=15`, `RESULT_VERIFY_MAX_ATTEMPTS=5`, `RESULT_VERIFY_IP_MAX_ATTEMPTS=20`, `RESULT_VERIFY_WINDOW_MINUTES=15`, `SESSION_JOIN_MAX_ATTEMPTS=5`, `SESSION_JOIN_IP_MAX_ATTEMPTS=20`, `SESSION_JOIN_WINDOW_MINUTES=15`.

---

## 5. Step 4 — Post-Deploy Staging Smoke Test

1. **Database & Secret Readiness:** Hit `GET https://<staging-domain>/api/health/supabase`.
   - Confirm HTTP `200`, `"status": "healthy"`, `"serviceRoleConfigured": true`, `"productionAuthReady": true`, `"productionDatabaseReady": true`, `"driver": "supabase"`.
2. **Homepage & Access Gates:** Visit `/`.
   - Confirm dark navy `#0A1A2B` header with Code Impact wordmark and no direct public exam start links.
   - Verify visiting `/exam/exam-bba-ai-digital-skills-v2` directly shows the invitation-required screen.
3. **Demo Mode Disabled:** Sign in to `/instructor/login` using `INSTRUCTOR_KEY_DANIYAL` or `INSTRUCTOR_KEY_SACHIN`.
   - Confirm `/instructor/sessions` does **not** render the local Demo Mode button, and `POST /api/instructor/sessions/demo` returns `403`.
4. **End-to-End BBA Examination Flow:**
   - Create and start a session for `exam-bba-ai-digital-skills-v2`.
   - Open `/join/[invitationToken]`, enter session access code, full name, and enrollment number.
   - Record Student Reference & Private Access Code, begin exam, test MCQ + Section 9 descriptive autosave, confirm server limit enforcement, and submit.
   - Grade descriptive items (`BBA-D41`..`BBA-D45`, **6 marks each**) via `/instructor/submissions/[id]`, finalize grading, and publish result.
   - Verify score (**40 / 100** passing threshold) and download both Student Diagnostic Scorecard PDF and Instructor Audit PDF via `/check-result` and instructor view, confirming the embedded `#0A1A2B` wordmark header and signature image render cleanly.
5. **Live Monitoring & Batch Filtering:** Open `/instructor/monitor` (from navbar), select a batch session from `/instructor/sessions` -> `Live Monitor` (`?sessionId=...`), and confirm joined candidates show `Waiting`/`Active`, enrollment number, progress out of 45, last heartbeat/activity, and submission status updates via 10s polling.
