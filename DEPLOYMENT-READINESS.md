# Code Impact Exam Platform — Deployment Readiness Report

- **Branch:** `feature/temporary-bba-c-bca-exams`
- **Base Commit:** `8e240b145fcbd379581717db5b07fb25611f8346` (`fix(security): prevent practical criteria self-grading and enforce publish gate (SEC-01)`)
- **Target Remote (Original Repo Staging Branch):** `https://github.com/mohammeddaniyal/CI-Exam-Platform.git` (`feature/temporary-bba-c-bca-exams`)
- **Rapid Deployment Remote:** `https://github.com/mohammeddaniyal/CI-Exam-Platform-rapid.git` (`main` pushed from `feature/temporary-bba-c-bca-exams`)
- **Verdict:** **READY AFTER MANUAL CONFIGURATION** (Requires creating the dedicated staging Supabase project, applying the 10 SQL migrations, configuring Vercel environment variables including personal instructor keys, and verifying Git staging choices before pushing.)

---

## 1. Architecture & Staging Isolation Guarantees

- **Strict Staging Separation:** Staging deploys from `feature/temporary-bba-c-bca-exams` to a **dedicated staging Vercel project** and a **brand-new staging Supabase project**. Never link staging to production Supabase credentials, and never merge or push this branch to `main`.
- **Persistence Enforcement:** `getActivePersistenceDriver()` in `src/utils/supabase/admin.ts` mandates `PERSISTENCE_DRIVER=supabase` whenever `NODE_ENV=production` or `VERCEL=1`, throwing immediately if `"file"` or `"memory"` is configured.
- **Development Demo Mode Isolation:** `isDevelopmentDemoModeAllowed()` returns `false` whenever `NODE_ENV=production` or `VERCEL=1`. `/api/instructor/sessions/demo` unconditionally returns `403`, and the UI toggle in `/instructor/sessions` is hidden.
- **Test & Reset Guardrails:** `scripts/reset-test-db.ts`, `scripts/seed-test-db.ts`, and `SupabasePostgresAdapter.resetSubmissions()` / `resetExamsToDefault()` fail closed whenever `NODE_ENV=production` or `VERCEL=1`.
- **Direct Registration Blocked:** `POST /api/submissions` and unauthenticated `GET /api/exams/[id]` reject direct non-session access outside Vitest (`403` / `401`). All staging candidates enter via `/join/[invitationToken]` -> `POST /api/sessions/join`.

---

## 2. Deployment Blocker Fixed During Audit

- **`next.config.js` (`outputFileTracingIncludes`):** Added `'./public/brand/logo-wordmark-navy.png'` alongside `'./signature.png'` and `'./public/brand/logo.png'` under `outputFileTracingIncludes['/api/reports/[submissionId]']` so Vercel's serverless bundle includes the Code Impact PDF wordmark image at runtime.

---

## 3. Security & Secret Hygiene Audit

- **Tracked Files:** Zero live Supabase keys, service-role keys, database passwords, or JWTs found in tracked or candidate source files.
- **Git-Ignored Secrets & Artifacts:** `.env.local`, `.data/`, `.data-demo/`, `.test-credentials.json`, `TEST-DATA-GUIDE.md`, `.next/`, `.next-dev/`, `.DS_Store`, `node_modules/`, and `supabase/.temp/` are excluded by `.gitignore` and `supabase/.gitignore`.
- **Server-Only Credential Access:** `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_SECRET`, `INSTRUCTOR_ACCESS_KEY`, `INSTRUCTOR_KEY_DANIYAL`, `INSTRUCTOR_KEY_SACHIN`, and `INSTRUCTOR_SESSION_SECRET` are consumed strictly server-side with `NEXT_PUBLIC_*` reserved only for Supabase URL and publishable key.
- **Credential & Auth Controls:**
  - Candidate result access codes use per-record `scrypt` hashes + salts (`crypto.timingSafeEqual`).
  - Session invitation tokens are SHA-256 hashed; session access codes are `scrypt` hashed.
  - Result verification, invitation join, and instructor auth apply PostgreSQL-backed dual-key rate limiting (`rate_limit_buckets`) in Supabase mode.
  - Result publication and scorecard PDFs enforce `evaluationStatus === 'published'` and complete manual rubric grading via `fn_finalize_grading` and `fn_publish_result`.

---

## 4. Operational Notes & Required Manual Setup

1. **Personal Instructor Keys Required for Session Management:**
   - Logging in with only `INSTRUCTOR_ACCESS_KEY` grants shared-key access (`authMode: 'shared_key'`), which suffices for viewing exams/submissions and grading, but **blocks** creating/starting/closing sessions, verifying students, or authorizing cross-device recovery (`403` from `requireInstructorIdentityApi`).
   - You **must** configure strong (`>= 12` non-placeholder characters) values for `INSTRUCTOR_KEY_DANIYAL` and/or `INSTRUCTOR_KEY_SACHIN` in Vercel staging environment variables.
2. **ESLint Note:** `package.json` defines `typecheck` (`tsc --noEmit`), `test` (`vitest run`), and `build` (`next build`). Standalone `eslint` is not installed as a dependency; TypeScript strict checking (`strict: true`) enforces static safety across the codebase.
3. **Database Migrations & 100-Mark Catalog Sync Before First Staging Traffic:** All 10 SQL migrations in `supabase/migrations/` must be applied sequentially to the fresh staging Supabase database, followed by `npm run db:sync:supabase` (or automatic first-hit seeding via `ensureCatalogSeeded()`) so `exam-bba-ai-digital-skills-v2` and questions reflect the updated **100-mark** breakdown (70 MCQ + 30 descriptive @ 6×5, 40 passing marks). Historical 90-mark submissions (`total_marks = 90`, `status != 'in_progress'`) preserve their 90-mark evaluation rules cleanly.
4. **Live Monitor Polling Behavior:** Instructor Live Monitoring uses explicit 10-second visibility-aware polling plus 1-second local countdown ticks (no WebSocket server required). Ensure `/instructor/monitor` and `/instructor/exams/[id]/monitor?sessionId=...` load cleanly after instructor sign-in.
