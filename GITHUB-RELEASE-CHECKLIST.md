# GitHub Release & Staging Branch Checklist

- **Workspace:** `/Users/aitsmac/exam-application-temporary`
- **Branch:** `feature/temporary-bba-c-bca-exams`
- **Origin:** `https://github.com/mohammeddaniyal/CI-Exam-Platform.git`

---

## 1. Safety Rules Before Staging & Pushing

- [ ] Confirm `pwd` is `/Users/aitsmac/exam-application-temporary` (do **not** touch `/Users/aitsmac/exam-application`).
- [ ] Confirm `git rev-parse --abbrev-ref HEAD` outputs `feature/temporary-bba-c-bca-exams` (never commit to or push `main`).
- [ ] Confirm `.env.local`, `.DS_Store`, `.next/`, `.next-dev/`, `.data/`, `.data-demo/`, `.test-credentials.json`, and `supabase/.temp/` remain untracked/ignored.
- [ ] Run `git diff --check`, `npm run typecheck`, `npm test`, and `npm run build` with 0 errors.

---

## 2. File Classification Review

### Include in Staging Branch Commits
- Core app changes under `src/`, `types/`, `tests/`, `supabase/migrations/`, `next.config.js`, `.gitignore`, `.env.example`.
- Runtime & test-verified assets: `public/brand/logo-wordmark-navy.png`, `logo-text.jpeg` (verified in `tests/final-ui-branding-limits.test.ts`), `BBA-QUESTIONS.json` (verified in `tests/bba-exam.test.ts`), and `question-banks/bba.json` (imported by `src/lib/questions/temporary-bank.ts`).
- Documentation updates: `PROJECT-STATE.md`, `PROGRESS.md`, `DECISIONS.md`, `DEPLOYMENT-READINESS.md`, `STAGING-SETUP.md`, `GITHUB-RELEASE-CHECKLIST.md`.

### Excluded (Untracked Working Notes)
- `EXAMINATION-TEST-PLAN.md` & `IMPLEMENTATION-PLAN.md` (superseded Milestone A planning notes, unreferenced in source/tests)

### Permanently Excluded (`.gitignore`)
- `.env.local`, `.DS_Store`, `src/**/.DS_Store`, `supabase/.DS_Store`, `supabase/.temp/`, `.next/`, `.next-dev/`, `tsconfig.tsbuildinfo`, `next-env.d.ts`, `.data/`, `.data-demo/`, `node_modules/`.

---

## 3. Recommended Logical Commit Sequence

After explicit user approval, stage and commit cleanly in logical groups (all on `feature/temporary-bba-c-bca-exams`):

1. **Database Migrations (`supabase/migrations/`)**
   - `20261208000001_descriptive_and_bba_support.sql`
   - `20261208000002_exam_sessions_and_instructors.sql`
   - `20261208000003_student_identity_shuffle_recovery_and_bba_v2.sql`
2. **BBA Exam Catalog, Descriptive Question Types & Scoring**
   - `src/types/question.ts`, `src/types/exam.ts`
   - `src/data/bba-questions.ts`, `src/data/bba-exam-blueprint.ts`, `src/lib/questions/temporary-bank.ts`, `question-banks/bba.json`
   - `src/lib/evaluation/evaluator.ts`, `src/lib/data/repository-helpers.ts`, `src/lib/data/repository-types.ts`
3. **Sessions, Student Profiles, Shuffling, Attempt Recovery & Demo Mode**
   - `src/lib/security/credentials.ts`, `src/lib/security/instructor-auth.ts`, `src/lib/security/instructor-server.ts`, `src/lib/security/rate-limiter.ts`
   - `src/utils/supabase/admin.ts`, `src/lib/data/exam-repository.ts`, `src/lib/data/adapters/supabase-postgres-adapter.ts`, `src/lib/data/adapters/local-file-adapter.ts`
   - `src/app/api/**`, `src/app/join/**`, `src/app/instructor/**`, `src/app/exam/**`, `src/components/exam/**`, `src/components/instructor/**`, `src/app/page.tsx`
4. **UI Simplification, Wordmark Branding & Vercel Tracing**
   - `public/brand/logo-wordmark-navy.png`, `src/components/brand/logo.tsx`, `src/components/instructor/sign-out-button.tsx`, `src/lib/pdf/report-generator.ts`, `src/lib/pdf/student-report-diagnostics.ts`
   - `src/app/not-found.tsx`, `src/app/check-result/page.tsx`, `src/app/exam/[id]/result/[submissionId]/page.tsx`, `next.config.js`
5. **Tests, Config Templates & Docs**
   - `.gitignore`, `.env.example`, `tests/*.ts`, `PROJECT-STATE.md`, `PROGRESS.md`, `DECISIONS.md` (+ release docs if tracking them)

---

## 4. Push & Deploy Commands (Run Only After Approval)

```bash
# 1. Verify active branch before pushing
git branch --show-current
# Must print: feature/temporary-bba-c-bca-exams

# 2. Push feature branch only (NEVER main)
git push -u origin feature/temporary-bba-c-bca-exams
```

Then link `feature/temporary-bba-c-bca-exams` in the dedicated Vercel Staging project configured per `STAGING-SETUP.md`.
