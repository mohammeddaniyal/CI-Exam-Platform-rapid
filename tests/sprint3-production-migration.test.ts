import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import {
  getActivePersistenceDriver,
  createAdminClient,
  resetAdminClientForTests,
  setAdminClientForTests,
} from '@/utils/supabase/admin';
import {
  inspectProductionSecurityConfig,
  validateProductionEnvironment,
} from '@/lib/security/config-validation';
import {
  ExamRepository,
  ExamRepositoryError,
  setExamRepositoryAdapterForTests,
} from '@/lib/data/exam-repository';
import { LocalFileExamAdapter } from '@/lib/data/adapters/local-file-adapter';
import { SupabasePostgresAdapter } from '@/lib/data/adapters/supabase-postgres-adapter';
import {
  buildDefaultExamDefinition,
  buildStaticQuestionMap,
  DEFAULT_EXAM_ID,
  toDbSectionId,
} from '@/lib/data/repository-helpers';
import {
  checkInstructorAuthRateLimit,
  clearInstructorAuthRateLimit,
  recordFailedInstructorAuthAttempt,
  resetAllInstructorAuthRateLimits,
  resetAllResultVerifyRateLimits,
} from '@/lib/security/rate-limiter';
import { verifyInstructorAccessKey } from '@/lib/security/instructor-auth';
import { POST as startSubmissionHandler } from '@/app/api/submissions/route';
import {
  GET as getSubmissionHandler,
  PATCH as patchSubmissionHandler,
} from '@/app/api/submissions/[id]/route';
import { POST as sessionActionHandler } from '@/app/api/submissions/[id]/session/route';
import { POST as verifyResultHandler } from '@/app/api/results/verify/route';
import { GET as downloadReportHandler } from '@/app/api/reports/[submissionId]/route';
import { GET as healthSupabaseHandler } from '@/app/api/health/supabase/route';

function makeJsonReq(
  url: string,
  method: string,
  body?: unknown,
  cookies?: Record<string, string>,
  headers?: Record<string, string>
): NextRequest {
  const cookieHeader = cookies
    ? Object.entries(cookies)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ')
    : undefined;

  return new NextRequest(url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function extractSetCookieValue(res: Response, name: string): string | null {
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie') as string]
        : [];
  for (const header of setCookies) {
    const match = header.match(new RegExp(`^${name}=([^;]+)`));
    if (match) return match[1];
  }
  return null;
}

describe('Sprint 3: Production Database Migration, Security & Concurrency Suite', () => {
  const envSnapshot: Record<string, string | undefined> = {};
  const TRACKED_ENV_KEYS = [
    'NODE_ENV',
    'VERCEL',
    'PERSISTENCE_DRIVER',
    'SUPABASE_SERVICE_ROLE_KEY',
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'AUTH_SECRET',
    'INSTRUCTOR_ACCESS_KEY',
    'INSTRUCTOR_AUTH_MAX_ATTEMPTS',
    'RESULT_VERIFY_MAX_ATTEMPTS',
  ];

  beforeEach(async () => {
    for (const key of TRACKED_ENV_KEYS) {
      envSnapshot[key] = process.env[key];
    }
    setExamRepositoryAdapterForTests(null);
    resetAdminClientForTests();
    await ExamRepository.resetSubmissions();
    await ExamRepository.resetExamsToDefault();
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
  });

  afterEach(async () => {
    for (const key of TRACKED_ENV_KEYS) {
      if (envSnapshot[key] === undefined) {
        delete process.env[key];
      } else {
        (process.env as Record<string, string | undefined>)[key] = envSnapshot[key];
      }
    }
    setExamRepositoryAdapterForTests(null);
    resetAdminClientForTests();
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
  });

  // -------------------------------------------------------------------------
  // 1. SQL Migration Completeness & Schema Mismatch Alignment
  // -------------------------------------------------------------------------
  describe('SQL Migrations & Schema Alignment Verification', () => {
    it('contains all 5 ordered migrations covering schema alignment, RLS, and transactional RPCs', () => {
      const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
      const expectedFiles = [
        '20261124000001_initial_schema.sql',
        '20261128000001_live_session_control.sql',
        '20261129000001_security_hardening_columns.sql',
        '20261129000002_production_schema_alignment.sql',
        '20261129000003_transactional_rpcs.sql',
      ];

      for (const file of expectedFiles) {
        expect(fs.existsSync(path.join(migrationsDir, file))).toBe(true);
      }

      const alignmentSql = fs.readFileSync(
        path.join(migrationsDir, '20261129000002_production_schema_alignment.sql'),
        'utf-8'
      );
      expect(alignmentSql).toContain("'closed'");
      expect(alignmentSql).toContain('published_at');
      expect(alignmentSql).toContain('closed_at');
      expect(alignmentSql).toContain('allow_partial_credit');
      expect(alignmentSql).toContain('section_key');
      expect(alignmentSql).toContain('uq_exam_sections_exam_key');
      expect(alignmentSql).toContain('exam_section_questions');
      expect(alignmentSql).toContain("'approved'");
      expect(alignmentSql).toContain("'needs_manual_review'");
      expect(alignmentSql).toContain("'ready_to_publish'");
      expect(alignmentSql).toContain('deadline_at');
      expect(alignmentSql).toContain('REVOKE ALL ON');
      expect(alignmentSql).toContain("e.status = 'published'");

      const rpcSql = fs.readFileSync(
        path.join(migrationsDir, '20261129000003_transactional_rpcs.sql'),
        'utf-8'
      );
      const requiredRpcs = [
        'fn_check_rate_limit',
        'fn_record_rate_limit_failure',
        'fn_clear_rate_limit',
        'fn_start_submission',
        'fn_enter_session',
        'fn_claim_session_tab',
        'fn_record_heartbeat',
        'fn_record_focus_event',
        'fn_save_student_answer',
        'fn_commit_finalized_submission',
        'fn_pause_exam',
        'fn_resume_exam',
        'fn_extend_exam_global',
        'fn_extend_session_time',
        'fn_suspend_session',
        'fn_resume_session',
        'fn_add_session_note',
        'fn_sweep_stale_sessions',
        'fn_grade_practical_and_update_totals',
        'fn_finalize_grading',
        'fn_publish_result',
        'fn_reopen_result',
        'fn_regenerate_access_code',
        'fn_upsert_exam_definition',
        'fn_publish_exam',
        'fn_close_exam',
      ];
      for (const fnName of requiredRpcs) {
        expect(rpcSql).toContain(fnName);
      }
      expect(rpcSql).toContain('SET search_path = public, pg_temp');
      expect(rpcSql).toContain('GRANT EXECUTE ON FUNCTION');
      expect(rpcSql).toContain('TO service_role');

      // SEC-01 additive hardening migration check
      const sec01File = '20261203000001_sec01_answer_and_publish_hardening.sql';
      expect(fs.existsSync(path.join(migrationsDir, sec01File))).toBe(true);
      const sec01Sql = fs.readFileSync(path.join(migrationsDir, sec01File), 'utf-8');
      expect(sec01Sql).toContain('fn_save_student_answer');
      expect(sec01Sql).toContain('fn_finalize_grading');
      expect(sec01Sql).toContain('fn_publish_result');
      expect(sec01Sql).toContain('pg_column_size(p_value) > 65536');
      expect(sec01Sql).toContain('exam_section_questions');
      expect(sec01Sql).toContain("WHERE k.key_name NOT IN ('html', 'css')");
      expect(sec01Sql).toContain('practical_grades');
      expect(sec01Sql).toContain("v_sub.evaluation_status NOT IN ('ready_to_publish', 'published')");
      expect(sec01Sql).toContain('TO service_role');
    });
  });

  // -------------------------------------------------------------------------
  // 2. Driver Selection, Fail-Closed Production Behavior & Client Boundary
  // -------------------------------------------------------------------------
  describe('Persistence Driver Enforcement & Client Security Boundary', () => {
    it('enforces supabase in production and refuses file/memory overrides or missing service key', () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      delete process.env.PERSISTENCE_DRIVER;
      expect(getActivePersistenceDriver()).toBe('supabase');

      process.env.PERSISTENCE_DRIVER = 'file';
      expect(() => getActivePersistenceDriver()).toThrow(/Only "supabase" is permitted in production/);

      process.env.PERSISTENCE_DRIVER = 'memory';
      expect(() => getActivePersistenceDriver()).toThrow(/Only "supabase" is permitted in production/);

      delete process.env.PERSISTENCE_DRIVER;
      expect(() => new LocalFileExamAdapter({ persistToDisk: true })).toThrow(
        /Local file\/memory repository adapter cannot run in production/
      );

      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://cqveblvvtrndxalhhyxt.supabase.co';
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_valid_non_placeholder_key';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'replace_with_supabase_service_role_or_secret_key';
      expect(() => createAdminClient()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
    });

    it('validates production environment diagnostics without exposing secret values', () => {
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://cqveblvvtrndxalhhyxt.supabase.co';
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_real_public_key_value';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'your_service_role_or_secret_key';
      process.env.AUTH_SECRET = 'short';
      process.env.INSTRUCTOR_ACCESS_KEY = 'weak';

      const diag = inspectProductionSecurityConfig();
      expect(diag.hasSupabasePublicConfig).toBe(true);
      expect(diag.hasSupabaseServiceRoleKey).toBe(false);
      expect(diag.isProductionDatabaseReady).toBe(false);
      expect(diag.isProductionReady).toBe(false);
      expect(diag.missingOrWeakVars).toContain('SUPABASE_SERVICE_ROLE_KEY');
      expect(diag.missingOrWeakVars).toContain('AUTH_SECRET');
      expect(diag.missingOrWeakVars).toContain('INSTRUCTOR_ACCESS_KEY');

      const validation = validateProductionEnvironment();
      expect(validation.ready).toBe(false);
      expect(validation.errors.length).toBeGreaterThanOrEqual(3);
    });

    it('ensures no client component imports admin client or persistence adapters', () => {
      const srcDir = path.resolve(process.cwd(), 'src');
      const clientFiles: string[] = [];

      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (/\.(ts|tsx)$/.test(entry.name)) {
            const content = fs.readFileSync(full, 'utf-8');
            if (/^['"]use client['"];?/m.test(content)) {
              clientFiles.push(full);
            }
          }
        }
      };

      walk(srcDir);
      expect(clientFiles.length).toBeGreaterThan(5);

      for (const file of clientFiles) {
        const content = fs.readFileSync(file, 'utf-8');
        expect(content).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
        expect(content).not.toContain('utils/supabase/admin');
        expect(content).not.toContain('local-file-adapter');
        expect(content).not.toContain('supabase-postgres-adapter');
      }
    });

    it('preserves health endpoint contract and non-secret persistence flags', async () => {
      const res = await healthSupabaseHandler();
      const body = await res.json();
      expect(body).toHaveProperty('status');
      expect(body).toHaveProperty('checks');
      expect(body).toHaveProperty('persistence');
      expect(typeof body.persistence.driver).toBe('string');
      expect(typeof body.persistence.serviceRoleConfigured).toBe('boolean');
      expect(JSON.stringify(body)).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
      expect(JSON.stringify(body)).not.toContain('AUTH_SECRET');
    });
  });

  // -------------------------------------------------------------------------
  // 3. Mocked PostgREST & Transactional RPC Adapter Contract Tests
  // -------------------------------------------------------------------------
  describe('SupabasePostgresAdapter & Distributed Rate Limiter RPC Contracts', () => {
    it('never falls back silently to JSON files when PostgreSQL tables/RPCs fail', async () => {
      const failingClient = {
        from: () => ({
          select: () => ({
            limit: async () => ({ data: null, error: { code: 'PGRST205', message: 'Table not found' } }),
            eq: () => ({
              maybeSingle: async () => ({
                data: null,
                error: { code: 'PGRST205', message: 'Table not found' },
              }),
            }),
            then: (resolve: (v: unknown) => void) =>
              resolve({ count: null, error: { code: 'PGRST205', message: 'Table not found' } }),
          }),
        }),
      } as unknown as SupabaseClient;

      const adapter = new SupabasePostgresAdapter(() => failingClient);
      await expect(adapter.listExams()).rejects.toThrow(/Database schema is not initialized|503/);
    });

    it('retries reference collision, never persists plaintext access code, and retries stale finalization', async () => {
      const defaultExam = buildDefaultExamDefinition(buildStaticQuestionMap());
      const seenRpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];
      let startCalls = 0;
      let commitCalls = 0;

      const fakeSubmissionRow = {
        id: 'sub-mock-1',
        exam_id: defaultExam.id,
        student_name: 'Mock Candidate',
        student_email: 'mock@example.com',
        student_id: 'CI-2026-AAAAA',
        student_reference: 'CI-2026-AAAAA',
        client_attempt_key: 'client-attempt-mock-1',
        attempt_secret_hash: 'hash-1',
        status: 'in_progress',
        evaluation_status: null,
        started_at: new Date(Date.now() - 120000).toISOString(),
        deadline_at: new Date(Date.now() + 3000000).toISOString(),
        original_deadline_at: new Date(Date.now() + 3000000).toISOString(),
        effective_deadline_at: new Date(Date.now() + 3000000).toISOString(),
        session_id: 'sess-sub-mock-1',
        session_status: 'active',
        paused_accumulated_ms: 0,
        violation_count: 0,
        flagged_for_review: false,
        fullscreen_active: true,
        connection_status: 'connected',
        total_marks: defaultExam.totalMarks,
        result_version: 1,
      };

      const buildQueryChain = (table: string) => {
        const state: { eqs: Record<string, unknown>; isHead?: boolean } = { eqs: {} };
        const execute = async () => {
          if (table === 'questions' && state.isHead) {
            return { count: buildStaticQuestionMap().size, data: null, error: null };
          }
          if (table === 'exams') {
            const row = {
              id: defaultExam.id,
              title: defaultExam.title,
              description: defaultExam.description,
              instructions: defaultExam.instructions,
              duration_minutes: defaultExam.durationMinutes,
              total_marks: defaultExam.totalMarks,
              passing_percentage: defaultExam.passingPercentage,
              allow_partial_credit: false,
              status: defaultExam.status,
              created_at: defaultExam.createdAt,
              updated_at: defaultExam.updatedAt,
              access_enabled: true,
              is_paused: false,
              total_paused_ms: 0,
              pause_policy: 'freeze_timer',
              global_extension_minutes: 0,
              heartbeat_interval_seconds: 10,
              stale_threshold_seconds: 25,
              focus_mode_config: defaultExam.focusMode,
            };
            return state.eqs.id ? { data: row, error: null } : { data: [row], error: null };
          }
          if (table === 'exam_sections') {
            const rows = defaultExam.sections.map((s) => ({
              id: toDbSectionId(defaultExam.id, s.id),
              exam_id: defaultExam.id,
              section_key: s.id,
              title: s.title,
              description: s.description ?? null,
              instructions: s.instructions ?? null,
              order_num: s.order,
              questions_count: s.questionIds.length,
              marks_available: s.marks ?? 0,
            }));
            return { data: rows, error: null };
          }
          if (table === 'exam_section_questions') {
            const rows = defaultExam.sections.flatMap((s) =>
              s.questionIds.map((qId, idx) => ({
                exam_id: defaultExam.id,
                db_section_id: toDbSectionId(defaultExam.id, s.id),
                question_id: qId,
                order_num: idx,
              }))
            );
            return { data: rows, error: null };
          }
          if (table === 'examination_submissions') {
            return { data: fakeSubmissionRow, error: null };
          }
          if (table === 'result_access_credentials') {
            return {
              data: {
                submission_id: 'sub-mock-1',
                student_reference: 'CI-2026-AAAAA',
                access_code_hash: 'scrypt-hash',
                access_code_salt: 'scrypt-salt',
              },
              error: null,
            };
          }
          if (table === 'student_answers') {
            return {
              data: [
                {
                  submission_id: 'sub-mock-1',
                  question_id: defaultExam.sections.flatMap((s) => s.questionIds)[0],
                  value: 'semantic-val',
                  marked_for_review: false,
                  time_spent_seconds: 5,
                  updated_at: '2026-11-29T10:00:00.000Z',
                },
              ],
              error: null,
            };
          }
          return { data: [], error: null };
        };

        const chain: Record<string, unknown> = {
          select: (_cols?: string, opts?: { head?: boolean }) => {
            if (opts?.head) state.isHead = true;
            return chain;
          },
          eq: (col: string, val: unknown) => {
            state.eqs[col] = val;
            return chain;
          },
          in: () => chain,
          order: () => chain,
          maybeSingle: () => execute(),
          then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
            execute().then(resolve, reject),
        };
        return chain;
      };

      const mockClient = {
        from: (table: string) => buildQueryChain(table),
        rpc: async (fn: string, params: Record<string, unknown>) => {
          seenRpcCalls.push({ fn, params });
          if (fn === 'fn_start_submission') {
            startCalls += 1;
            if (startCalls === 1) {
              return { data: { ok: false, status: 409, code: 'REFERENCE_COLLISION' }, error: null };
            }
            return {
              data: { ok: true, submissionId: 'sub-mock-1', existing: false },
              error: null,
            };
          }
          if (fn === 'fn_commit_finalized_submission') {
            commitCalls += 1;
            if (commitCalls === 1) {
              return { data: { ok: false, staleRetry: true }, error: null };
            }
            fakeSubmissionRow.status = 'submitted';
            fakeSubmissionRow.session_status = 'submitted';
            return {
              data: { ok: true, submissionId: 'sub-mock-1', alreadySubmitted: false },
              error: null,
            };
          }
          return { data: { ok: true }, error: null };
        },
      } as unknown as SupabaseClient;

      const adapter = new SupabasePostgresAdapter(() => mockClient);
      const started = await adapter.startSubmission(defaultExam.id, {
        studentName: 'Mock Candidate',
        studentEmail: 'mock@example.com',
        clientAttemptKey: 'client-attempt-mock-1',
      });

      expect(startCalls).toBe(2);
      expect(started.accessCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      const startRpc = seenRpcCalls.find((c) => c.fn === 'fn_start_submission');
      expect(startRpc).toBeTruthy();
      expect(JSON.stringify(startRpc!.params)).not.toContain(started.accessCode);
      expect(startRpc!.params.p_access_code_hash).toBeTruthy();
      expect(startRpc!.params.p_access_code_salt).toBeTruthy();

      const finalized = await adapter.finalizeSubmission('sub-mock-1');
      expect(commitCalls).toBe(2);
      expect(finalized.submission.status).toBe('submitted');

      // SEC-01 parity checks on SupabasePostgresAdapter:
      const defaultExamQIds = new Set(defaultExam.sections.flatMap((s) => s.questionIds));
      const practicalQ = Array.from(buildStaticQuestionMap().values()).find(
        (q) => q.type === 'practical' && defaultExamQIds.has(q.id)
      )!;
      const rpcCountBeforeSave = seenRpcCalls.length;
      await expect(
        adapter.saveAnswer('sub-mock-1', {
          questionId: practicalQ.id,
          value: { html: '<div/>', css: '', criteria: { 'crit-1': 2 } },
        })
      ).rejects.toThrow(/Unexpected field in practical answer payload/i);
      await expect(
        adapter.saveAnswer('sub-mock-1', {
          questionId: 'NON-EXISTENT-FOREIGN-Q',
          value: 'A',
        })
      ).rejects.toThrow(/does not belong to this examination/i);
      expect(seenRpcCalls.length).toBe(rpcCountBeforeSave);

      // Valid practical save invokes fn_save_student_answer cleanly
      await adapter.saveAnswer('sub-mock-1', {
        questionId: practicalQ.id,
        value: { html: '<div>valid</div>', css: '' },
      });
      expect(seenRpcCalls.some((c) => c.fn === 'fn_save_student_answer')).toBe(true);

      // publishResult rejects tampered 'finalized' status lacking practical_grades before calling fn_publish_result
      (fakeSubmissionRow as any).evaluation_status = 'finalized';
      (fakeSubmissionRow as any).is_pending_review = false;
      const rpcCountBeforePublish = seenRpcCalls.length;
      await expect(adapter.publishResult('sub-mock-1')).rejects.toThrow(/lack instructor grading records/i);
      expect(seenRpcCalls.length).toBe(rpcCountBeforePublish);
    });

    it('uses Postgres transactional RPCs for rate limiting when persistence driver is supabase', async () => {
      process.env.PERSISTENCE_DRIVER = 'supabase';
      process.env.INSTRUCTOR_AUTH_MAX_ATTEMPTS = '2';

      const bucketCounts = new Map<string, number>();
      const rpcCalls: string[] = [];

      const workingRateLimitClient = {
        rpc: async (fn: string, params: Record<string, unknown>) => {
          rpcCalls.push(fn);
          const key = String(params.p_bucket_key);
          if (fn === 'fn_record_rate_limit_failure') {
            bucketCounts.set(key, (bucketCounts.get(key) ?? 0) + 1);
            return { data: null, error: null };
          }
          if (fn === 'fn_check_rate_limit') {
            const count = bucketCounts.get(key) ?? 0;
            const max = Number(params.p_max_attempts ?? 2);
            const allowed = count < max;
            return {
              data: {
                allowed,
                remainingAttempts: Math.max(0, max - count),
                retryAfterSeconds: allowed ? 0 : 900,
              },
              error: null,
            };
          }
          if (fn === 'fn_clear_rate_limit') {
            bucketCounts.delete(key);
            return { data: null, error: null };
          }
          return { data: null, error: { message: 'Unexpected RPC' } };
        },
        from: () => ({
          delete: () => ({
            like: async () => ({ error: null }),
          }),
        }),
      } as unknown as SupabaseClient;

      setAdminClientForTests(workingRateLimitClient);
      expect((await checkInstructorAuthRateLimit('ip-test-client')).allowed).toBe(true);
      await recordFailedInstructorAuthAttempt('ip-test-client');
      await recordFailedInstructorAuthAttempt('ip-test-client');
      const blocked = await checkInstructorAuthRateLimit('ip-test-client');
      expect(blocked.allowed).toBe(false);
      expect(blocked.remainingAttempts).toBe(0);
      await clearInstructorAuthRateLimit('ip-test-client');
      expect((await checkInstructorAuthRateLimit('ip-test-client')).allowed).toBe(true);
      expect(rpcCalls).toContain('fn_record_rate_limit_failure');
      expect(rpcCalls).toContain('fn_check_rate_limit');
      expect(rpcCalls).toContain('fn_clear_rate_limit');

      // Fail closed when Postgres RPC errors (no silent in-memory bypass)
      const failingRateLimitClient = {
        rpc: async () => ({
          data: null,
          error: { message: 'connection refused' },
        }),
      } as unknown as SupabaseClient;

      setAdminClientForTests(failingRateLimitClient);
      await expect(checkInstructorAuthRateLimit('ip-test-client')).rejects.toThrow(
        /Distributed rate-limit check failed/
      );
      await expect(recordFailedInstructorAuthAttempt('ip-test-client')).rejects.toThrow(
        /Distributed rate-limit write failed/
      );
      await expect(clearInstructorAuthRateLimit('ip-test-client')).rejects.toThrow(
        /Distributed rate-limit clear failed/
      );
    });
  });

  // -------------------------------------------------------------------------
  // 4. 30-Student Concurrent Cohort Lifecycle & Security Simulation
  // -------------------------------------------------------------------------
  describe('30-Student Concurrent Examination Lifecycle Simulation', () => {
    it('supports 30 concurrent students across registration, active-tab, answers, controls, grading, and PDF reporting', async () => {
      process.env.AUTH_SECRET = 'test-auth-secret-minimum-32-chars-production-check';
      process.env.INSTRUCTOR_ACCESS_KEY = 'test-instructor-access-key-12345';

      // Verify existing constant-time instructor auth check preserves env access key without mutation
      expect(await verifyInstructorAccessKey('test-instructor-access-key-12345')).toBe(true);
      expect(await verifyInstructorAccessKey('wrong-key')).toBe(false);

      const defaultExam = await ExamRepository.getExamById(DEFAULT_EXAM_ID);
      expect(defaultExam).toBeDefined();
      const firstQuestionId = defaultExam!.sections.flatMap((s) => s.questionIds)[0];
      const allQuestions = await ExamRepository.getActiveExamQuestions();
      const practicalQuestions = allQuestions.filter((q) => q.type === 'practical');
      expect(practicalQuestions.length).toBeGreaterThan(0);

      const COHORT_SIZE = 30;
      const startResponses = await Promise.all(
        Array.from({ length: COHORT_SIZE }, (_, idx) =>
          startSubmissionHandler(
            makeJsonReq(
              'http://localhost:3000/api/submissions',
              'POST',
              {
                examId: DEFAULT_EXAM_ID,
                studentName: `Cohort Student ${idx + 1}`,
                studentEmail: `student${idx + 1}@codeimpact.dev`,
                clientAttemptKey: `cohort-key-${idx + 1}`,
              },
              undefined,
              { 'x-forwarded-for': `198.51.100.${idx + 1}` }
            )
          )
        )
      );

      const startedStudents = await Promise.all(
        startResponses.map(async (res, idx) => {
          expect(res.status).toBe(201);
          const attemptCookie = extractSetCookieValue(res, 'ci_attempt_auth');
          expect(attemptCookie).toBeTruthy();
          const data = await res.json();
          expect(data.submission?.id).toBeTruthy();
          expect(data.studentReference).toMatch(/^CI-\d{4}-[A-Z0-9]{5}$/);
          expect(data.accessCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
          return {
            idx,
            id: data.submission.id as string,
            ref: data.studentReference as string,
            accessCode: data.accessCode as string,
            cookie: attemptCookie as string,
            tabId: `tab-cohort-${idx + 1}`,
          };
        })
      );

      // Zero duplicate references across 30 concurrent registrations
      expect(new Set(startedStudents.map((s) => s.ref)).size).toBe(COHORT_SIZE);

      // Simultaneous twin request with same clientAttemptKey + attempt cookie returns idempotently without minting duplicate
      const twinRes = await startSubmissionHandler(
        makeJsonReq(
          'http://localhost:3000/api/submissions',
          'POST',
          {
            examId: DEFAULT_EXAM_ID,
            studentName: 'Cohort Student 1',
            studentEmail: 'student1@codeimpact.dev',
            clientAttemptKey: 'cohort-key-1',
          },
          { ci_attempt_auth: startedStudents[0].cookie }
        )
      );
      expect(twinRes.status).toBe(201);
      const twinBody = await twinRes.json();
      expect(twinBody.submission?.id).toBe(startedStudents[0].id);
      expect(twinBody.isExistingAttempt).toBe(true);

      // Concurrent session entry across all 30 tabs
      const enterResponses = await Promise.all(
        startedStudents.map((s) =>
          sessionActionHandler(
            makeJsonReq(
              `http://localhost:3000/api/submissions/${s.id}/session`,
              'POST',
              {
                action: 'enter',
                tabId: s.tabId,
                rulesAcknowledged: true,
                fullscreenActive: true,
              },
              { ci_attempt_auth: s.cookie }
            ),
            { params: Promise.resolve({ id: s.id }) }
          )
        )
      );
      for (const res of enterResponses) {
        expect(res.status).toBe(200);
      }

      // Second unauthorized tab reading snapshot sees supersededByNewTab, while mutations fail with 409
      const rivalTabSnapshotRes = await getSubmissionHandler(
        makeJsonReq(
          `http://localhost:3000/api/submissions/${startedStudents[0].id}?tabId=rogue-tab`,
          'GET',
          undefined,
          { ci_attempt_auth: startedStudents[0].cookie }
        ),
        { params: Promise.resolve({ id: startedStudents[0].id }) }
      );
      expect(rivalTabSnapshotRes.status).toBe(200);
      const rivalSnapshotBody = await rivalTabSnapshotRes.json();
      expect(rivalSnapshotBody.session?.supersededByNewTab).toBe(true);

      const rivalTabSaveRes = await patchSubmissionHandler(
        makeJsonReq(
          `http://localhost:3000/api/submissions/${startedStudents[0].id}`,
          'PATCH',
          {
            tabId: 'rogue-tab',
            questionId: firstQuestionId,
            value: 'hijack-attempt',
          },
          { ci_attempt_auth: startedStudents[0].cookie }
        ),
        { params: Promise.resolve({ id: startedStudents[0].id }) }
      );
      expect(rivalTabSaveRes.status).toBe(409);

      // Simultaneous answer saves across all 30 students + simultaneous pause/resume cycle
      const saveResponses = await Promise.all(
        startedStudents.map((s) =>
          patchSubmissionHandler(
            makeJsonReq(
              `http://localhost:3000/api/submissions/${s.id}`,
              'PATCH',
              {
                tabId: s.tabId,
                questionId: firstQuestionId,
                value: `answer-for-${s.idx}`,
              },
              { ci_attempt_auth: s.cookie }
            ),
            { params: Promise.resolve({ id: s.id }) }
          )
        )
      );
      for (const res of saveResponses) {
        expect(res.status).toBe(200);
      }

      // Verify zero lost answers across all 30 students
      const fetchedAll = await Promise.all(
        startedStudents.map((s) => ExamRepository.getSubmission(s.id))
      );
      for (let i = 0; i < COHORT_SIZE; i += 1) {
        expect(fetchedAll[i]?.answers[firstQuestionId]?.value).toBe(`answer-for-${i}`);
      }

      // Focus violation tracking + auto-submit on 2nd distinct violation on student #29
      await ExamRepository.updateExamConfig(DEFAULT_EXAM_ID, {
        focusMode: { violationPolicy: 'auto_submit_on_second' },
      });
      const violator = startedStudents[28];
      const violationBaseMs = Date.now();
      const v1 = await ExamRepository.recordFocusEvent(violator.id, {
        type: 'fullscreen_exited',
        tabId: violator.tabId,
        incidentId: 'inc-v1',
        nowMs: violationBaseMs,
      });
      expect(v1.countedViolation).toBe(true);
      expect(v1.autoSubmitted).toBe(false);

      const v2 = await ExamRepository.recordFocusEvent(violator.id, {
        type: 'tab_hidden',
        tabId: violator.tabId,
        incidentId: 'inc-v2',
        nowMs: violationBaseMs + 4000,
      });
      expect(v2.countedViolation).toBe(true);
      expect(v2.autoSubmitted).toBe(true);

      // Global exam pause + resume affecting remaining active sessions
      const paused = await ExamRepository.pauseExam(DEFAULT_EXAM_ID, 'Proctor announcement');
      expect(paused.affectedCount).toBe(COHORT_SIZE - 1);
      const resumed = await ExamRepository.resumeExam(DEFAULT_EXAM_ID, 'Announcement finished');
      expect(resumed.affectedCount).toBe(COHORT_SIZE - 1);

      // Individual interventions: extend, suspend -> resume, force-submit, disqualify
      await ExamRepository.extendSessionTime(startedStudents[1].id, 10, 'Network glitch');
      const sus = await ExamRepository.suspendSession(startedStudents[2].id, 'Verify identity');
      expect(sus.sessionStatus).toBe('suspended');
      const resSus = await ExamRepository.resumeSession(startedStudents[2].id, 'Verified');
      expect(resSus.sessionStatus).toBe('active');
      const forced = await ExamRepository.forceSubmitSession(startedStudents[26].id, 'Time ended');
      expect(forced.submission.sessionStatus).toBe('force_submitted');
      const disq = await ExamRepository.disqualifySubmission(startedStudents[29].id, 'Malpractice');
      expect(disq.sessionStatus).toBe('disqualified');

      // Monitor overview summarizes cohort cleanly
      const monitor = await ExamRepository.getExamMonitorData(DEFAULT_EXAM_ID);
      expect(monitor?.sessions.length).toBe(COHORT_SIZE);
      expect(monitor?.overview.disqualifiedCount).toBe(1);

      // Finalize remaining 27 active submissions concurrently
      await Promise.all(
        startedStudents
          .filter((s) => ![26, 28, 29].includes(s.idx))
          .map((s) => ExamRepository.finalizeSubmission(s.id, { tabId: s.tabId }))
      );

      // Publication gate blocks publishing before practical criteria grading
      await expect(ExamRepository.publishResult(startedStudents[0].id)).rejects.toThrow();

      // Grade all practical questions for student #0, finalize grading, publish, verify result & PDF download
      for (const pq of practicalQuestions) {
        const criteriaMarks: Record<string, number> = {};
        if (pq.practicalCriteria && pq.practicalCriteria.length > 0) {
          for (const crit of pq.practicalCriteria) {
            criteriaMarks[crit.id] = crit.marks;
          }
        } else {
          criteriaMarks['default'] = pq.marks;
        }
        await ExamRepository.gradePracticalQuestion(
          startedStudents[0].id,
          pq.id,
          criteriaMarks,
          'Clean semantic solution.'
        );
      }
      await ExamRepository.finalizeGrading(startedStudents[0].id);
      const publishedSub = await ExamRepository.publishResult(startedStudents[0].id);
      expect(publishedSub.evaluationStatus).toBe('published');
      expect(publishedSub.resultVersion).toBe(1);

      // Student verifies result and receives signed ci_result_auth cookie + downloads PDF
      const verifyRes = await verifyResultHandler(
        makeJsonReq(
          'http://localhost:3000/api/results/verify',
          'POST',
          {
            studentReference: startedStudents[0].ref,
            accessCode: startedStudents[0].accessCode,
          },
          undefined,
          { 'x-vercel-forwarded-for': '203.0.113.42' }
        )
      );
      expect(verifyRes.status).toBe(200);
      const resultCookie = extractSetCookieValue(verifyRes, 'ci_result_auth');
      expect(resultCookie).toBeTruthy();

      const pdfRes = await downloadReportHandler(
        makeJsonReq(
          `http://localhost:3000/api/reports/${startedStudents[0].id}?type=student`,
          'GET',
          undefined,
          { ci_result_auth: resultCookie! }
        ),
        { params: Promise.resolve({ submissionId: startedStudents[0].id }) }
      );
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers.get('Content-Type')).toBe('application/pdf');
      const pdfBytes = new Uint8Array(await pdfRes.arrayBuffer());
      expect(pdfBytes.byteLength).toBeGreaterThan(500);

      // Reopening result increments resultVersion and immediately invalidates old ci_result_auth token
      const reopened = await ExamRepository.reopenResult(
        startedStudents[0].id,
        'Rubric recheck'
      );
      expect(reopened.resultVersion).toBe(2);

      const stalePdfRes = await downloadReportHandler(
        makeJsonReq(
          `http://localhost:3000/api/reports/${startedStudents[0].id}?type=student`,
          'GET',
          undefined,
          { ci_result_auth: resultCookie! }
        ),
        { params: Promise.resolve({ submissionId: startedStudents[0].id }) }
      );
      expect(stalePdfRes.status).toBe(401);
    }, 30000);
  });
});
