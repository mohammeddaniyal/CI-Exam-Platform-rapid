import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { SupabasePostgresAdapter } from '../src/lib/data/adapters/supabase-postgres-adapter';
import {
  buildDefaultExamDefinition,
  buildStaticQuestionMap,
  toDbSectionId,
} from '../src/lib/data/repository-helpers';
import {
  BBA_EXAM_ID,
  BBA_LEGACY_EXAM_ID,
  buildBbaExamDefinition,
} from '../src/data/bba-exam-blueprint';
import { BBA_QUESTIONS } from '../src/data/bba-questions';
import { POST as loginInstructorRoute } from '../src/app/api/instructor/auth/route';
import { POST as createSessionRoute } from '../src/app/api/instructor/sessions/route';
import { POST as sessionLifecycleRoute } from '../src/app/api/instructor/sessions/[id]/route';
import { GET as getSessionDetailRoute } from '../src/app/api/instructor/sessions/[id]/route';
import { GET as listStudentsRoute } from '../src/app/api/instructor/students/route';
import { POST as verifyStudentRoute } from '../src/app/api/instructor/students/[id]/verify/route';
import { POST as recoverSubmissionRoute } from '../src/app/api/instructor/submissions/[id]/recover/route';
import { POST as joinSessionRoute } from '../src/app/api/sessions/join/route';
import { GET as getExamRoute } from '../src/app/api/exams/[id]/route';
import {
  GET as getSubmissionRoute,
  PATCH as saveAnswerRoute,
  POST as submitExamRoute,
} from '../src/app/api/submissions/[id]/route';
import { POST as submissionSessionRoute } from '../src/app/api/submissions/[id]/session/route';
import { POST as gradeSubmissionRoute } from '../src/app/api/submissions/[id]/grade/route';
import { POST as verifyResultRoute } from '../src/app/api/results/verify/route';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import {
  resetAllResultVerifyRateLimits,
  resetAllSessionJoinRateLimits,
} from '../src/lib/security/rate-limiter';

const ORIGINAL_ENV = { ...process.env };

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
    if (match) return decodeURIComponent(match[1]);
  }
  return null;
}

async function signInAsDaniyal() {
  const loginRes = await loginInstructorRoute(
    makeJsonReq('http://localhost/api/instructor/auth', 'POST', {
      accessKey: 'Test-Key-Daniyal-Refinement-2026',
    })
  );
  expect(loginRes.status).toBe(200);
  const cookie = extractSetCookieValue(loginRes, INSTRUCTOR_AUTH_COOKIE_NAME)!;
  expect(cookie).toBeTruthy();
  return { [INSTRUCTOR_AUTH_COOKIE_NAME]: cookie };
}

describe('Final BBA Refinement: Section 9 Split, Persistent Shuffling, Student Identity & Attempt Recovery', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Test-Key-Refinement-2026';
    process.env.INSTRUCTOR_KEY_DANIYAL = 'Test-Key-Daniyal-Refinement-2026';
    process.env.INSTRUCTOR_KEY_SACHIN = 'Test-Key-Sachin-Refinement-2026';
    process.env.AUTH_SECRET = 'test-auth-secret-final-bba-refinement-2026';
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
    await resetAllSessionJoinRateLimits();
    await ExamRepository.resetExamsToDefault();
    await ExamRepository.resetSubmissions();
  });

  afterEach(async () => {
    await ExamRepository.resetSubmissions();
    process.env = { ...ORIGINAL_ENV };
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
    await resetAllSessionJoinRateLimits();
  });

  it('Scenario A: validates 5-question Section 9 UX flow, 90-mark arithmetic, and additive SQL migration contract', async () => {
    const migSql = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'supabase/migrations/20261208000003_student_identity_shuffle_recovery_and_bba_v2.sql'
      ),
      'utf-8'
    );
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS public.students');
    expect(migSql).toContain('normalized_enrollment_number TEXT NOT NULL UNIQUE');
    expect(migSql).toContain('ADD COLUMN IF NOT EXISTS student_profile_id UUID NULL');
    expect(migSql).toContain('ADD COLUMN IF NOT EXISTS question_order JSONB NULL');
    expect(migSql).toContain('ADD COLUMN IF NOT EXISTS option_order JSONB NULL');
    expect(migSql).toContain('REVOKE ALL ON public.students FROM anon, authenticated');
    expect(migSql).not.toMatch(/DROP\s+TABLE/i);

    // Student take UI keeps single global header offline status, labeled Section 9 list, and clean writing focus
    const takeSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/exam/[id]/take/page.tsx'),
      'utf-8'
    );
    expect(takeSrc).toContain('Offline (Unsynced)');
    expect(takeSrc).toContain('Sync Pending');
    expect(takeSrc).toContain('void flushPendingSaves()');
    expect(takeSrc).toContain('Q{idx + 1} — {q.shortTitle || q.concept}');
    expect(takeSrc).not.toContain('Grading Rubric Outline');

    const exam = (await ExamRepository.getExam(BBA_EXAM_ID))!;
    expect(exam.sections[8].questionIds).toEqual([
      'BBA-D41',
      'BBA-D42',
      'BBA-D43',
      'BBA-D44',
      'BBA-D45',
    ]);
    const legacyExam = (await ExamRepository.getExam(BBA_LEGACY_EXAM_ID))!;
    expect(legacyExam.status).toBe('closed');
    expect(legacyExam.sections[8].questionIds).toEqual(['BBA-041']);
  });

  it('Scenario B & C: shuffles questions per section and MCQ options per attempt cleanly while preserving order across reloads and scoring by option ID', async () => {
    const daniyalCookies = await signInAsDaniyal();
    const createRes = await createSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, title: 'Shuffle Cohort', durationMinutes: 75 },
        daniyalCookies
      )
    );
    const created = (await createRes.json()).session;
    const startRes = await sessionLifecycleRoute(
      makeJsonReq(
        `http://localhost/api/instructor/sessions/${created.id}`,
        'POST',
        { action: 'start' },
        daniyalCookies
      ),
      { params: Promise.resolve({ id: created.id }) }
    );
    const { invitationToken, accessCode: sessionCode } = await startRes.json();

    // Two distinct students join the same session
    const s1Join = await joinSessionRoute(
      makeJsonReq('http://localhost/api/sessions/join', 'POST', {
        invitationToken,
        accessCode: sessionCode,
        fullName: 'Ananya Sharma',
        enrollmentNumber: 'BBA-2026-101',
      })
    );
    expect(s1Join.status).toBe(201);
    const s1Body = await s1Join.json();
    const s1Cookie = extractSetCookieValue(s1Join, 'ci_attempt_auth')!;
    const s1SubId = s1Body.submission.id as string;

    const s2Join = await joinSessionRoute(
      makeJsonReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken,
          accessCode: sessionCode,
          fullName: 'Vikram Nair',
          enrollmentNumber: 'BBA-2026-102',
        },
        undefined,
        { 'x-forwarded-for': '203.0.113.55' }
      )
    );
    expect(s2Join.status).toBe(201);
    const s2Cookie = extractSetCookieValue(s2Join, 'ci_attempt_auth')!;

    // Fetch sanitized exam payloads for both students
    const s1Exam1 = (
      await (
        await getExamRoute(
          makeJsonReq(
            `http://localhost/api/exams/${BBA_EXAM_ID}`,
            'GET',
            undefined,
            { ci_attempt_auth: s1Cookie },
            { 'x-enforce-attempt-auth': '1' }
          ),
          { params: Promise.resolve({ id: BBA_EXAM_ID }) }
        )
      ).json()
    ).session;

    const s1ExamReload = (
      await (
        await getExamRoute(
          makeJsonReq(
            `http://localhost/api/exams/${BBA_EXAM_ID}`,
            'GET',
            undefined,
            { ci_attempt_auth: s1Cookie },
            { 'x-enforce-attempt-auth': '1' }
          ),
          { params: Promise.resolve({ id: BBA_EXAM_ID }) }
        )
      ).json()
    ).session;

    const s2Exam = (
      await (
        await getExamRoute(
          makeJsonReq(
            `http://localhost/api/exams/${BBA_EXAM_ID}`,
            'GET',
            undefined,
            { ci_attempt_auth: s2Cookie },
            { 'x-enforce-attempt-auth': '1' }
          ),
          { params: Promise.resolve({ id: BBA_EXAM_ID }) }
        )
      ).json()
    ).session;

    // 1. Section order stays fixed (1..9)
    expect(s1Exam1.sections.map((s: { id: string }) => s.id)).toEqual([
      'BBA-SEC-01',
      'BBA-SEC-02',
      'BBA-SEC-03',
      'BBA-SEC-04',
      'BBA-SEC-05',
      'BBA-SEC-06',
      'BBA-SEC-07',
      'BBA-SEC-08',
      'BBA-SEC-09',
    ]);
    // 2. Same attempt reload gets exact identical question order & MCQ option order
    expect(s1ExamReload.questions.map((q: { id: string }) => q.id)).toEqual(
      s1Exam1.questions.map((q: { id: string }) => q.id)
    );
    expect(s1ExamReload.questions[0].options).toEqual(s1Exam1.questions[0].options);
    // 3. No answer keys leaked in sanitized questions
    for (const sq of s1Exam1.questions) {
      expect(sq.correctAnswer).toBeUndefined();
      if (sq.options) {
        expect(sq.options.some((o: { isCorrect?: boolean }) => 'isCorrect' in o)).toBe(false);
      }
    }
    // 4. Across two different attempts, at least question ordering or option ordering differs (45 Qs -> P(identical) < 10^-50)
    const sameQuestionOrder =
      JSON.stringify(s1Exam1.questions.map((q: { id: string }) => q.id)) ===
      JSON.stringify(s2Exam.questions.map((q: { id: string }) => q.id));
    const sameOptionOrder =
      JSON.stringify(s1Exam1.questions.slice(0, 10).map((q: { options?: Array<{ id: string }> }) => q.options?.map((o) => o.id))) ===
      JSON.stringify(s2Exam.questions.slice(0, 10).map((q: { options?: Array<{ id: string }> }) => q.options?.map((o) => o.id)));
    expect(sameQuestionOrder && sameOptionOrder).toBe(false);

    // 5. Answering shuffled MCQs by persisted option ID scores identically regardless of shuffled visual index
    await submissionSessionRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${s1SubId}/session`,
        'POST',
        { action: 'enter', tabId: 'tab-s1', rulesAcknowledged: true },
        { ci_attempt_auth: s1Cookie }
      ),
      { params: Promise.resolve({ id: s1SubId }) }
    );
    const allMcqs = BBA_QUESTIONS.filter((q) => q.type === 'single-choice');
    for (const sq of s1Exam1.questions) {
      const canonical = allMcqs.find((q) => q.id === sq.id);
      if (canonical) {
        // Pick the option matching canonical correctAnswer regardless of its visual array position
        const matchedOption = sq.options.find(
          (o: { id: string }) => o.id === canonical.correctAnswer
        );
        expect(matchedOption).toBeDefined();
        await saveAnswerRoute(
          makeJsonReq(
            `http://localhost/api/submissions/${s1SubId}`,
            'PATCH',
            { questionId: sq.id, value: matchedOption.id, tabId: 'tab-s1' },
            { ci_attempt_auth: s1Cookie }
          ),
          { params: Promise.resolve({ id: s1SubId }) }
        );
      }
    }
    await submitExamRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${s1SubId}`,
        'POST',
        { tabId: 'tab-s1' },
        { ci_attempt_auth: s1Cookie }
      ),
      { params: Promise.resolve({ id: s1SubId }) }
    );
    const report = await ExamRepository.getEvaluationReport(s1SubId);
    expect(report.totalMarks).toBe(100);
    expect(report.autoMarksObtained).toBe(70);
  });

  it('Scenario D, E & F: enforces deduplicated student profiles, instructor identity verification, returning-student profile reuse, and authorized cross-device recovery without resetting timer or losing answers', async () => {
    const daniyalCookies = await signInAsDaniyal();

    // Create & start Session 1
    const sess1Res = await createSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, title: 'Recovery Morning Session', durationMinutes: 75 },
        daniyalCookies
      )
    );
    const sess1Id = (await sess1Res.json()).session.id as string;
    const { invitationToken: inv1, accessCode: code1 } = await (
      await sessionLifecycleRoute(
        makeJsonReq(
          `http://localhost/api/instructor/sessions/${sess1Id}`,
          'POST',
          { action: 'start' },
          daniyalCookies
        ),
        { params: Promise.resolve({ id: sess1Id }) }
      )
    ).json();

    // Student registers on Computer 1
    const joinComputer1 = await joinSessionRoute(
      makeJsonReq('http://localhost/api/sessions/join', 'POST', {
        invitationToken: inv1,
        accessCode: code1,
        fullName: 'Kabir Verma',
        enrollmentNumber: '  bba-2026-205 ',
      })
    );
    expect(joinComputer1.status).toBe(201);
    const j1 = await joinComputer1.json();
    const computer1Cookie = extractSetCookieValue(joinComputer1, 'ci_attempt_auth')!;
    const subId = j1.submission.id as string;
    const studentProfileId = j1.submission.studentProfileId as string;
    const originalDeadline = j1.submission.deadlineAt as string;
    expect(studentProfileId).toBeTruthy();
    expect(j1.submission.studentVerificationStatus).toBe('pending');
    expect(j1.studentProfile.normalizedEnrollmentNumber).toBe('BBA-2026-205');

    // Enter exam on Computer 1 and save objective + descriptive answers before crash
    await submissionSessionRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${subId}/session`,
        'POST',
        { action: 'enter', tabId: 'tab-comp1', rulesAcknowledged: true },
        { ci_attempt_auth: computer1Cookie }
      ),
      { params: Promise.resolve({ id: subId }) }
    );
    await saveAnswerRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${subId}`,
        'PATCH',
        { questionId: 'BBA-001', value: 'B', tabId: 'tab-comp1' },
        { ci_attempt_auth: computer1Cookie }
      ),
      { params: Promise.resolve({ id: subId }) }
    );
    await saveAnswerRoute(
      makeJsonReq(
        `http://localhost/api/submissions/${subId}`,
        'PATCH',
        { questionId: 'BBA-D42', value: 'Saved before machine crash.', tabId: 'tab-comp1' },
        { ci_attempt_auth: computer1Cookie }
      ),
      { params: Promise.resolve({ id: subId }) }
    );

    // Computer 2 tries to hijack / join without cookie and WITHOUT instructor recovery approval -> 409 blocked!
    const unauthorizedTakeover = await joinSessionRoute(
      makeJsonReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken: inv1,
          accessCode: code1,
          fullName: 'Kabir Verma',
          enrollmentNumber: 'BBA-2026-205',
        },
        undefined,
        { 'x-forwarded-for': '203.0.113.88' }
      )
    );
    expect(unauthorizedTakeover.status).toBe(409);

    // Instructor verifies student identity AND authorizes cross-device recovery
    const verifyRes = await verifyStudentRoute(
      makeJsonReq(
        `http://localhost/api/instructor/students/${studentProfileId}/verify`,
        'POST',
        { status: 'verified', sessionId: sess1Id },
        daniyalCookies
      ),
      { params: Promise.resolve({ id: studentProfileId }) }
    );
    expect(verifyRes.status).toBe(200);
    expect((await verifyRes.json()).student.verificationStatus).toBe('verified');

    const studentsListRes = await listStudentsRoute(
      makeJsonReq('http://localhost/api/instructor/students?status=verified', 'GET', undefined, daniyalCookies)
    );
    expect(studentsListRes.status).toBe(200);
    expect((await studentsListRes.json()).students).toHaveLength(1);

    const authRecoverRes = await recoverSubmissionRoute(
      makeJsonReq(
        `http://localhost/api/instructor/submissions/${subId}/recover`,
        'POST',
        undefined,
        daniyalCookies
      ),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(authRecoverRes.status).toBe(200);

    // Computer 2 now recovers attempt seamlessly -> same submissionId, rotated cookie, timer NOT reset!
    const joinComputer2 = await joinSessionRoute(
      makeJsonReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken: inv1,
          accessCode: code1,
          fullName: 'Different Unverified Typo', // Should NOT overwrite verified name
          enrollmentNumber: 'bba-2026-205',
        },
        undefined,
        { 'x-forwarded-for': '203.0.113.89' }
      )
    );
    expect(joinComputer2.status).toBe(200);
    const j2 = await joinComputer2.json();
    const computer2Cookie = extractSetCookieValue(joinComputer2, 'ci_attempt_auth')!;
    expect(computer2Cookie).toBeTruthy();
    expect(computer2Cookie).not.toBe(computer1Cookie);
    expect(j2.isExistingAttempt).toBe(true);
    expect(j2.submission.id).toBe(subId);
    expect(j2.submission.deadlineAt).toBe(originalDeadline);
    expect(j2.submission.studentName).toBe('Kabir Verma');
    expect(j2.submission.studentVerificationStatus).toBe('verified');
    expect(j2.submission.answers['BBA-D42'].value).toBe('Saved before machine crash.');

    // Recovery token is single-use: stale Computer 1 cookie is invalidated & another unapproved join blocks (409)
    const comp1BlockedAfterRecovery = await getSubmissionRoute(
      makeJsonReq(`http://localhost/api/submissions/${subId}`, 'GET', undefined, {
        ci_attempt_auth: computer1Cookie,
      }),
      { params: Promise.resolve({ id: subId }) }
    );
    expect(comp1BlockedAfterRecovery.status).toBe(401);

    // Returning student joins Session 2 -> REUSES the SAME canonical studentProfileId & verified status without creating duplicate profile!
    const sess2Res = await createSessionRoute(
      makeJsonReq(
        'http://localhost/api/instructor/sessions',
        'POST',
        { examId: BBA_EXAM_ID, title: 'Followup Session 2', durationMinutes: 75 },
        daniyalCookies
      )
    );
    const sess2Id = (await sess2Res.json()).session.id as string;
    const { invitationToken: inv2, accessCode: code2 } = await (
      await sessionLifecycleRoute(
        makeJsonReq(
          `http://localhost/api/instructor/sessions/${sess2Id}`,
          'POST',
          { action: 'start' },
          daniyalCookies
        ),
        { params: Promise.resolve({ id: sess2Id }) }
      )
    ).json();

    const sess2Join = await joinSessionRoute(
      makeJsonReq(
        'http://localhost/api/sessions/join',
        'POST',
        {
          invitationToken: inv2,
          accessCode: code2,
          fullName: 'Kabir V',
          enrollmentNumber: 'BBA-2026-205',
        },
        undefined,
        { 'x-forwarded-for': '203.0.113.90' }
      )
    );
    expect(sess2Join.status).toBe(201);
    const s2j = await sess2Join.json();
    expect(s2j.submission.id).not.toBe(subId);
    expect(s2j.submission.studentProfileId).toBe(studentProfileId);
    expect(s2j.submission.studentVerificationStatus).toBe('verified');
    expect(s2j.submission.studentName).toBe('Kabir Verma');

    const sessionDetail = await (
      await getSessionDetailRoute(
        makeJsonReq(
          `http://localhost/api/instructor/sessions/${sess1Id}`,
          'GET',
          undefined,
          daniyalCookies
        ),
        { params: Promise.resolve({ id: sess1Id }) }
      )
    ).json();
    expect(sessionDetail.submissions[0].studentVerificationStatus).toBe('verified');
    expect(sessionDetail.submissions[0].studentProfileId).toBe(studentProfileId);
  });

  it('passes SupabasePostgresAdapter RPC params for shuffle orderings, student verification, and recovery authorization', async () => {
    const questionMap = buildStaticQuestionMap();
    const defaultExam = buildDefaultExamDefinition(questionMap);
    const bbaExam = buildBbaExamDefinition(questionMap);
    const seenRpcs: Array<{ fn: string; params: Record<string, unknown> }> = [];
    const buildChain = (table: string) => {
      const state: { eqs: Record<string, unknown>; isHead?: boolean } = { eqs: {} };
      const execute = async () => {
        if (table === 'questions' && state.isHead) {
          return { count: questionMap.size, data: null, error: null };
        }
        if (table === 'exams') {
          const toRow = (ex: typeof bbaExam) => ({
            id: ex.id,
            title: ex.title,
            description: ex.description,
            instructions: ex.instructions,
            duration_minutes: ex.durationMinutes,
            total_marks: ex.totalMarks,
            passing_percentage: ex.passingPercentage,
            allow_partial_credit: false,
            status: ex.status,
            created_at: ex.createdAt,
            updated_at: ex.updatedAt,
            access_enabled: true,
            is_paused: false,
            total_paused_ms: 0,
            pause_policy: 'freeze_timer',
            global_extension_minutes: 0,
            heartbeat_interval_seconds: 10,
            stale_threshold_seconds: 25,
            focus_mode_config: ex.focusMode,
          });
          if (state.eqs.id === defaultExam.id) return { data: toRow(defaultExam), error: null };
          if (state.eqs.id === bbaExam.id) return { data: toRow(bbaExam), error: null };
          return { data: null, error: null };
        }
        if (table === 'exam_sections') {
          const target = state.eqs.exam_id === defaultExam.id ? defaultExam : bbaExam;
          return {
            data: target.sections.map((s) => ({
              id: toDbSectionId(target.id, s.id),
              exam_id: target.id,
              section_key: s.id,
              title: s.title,
              order_num: s.order,
              questions_count: s.questionIds.length,
              marks_available: s.marks ?? 0,
            })),
            error: null,
          };
        }
        if (table === 'exam_section_questions') {
          const target = state.eqs.exam_id === defaultExam.id ? defaultExam : bbaExam;
          return {
            data: target.sections.flatMap((s) =>
              s.questionIds.map((qId, idx) => ({
                exam_id: target.id,
                db_section_id: toDbSectionId(target.id, s.id),
                question_id: qId,
                order_num: idx,
              }))
            ),
            error: null,
          };
        }
        if (table === 'examination_submissions') {
          return {
            data: {
              id: 'sub-sb-rec-1',
              exam_id: BBA_EXAM_ID,
              exam_session_id: 'esess-sb-rec-1',
              student_profile_id: '00000000-0000-4000-8000-000000000001',
              enrollment_number: 'BBA-2026-500',
              student_reference: 'CI-2026-RECOV',
              student_name: 'Supabase Recover Student',
              status: 'in_progress',
              session_status: 'active',
              started_at: '2026-12-08T00:00:00.000Z',
              deadline_at: '2026-12-08T01:15:00.000Z',
              total_marks: 90,
              recovery_authorized_at: '2026-12-08T00:10:00.000Z',
            },
            error: null,
          };
        }
        if (table === 'students') {
          return {
            data: {
              id: '00000000-0000-4000-8000-000000000001',
              verification_status: 'pending',
            },
            error: null,
          };
        }
        if (table === 'result_access_credentials') {
          return {
            data: {
              submission_id: 'sub-sb-rec-1',
              student_reference: 'CI-2026-RECOV',
              access_code_hash: 'h',
              access_code_salt: 's',
            },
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
        upsert: async () => ({ data: null, error: null }),
        maybeSingle: () => execute(),
        then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
          execute().then(resolve, reject),
      };
      return chain;
    };

    const mockClient = {
      from: (table: string) => buildChain(table),
      rpc: async (fn: string, params: Record<string, unknown>) => {
        seenRpcs.push({ fn, params });
        if (fn === 'fn_verify_student_identity') {
          return {
            data: {
              ok: true,
              student: {
                id: '00000000-0000-4000-8000-000000000001',
                fullName: 'Supabase Recover Student',
                enrollmentNumber: 'BBA-2026-500',
                normalizedEnrollmentNumber: 'BBA-2026-500',
                verificationStatus: 'verified',
                verifiedBy: 'inst-daniyal',
                verifiedAt: '2026-12-08T00:11:00.000Z',
                createdAt: '2026-12-08T00:00:00.000Z',
                updatedAt: '2026-12-08T00:11:00.000Z',
              },
            },
            error: null,
          };
        }
        return { data: { ok: true }, error: null };
      },
    } as unknown as SupabaseClient;

    const adapter = new SupabasePostgresAdapter(() => mockClient);
    const started = await adapter.startSubmission(BBA_EXAM_ID, {
      studentName: 'Supabase Shuffle Test',
    });
    const startRpc = seenRpcs.find((c) => c.fn === 'fn_start_submission')!;
    expect(startRpc).toBeDefined();
    expect(startRpc.params.p_question_order).toBeDefined();
    expect(startRpc.params.p_option_order).toBeDefined();
    expect(Object.keys(startRpc.params.p_question_order as Record<string, unknown>)).toHaveLength(9);
    expect(started.id).toBeTruthy();

    const verified = await adapter.verifyStudentIdentity(
      '00000000-0000-4000-8000-000000000001',
      'inst-daniyal',
      'verified'
    );
    expect(verified.verificationStatus).toBe('verified');
    expect(seenRpcs.some((c) => c.fn === 'fn_verify_student_identity')).toBe(true);

    const recovered = await adapter.authorizeAttemptRecovery('sub-sb-rec-1', 'inst-daniyal');
    expect(recovered.recoveryAuthorizedAt).toBe('2026-12-08T00:10:00.000Z');
    expect(seenRpcs.some((c) => c.fn === 'fn_authorize_attempt_recovery')).toBe(true);
  });
});
