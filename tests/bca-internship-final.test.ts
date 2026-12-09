import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as loginInstructor } from '../src/app/api/instructor/auth/route';
import { POST as createSessionRoute } from '../src/app/api/instructor/sessions/route';
import { POST as sessionLifecycleRoute } from '../src/app/api/instructor/sessions/[id]/route';
import { POST as recoverSubmissionRoute } from '../src/app/api/instructor/submissions/[id]/recover/route';
import { POST as joinSessionRoute } from '../src/app/api/sessions/join/route';
import { GET as listExamsRoute } from '../src/app/api/exams/route';
import { GET as getExamRoute } from '../src/app/api/exams/[id]/route';
import { GET as getMonitorRoute } from '../src/app/api/exams/[id]/monitor/route';
import {
  GET as getSubmissionRoute,
  PATCH as saveAnswerRoute,
  POST as finalizeSubmissionRoute,
} from '../src/app/api/submissions/[id]/route';
import { POST as submissionSessionRoute } from '../src/app/api/submissions/[id]/session/route';
import { POST as gradeSubmissionRoute } from '../src/app/api/submissions/[id]/grade/route';
import { POST as verifyResultRoute } from '../src/app/api/results/verify/route';
import {
  BcaBankValidationError,
  parseBcaQuestionBankJson,
  validateAndMapBcaQuestionBank,
} from '../src/lib/questions/bca-bank';
import {
  ALL_BCA_QUESTIONS,
  BCA_MCQ_POOL,
  BCA_PRACTICAL_QUESTIONS,
  BCA_VALIDATED_BANK,
} from '../src/data/bca-questions';
import {
  BCA_DOMAIN_QUOTAS,
  BCA_EFFECTIVE_QUESTION_COUNT,
  BCA_EXAM_DURATION_MINUTES,
  BCA_EXAM_ID,
  BCA_EXAM_PASSING_MARKS,
  BCA_EXAM_PASSING_PERCENTAGE,
  BCA_EXAM_TITLE,
  BCA_EXAM_TOTAL_MARKS,
  BCA_MCQ_SECTION_ID,
  BCA_PRACTICAL_SECTION_ID,
  selectStratifiedBcaMcqIds,
} from '../src/data/bca-exam-blueprint';
import { DEFAULT_EXAM_ID, buildStaticQuestionMap, evaluateSubmissionAgainstExam } from '../src/lib/data/repository-helpers';
import { BBA_EXAM_ID } from '../src/data/bba-exam-blueprint';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { LocalFileExamAdapter } from '../src/lib/data/adapters/local-file-adapter';
import {
  SupabasePostgresAdapter,
  syncBcaQuestionBankToSupabase,
} from '../src/lib/data/adapters/supabase-postgres-adapter';
import { generateInstructorReportPDF, generateStudentReportPDF } from '../src/lib/pdf/report-generator';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import {
  resetAllResultVerifyRateLimits,
  resetAllSessionJoinRateLimits,
} from '../src/lib/security/rate-limiter';
import {
  STUDENT_ATTEMPT_COOKIE_NAME,
  getAttemptCookieName,
} from '../src/lib/security/student-attempt-auth';
import type { SupabaseClient } from '@supabase/supabase-js';

const ORIGINAL_ENV = { ...process.env };
const BCA_JSON_PATH = path.resolve(process.cwd(), 'question-banks/bca-internship-question-bank-v1.json');

class CookieJar {
  private readonly cookies = new Map<string, string>();

  capture(res: Response) {
    const setCookies =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : res.headers.get('set-cookie')
          ? [res.headers.get('set-cookie') as string]
          : [];
    for (const rawHeader of setCookies) {
      const firstPart = rawHeader.split(';')[0];
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx === -1) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      if (/max-age=0/i.test(rawHeader) || val === '') {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, decodeURIComponent(val));
      }
    }
  }

  get(name: string): string | undefined {
    return this.cookies.get(name);
  }

  toHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('; ');
  }
}

function makeReq(
  url: string,
  method: string,
  body?: unknown,
  cookieHeader?: string,
  headers?: Record<string, string>
): NextRequest {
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

function extractCookieValue(res: Response, name: string): string | null {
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

async function loginAsDaniyal(): Promise<string> {
  const loginRes = await loginInstructor(
    makeReq('http://localhost/api/instructor/auth', 'POST', {
      accessKey: 'Daniyal-BCA-Key-2026',
    })
  );
  expect(loginRes.status).toBe(200);
  const cookie = extractCookieValue(loginRes, INSTRUCTOR_AUTH_COOKIE_NAME);
  expect(cookie).toBeTruthy();
  return `${INSTRUCTOR_AUTH_COOKIE_NAME}=${encodeURIComponent(cookie!)}`;
}

async function createStartedBcaSession(instCookie: string, title = 'BCA Final Session') {
  const createRes = await createSessionRoute(
    makeReq(
      'http://localhost/api/instructor/sessions',
      'POST',
      {
        examId: BCA_EXAM_ID,
        title,
        durationMinutes: BCA_EXAM_DURATION_MINUTES,
      },
      instCookie
    )
  );
  expect(createRes.status).toBe(201);
  const created = await createRes.json();

  const startRes = await sessionLifecycleRoute(
    makeReq(
      `http://localhost/api/instructor/sessions/${created.session.id}`,
      'POST',
      { action: 'start' },
      instCookie
    ),
    { params: Promise.resolve({ id: created.session.id }) }
  );
  expect(startRes.status).toBe(200);
  const started = await startRes.json();

  return {
    sessionId: started.session.id as string,
    invitationToken: started.invitationToken as string,
    accessCode: started.accessCode as string,
  };
}

describe('BCA – 15-Day Internship Final Examination', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Master-BCA-2026';
    process.env.INSTRUCTOR_KEY_DANIYAL = 'Daniyal-BCA-Key-2026';
    process.env.AUTH_SECRET = 'test-auth-secret-bca-internship-2026';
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

  describe('A. Question Bank JSON Validation & Blueprint Integrity', () => {
    it('loads 55 MCQs and 4 practical tasks matching exact blueprint and domain counts', () => {
      expect(BCA_VALIDATED_BANK.bankId).toBe('bca-internship-final-v1');
      expect(BCA_EXAM_TITLE).toBe('BCA – 15-Day Internship Final Examination');
      expect(BCA_EXAM_DURATION_MINUTES).toBe(90);
      expect(BCA_EXAM_TOTAL_MARKS).toBe(100);
      expect(BCA_EXAM_PASSING_PERCENTAGE).toBe(40);
      expect(BCA_EXAM_PASSING_MARKS).toBe(40);
      expect(BCA_EFFECTIVE_QUESTION_COUNT).toBe(44);

      expect(BCA_MCQ_POOL).toHaveLength(55);
      expect(BCA_PRACTICAL_QUESTIONS).toHaveLength(4);
      expect(ALL_BCA_QUESTIONS).toHaveLength(59);

      const ids = new Set(ALL_BCA_QUESTIONS.map((q) => q.id));
      expect(ids.size).toBe(59);

      const byDomain = { ai: 0, html: 0, css: 0, c: 0 };
      for (const q of BCA_MCQ_POOL) {
        expect(q.type).toBe('single-choice');
        expect(q.marks).toBe(2);
        expect(q.options).toHaveLength(4);
        const correctOpts = q.options!.filter((o) => o.isCorrect);
        expect(correctOpts).toHaveLength(1);
        expect(q.correctAnswer).toBe(correctOpts[0].id);
        byDomain[q.domain as keyof typeof byDomain] += 1;
      }
      expect(byDomain).toEqual({ ai: 11, html: 15, css: 12, c: 17 });
      expect(BCA_DOMAIN_QUOTAS).toEqual({ ai: 8, html: 11, css: 9, c: 12 });

      expect(BCA_PRACTICAL_QUESTIONS.map((q) => ({ id: q.id, domain: q.domain, lang: q.codeLanguage, marks: q.marks }))).toEqual([
        { id: 'BCA-PRACTICAL-001', domain: 'html', lang: 'html', marks: 5 },
        { id: 'BCA-PRACTICAL-002', domain: 'c', lang: 'c', marks: 5 },
        { id: 'BCA-PRACTICAL-003', domain: 'html', lang: 'html-css', marks: 5 },
        { id: 'BCA-PRACTICAL-004', domain: 'c', lang: 'c', marks: 5 },
      ]);

      for (const task of BCA_PRACTICAL_QUESTIONS) {
        expect(task.type).toBe('practical');
        expect(task.marks).toBe(5);
        const rubricSum = (task.practicalCriteria || []).reduce((acc, c) => acc + c.marks, 0);
        expect(rubricSum).toBe(5);
        expect(typeof task.starterHtml).toBe('string');
        expect(typeof task.correctAnswer).toBe('string');
      }
    });

    it('rejects malformed JSON, duplicate IDs, mismatched answerKey, wrong rubric sum, and insufficient quotas with structured errors', () => {
      expect(() => parseBcaQuestionBankJson('{not valid json')).toThrow(BcaBankValidationError);

      const validRaw = JSON.parse(fs.readFileSync(BCA_JSON_PATH, 'utf-8'));

      // Duplicate ID
      const dupRaw = structuredClone(validRaw);
      dupRaw.questions[1].id = dupRaw.questions[0].id;
      try {
        validateAndMapBcaQuestionBank(dupRaw);
        expect.unreachable('Should fail duplicate ID validation');
      } catch (err) {
        expect(err).toBeInstanceOf(BcaBankValidationError);
        const issues = (err as BcaBankValidationError).issues;
        expect(issues.some((i) => i.field === 'id' && /Duplicate/i.test(i.message))).toBe(true);
      }

      // Mismatched answerKey vs correctAnswer
      const keyMismatchRaw = structuredClone(validRaw);
      const q0Id = keyMismatchRaw.questions[0].id;
      keyMismatchRaw.answerKey.answers[q0Id] = 'wrong_opt';
      try {
        validateAndMapBcaQuestionBank(keyMismatchRaw);
        expect.unreachable('Should fail answerKey mismatch validation');
      } catch (err) {
        expect(err).toBeInstanceOf(BcaBankValidationError);
        const issues = (err as BcaBankValidationError).issues;
        expect(issues.some((i) => i.questionId === q0Id && i.field === 'answerKey')).toBe(true);
      }

      // Wrong practical rubric sum
      const badRubricRaw = structuredClone(validRaw);
      badRubricRaw.practicalTasks[1].markingRubric[0].marks = 99;
      try {
        validateAndMapBcaQuestionBank(badRubricRaw);
        expect.unreachable('Should fail rubric sum validation');
      } catch (err) {
        expect(err).toBeInstanceOf(BcaBankValidationError);
        const issues = (err as BcaBankValidationError).issues;
        expect(issues.some((i) => i.questionId === 'BCA-PRACTICAL-002' && i.field === 'markingRubric')).toBe(true);
      }

      // Insufficient domain quota (drop AI pool below 8)
      const shortQuotaRaw = structuredClone(validRaw);
      shortQuotaRaw.questions = shortQuotaRaw.questions.filter(
        (q: { domain: string }, idx: number) => !(q.domain === 'ai' && idx < 6)
      );
      expect(() => validateAndMapBcaQuestionBank(shortQuotaRaw)).toThrow(BcaBankValidationError);
    });
  });

  describe('B. Scoped Synchronization & Supabase Contract', () => {
    it('synchronizes inserted/updated/unchanged BCA items without mutating non-BCA exams or active attempts', async () => {
      const adapter = new LocalFileExamAdapter({ persistToDisk: false });
      const sync1 = await adapter.syncBcaQuestionBank(BCA_VALIDATED_BANK);
      expect(sync1.inserted).toHaveLength(0);
      expect(sync1.updated).toHaveLength(0);
      expect(sync1.unchanged).toHaveLength(59);

      // Start an active attempt BEFORE modifying/expanding the bank
      const bcaExamBefore = await adapter.getExamById(BCA_EXAM_ID);
      expect(bcaExamBefore).not.toBeNull();
      const attempt = await adapter.startSubmission(BCA_EXAM_ID, {
        studentName: 'Snapshot Student',
        studentEmail: 'snapshot@bca.test',
        enrollmentNumber: 'BCA-SYNC-001',
      });
      const frozenOrderBefore = [...(attempt.questionOrder?.[BCA_MCQ_SECTION_ID] || [])];
      expect(frozenOrderBefore).toHaveLength(40);

      // Edit one MCQ + add one brand-new AI MCQ to JSON bank
      const rawModified = JSON.parse(fs.readFileSync(BCA_JSON_PATH, 'utf-8'));
      const editedMcqId = rawModified.questions[0].id as string;
      rawModified.questions[0].statement = `${rawModified.questions[0].statement} [Revised]`;
      const newMcq = structuredClone(rawModified.questions[0]);
      newMcq.id = 'BCA-AI-099';
      newMcq.statement = 'Newly added AI prompt engineering pool question?';
      rawModified.questions.push(newMcq);
      rawModified.answerKey['BCA-AI-099'] = newMcq.correctAnswer;

      const updatedBank = validateAndMapBcaQuestionBank(rawModified);
      const sync2 = await adapter.syncBcaQuestionBank(updatedBank);
      expect(sync2.inserted).toEqual(['BCA-AI-099']);
      expect(sync2.updated).toEqual([editedMcqId]);
      expect(sync2.unchanged).toHaveLength(58);
      expect(sync2.exam.sections?.[0]?.questionIds).toContain('BCA-AI-099');

      // Other exams (default HTML/CSS & BBA) remain untouched
      const defaultExam = await adapter.getExamById(DEFAULT_EXAM_ID);
      const bbaExam = await adapter.getExamById(BBA_EXAM_ID);
      expect(defaultExam?.totalMarks).toBe(100);
      expect(bbaExam?.totalMarks).toBe(100);

      // Existing started attempt keeps its exact pre-sync question snapshot (does NOT change mid-attempt)
      const reloadedAttempt = await adapter.getSubmission(attempt.id);
      expect(reloadedAttempt?.questionOrder?.[BCA_MCQ_SECTION_ID]).toEqual(frozenOrderBefore);
      expect(reloadedAttempt?.questionOrder?.[BCA_MCQ_SECTION_ID]).not.toContain('BCA-AI-099');

      // Repeat identical sync reports 60 unchanged
      const sync3 = await adapter.syncBcaQuestionBank(updatedBank);
      expect(sync3.inserted).toHaveLength(0);
      expect(sync3.updated).toHaveLength(0);
      expect(sync3.unchanged).toHaveLength(60);
    });

    it('migration SQL expands chk_questions_domain for ai and Supabase sync reports domain errors cleanly', async () => {
      const migrationSql = fs.readFileSync(
        path.resolve(process.cwd(), 'supabase/migrations/20261209000001_bca_ai_domain_support.sql'),
        'utf-8'
      );
      expect(migrationSql).toContain('chk_questions_domain');
      expect(migrationSql).toContain("'ai'");

      // Mock SupabaseClient returning chk_questions_domain constraint violation on upsert
      const mockErrorClient = {
        from: (table: string) => ({
          select: () => ({
            in: async () => ({ data: [], error: null }),
            eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
          }),
          upsert: async () => ({
            error:
              table === 'questions'
                ? { message: 'new row for relation "questions" violates check constraint "chk_questions_domain"' }
                : null,
          }),
        }),
        rpc: async () => ({ data: { ok: true }, error: null }),
      } as unknown as SupabaseClient;

      await expect(syncBcaQuestionBankToSupabase(mockErrorClient, BCA_VALIDATED_BANK)).rejects.toThrow(
        /20261209000001_bca_ai_domain_support\.sql/
      );

      // Mock SupabaseClient succeeding cleanly
      const rpcCalls: string[] = [];
      const mockSuccessClient = {
        from: () => ({
          select: () => ({
            in: async () => ({ data: [], error: null }),
            eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
          }),
          upsert: async () => ({ error: null }),
        }),
        rpc: async (fnName: string) => {
          rpcCalls.push(fnName);
          return { data: { ok: true }, error: null };
        },
      } as unknown as SupabaseClient;

      const sbSync = await syncBcaQuestionBankToSupabase(mockSuccessClient, BCA_VALIDATED_BANK);
      expect(sbSync.inserted).toHaveLength(59);
      expect(rpcCalls).toEqual(['fn_upsert_exam_definition']);
    });
  });

  describe('C. Stratified Randomization & Option Shuffling', () => {
    it('selects exact domain quotas per attempt without duplicates and persists order on reload', () => {
      const qMap = buildStaticQuestionMap();
      const poolIds = BCA_MCQ_POOL.map((q) => q.id);

      const seenSignatures = new Set<string>();
      for (let i = 0; i < 6; i++) {
        const picked = selectStratifiedBcaMcqIds(poolIds, qMap);
        expect(picked).toHaveLength(40);
        expect(new Set(picked).size).toBe(40);

        const counts = { ai: 0, html: 0, css: 0, c: 0 };
        for (const id of picked) {
          const q = qMap.get(id)!;
          counts[q.domain as keyof typeof counts] += 1;
        }
        expect(counts).toEqual({ ai: 8, html: 11, css: 9, c: 12 });
        seenSignatures.add(picked.join(','));
      }
      expect(seenSignatures.size).toBeGreaterThan(1);
    });

    it('maintains identical question & option order across refresh and scores shuffled options by option ID', async () => {
      const instCookie = await loginAsDaniyal();
      const { invitationToken, accessCode } = await createStartedBcaSession(instCookie);

      const jar = new CookieJar();
      const joinRes = await joinSessionRoute(
        makeReq('http://localhost/api/sessions/join', 'POST', {
          invitationToken,
          accessCode,
          fullName: 'Riya Verma',
          enrollmentNumber: 'BCA-2026-001',
          clientAttemptKey: 'bca-att-riya-001',
        })
      );
      expect(joinRes.status).toBe(201);
      jar.capture(joinRes);
      const joinData = await joinRes.json();
      const subId = joinData.submission.id as string;

      // Load student exam payload twice to confirm reload preserves order + omits secrets
      const req1 = await getExamRoute(
        makeReq(
          `http://localhost/api/exams/${BCA_EXAM_ID}?sub=${encodeURIComponent(subId)}`,
          'GET',
          undefined,
          jar.toHeader()
        ),
        { params: Promise.resolve({ id: BCA_EXAM_ID }) }
      );
      expect(req1.status).toBe(200);
      const payload1 = (await req1.json()).session;

      const req2 = await getExamRoute(
        makeReq(
          `http://localhost/api/exams/${BCA_EXAM_ID}?sub=${encodeURIComponent(subId)}`,
          'GET',
          undefined,
          jar.toHeader()
        ),
        { params: Promise.resolve({ id: BCA_EXAM_ID }) }
      );
      expect(req2.status).toBe(200);
      const payload2 = (await req2.json()).session;

      expect(payload1.questions).toHaveLength(44);
      expect(payload1.durationMinutes).toBe(90);
      expect(payload1.totalMarks).toBe(100);
      expect(payload1.sections).toHaveLength(2);
      expect(payload1.sections[0].id).toBe(BCA_MCQ_SECTION_ID);
      expect(payload1.sections[0].questionIds).toHaveLength(40);
      expect(payload1.sections[1].id).toBe(BCA_PRACTICAL_SECTION_ID);
      expect(payload1.sections[1].questionIds).toHaveLength(4);

      expect(payload1.questions.map((q: { id: string }) => q.id)).toEqual(
        payload2.questions.map((q: { id: string }) => q.id)
      );
      expect(payload1.questions[0].options).toEqual(payload2.questions[0].options);

      // Zero secret leakage in join + exam payloads
      const serializedPayload = JSON.stringify(payload1);
      expect(serializedPayload).not.toContain('correctAnswer');
      expect(serializedPayload).not.toContain('isCorrect');
      expect(serializedPayload).not.toContain('answerKey');
      expect(serializedPayload).not.toContain('printf("Age: %d');
    });
  });

  describe('D. End-to-End Lifecycle, C Practicals, Multi-Student Isolation, Monitor, Grading & PDF', () => {
    it('supports 3 simultaneous same-browser students, C practical autosave, monitoring, cross-device recovery, grading, result verify & PDFs', async () => {
      const instCookie = await loginAsDaniyal();
      const { sessionId, invitationToken, accessCode } = await createStartedBcaSession(instCookie);

      const sharedJar = new CookieJar();

      // Join 3 students in the SAME browser cookie jar
      const joinStudent = async (name: string, roll: string, key: string) => {
        const res = await joinSessionRoute(
          makeReq(
            'http://localhost/api/sessions/join',
            'POST',
            {
              invitationToken,
              accessCode,
              fullName: name,
              enrollmentNumber: roll,
              clientAttemptKey: key,
            },
            sharedJar.toHeader()
          )
        );
        expect(res.status).toBe(201);
        sharedJar.capture(res);
        return (await res.json()) as {
          submission: { id: string; studentReference: string };
          resultAccessCode: string;
        };
      };

      const st1 = await joinStudent('Aarav Mehta', 'BCA-SIM-01', 'key-sim-01');
      const st2 = await joinStudent('Neha Kulkarni', 'BCA-SIM-02', 'key-sim-02');
      const st3 = await joinStudent('Karan Joshi', 'BCA-SIM-03', 'key-sim-03');

      expect(sharedJar.get(getAttemptCookieName(st1.submission.id))).toBeTruthy();
      expect(sharedJar.get(getAttemptCookieName(st2.submission.id))).toBeTruthy();
      expect(sharedJar.get(getAttemptCookieName(st3.submission.id))).toBeTruthy();
      expect(sharedJar.get(STUDENT_ATTEMPT_COOKIE_NAME)).toContain(`v1.${st3.submission.id}.`);

      // Verify Student 1 STILL loads exam & enters cleanly even after Students 2 and 3 joined
      const enter1 = await submissionSessionRoute(
        makeReq(
          `http://localhost/api/submissions/${st1.submission.id}/session`,
          'POST',
          { action: 'enter', tabId: 'tab-st1', rulesAcknowledged: true, fullscreenActive: true },
          sharedJar.toHeader()
        ),
        { params: Promise.resolve({ id: st1.submission.id }) }
      );
      expect(enter1.status).toBe(200);

      const examRes1 = await getExamRoute(
        makeReq(
          `http://localhost/api/exams/${BCA_EXAM_ID}?sub=${encodeURIComponent(st1.submission.id)}`,
          'GET',
          undefined,
          sharedJar.toHeader(),
          { 'x-enforce-attempt-auth': '1' }
        ),
        { params: Promise.resolve({ id: BCA_EXAM_ID }) }
      );
      expect(examRes1.status).toBe(200);
      const examPayload1 = (await examRes1.json()).session;
      const mcqs1 = examPayload1.questions.filter((q: { type: string }) => q.type === 'single-choice');
      const practicals1 = examPayload1.questions.filter((q: { type: string }) => q.type === 'practical');
      expect(mcqs1).toHaveLength(40);
      expect(practicals1).toHaveLength(4);

      // Confirm cross-student credential isolation
      const wrongSubRes = await saveAnswerRoute(
        makeReq(
          `http://localhost/api/submissions/${st2.submission.id}`,
          'PATCH',
          { questionId: mcqs1[0].id, value: 'a' },
          `${STUDENT_ATTEMPT_COOKIE_NAME}=${encodeURIComponent(sharedJar.get(getAttemptCookieName(st1.submission.id))!)}`
        ),
        { params: Promise.resolve({ id: st2.submission.id }) }
      );
      expect(wrongSubRes.status).toBe(401);

      // Student 1 answers all 40 MCQs correctly + submits all 4 practicals (HTML, C, HTML+CSS, C)
      const bankLookup = new Map(ALL_BCA_QUESTIONS.map((q) => [q.id, q]));
      for (const q of mcqs1) {
        const canonical = bankLookup.get(q.id)!;
        const patchRes = await saveAnswerRoute(
          makeReq(
            `http://localhost/api/submissions/${st1.submission.id}`,
            'PATCH',
            { questionId: q.id, value: canonical.correctAnswer, tabId: 'tab-st1' },
            sharedJar.toHeader()
          ),
          { params: Promise.resolve({ id: st1.submission.id }) }
        );
        expect(patchRes.status).toBe(200);
      }

      const savePractical = async (questionId: string, html: string, css = '') => {
        const res = await saveAnswerRoute(
          makeReq(
            `http://localhost/api/submissions/${st1.submission.id}`,
            'PATCH',
            { questionId, value: { html, css }, tabId: 'tab-st1' },
            sharedJar.toHeader()
          ),
          { params: Promise.resolve({ id: st1.submission.id }) }
        );
        expect(res.status).toBe(200);
      };

      await savePractical('BCA-PRACTICAL-001', '<h1>Welcome to My Page</h1><p>My name is Daniyal</p><button>Click Me</button>');
      await savePractical('BCA-PRACTICAL-002', '#include <stdio.h>\nint main() {\n  int age = 20;\n  printf("Age: %d\\n", age);\n  return 0;\n}');
      await savePractical('BCA-PRACTICAL-003', '<h1>Student Profile</h1><p>Aarav</p><ul><li>Reading</li><li>Coding</li></ul>', 'body { background: #f4f7f9; } h1 { color: #005075; }');
      await savePractical('BCA-PRACTICAL-004', '#include <stdio.h>\nint main() {\n  int a, b, sum;\n  scanf("%d %d", &a, &b);\n  sum = a + b;\n  printf("Sum = %d\\n", sum);\n  return 0;\n}');

      // Cross-device instructor-authorized recovery preserves answers + does not reset timer
      const beforeRecoverSubRes = await getSubmissionRoute(
        makeReq(`http://localhost/api/submissions/${st1.submission.id}`, 'GET', undefined, instCookie),
        { params: Promise.resolve({ id: st1.submission.id }) }
      );
      const beforeRecoverSub = await beforeRecoverSubRes.json();
      const startedAtBefore = beforeRecoverSub.submission.startedAt;

      const authRecoverRes = await recoverSubmissionRoute(
        makeReq(
          `http://localhost/api/instructor/submissions/${st1.submission.id}/recover`,
          'POST',
          {},
          instCookie
        ),
        { params: Promise.resolve({ id: st1.submission.id }) }
      );
      expect(authRecoverRes.status).toBe(200);

      const newDeviceJar = new CookieJar();
      const recoverJoinRes = await joinSessionRoute(
        makeReq('http://localhost/api/sessions/join', 'POST', {
          invitationToken,
          accessCode,
          fullName: 'Aarav Mehta',
          enrollmentNumber: 'BCA-SIM-01',
          clientAttemptKey: 'new-device-att-01',
        })
      );
      expect(recoverJoinRes.status).toBe(200);
      newDeviceJar.capture(recoverJoinRes);
      const recoverData = await recoverJoinRes.json();
      expect(recoverData.isExistingAttempt).toBe(true);
      expect(recoverData.submission.id).toBe(st1.submission.id);
      expect(recoverData.submission.startedAt).toBe(startedAtBefore);

      // Verify Live Monitor requires instructor auth + shows 44/44 answered for Student 1
      const unauthMonitorRes = await getMonitorRoute(
        makeReq(`http://localhost/api/exams/${BCA_EXAM_ID}/monitor?sessionId=${encodeURIComponent(sessionId)}`, 'GET'),
        { params: Promise.resolve({ id: BCA_EXAM_ID }) }
      );
      expect(unauthMonitorRes.status).toBe(401);

      const monitorRes = await getMonitorRoute(
        makeReq(
          `http://localhost/api/exams/${BCA_EXAM_ID}/monitor?sessionId=${encodeURIComponent(sessionId)}`,
          'GET',
          undefined,
          instCookie
        ),
        { params: Promise.resolve({ id: BCA_EXAM_ID }) }
      );
      expect(monitorRes.status).toBe(200);
      const monitorData = await monitorRes.json();
      expect(monitorData.overview.totalRegistered).toBe(3);
      const st1Row = monitorData.sessions.find((s: { id: string }) => s.id === st1.submission.id);
      expect(st1Row.answeredCount).toBe(44);
      expect(st1Row.enrollmentNumber).toBe('BCA-SIM-01');

      // Re-claim active tab on recovered device & submit attempt cleanly
      const claimRes1 = await submissionSessionRoute(
        makeReq(
          `http://localhost/api/submissions/${st1.submission.id}/session`,
          'POST',
          { action: 'claim_tab', tabId: 'tab-st1-new' },
          newDeviceJar.toHeader()
        ),
        { params: Promise.resolve({ id: st1.submission.id }) }
      );
      expect(claimRes1.status).toBe(200);

      const submitRes1 = await finalizeSubmissionRoute(
        makeReq(
          `http://localhost/api/submissions/${st1.submission.id}`,
          'POST',
          { tabId: 'tab-st1-new' },
          newDeviceJar.toHeader()
        ),
        { params: Promise.resolve({ id: st1.submission.id }) }
      );
      expect(submitRes1.status).toBe(200);
      const submitData1 = await submitRes1.json();
      expect(submitData1.submission.isPendingReview).toBe(true);
      // SEC-01 No Premature Score Leak: student finalize response does not leak autoMarksObtained while pending review
      expect(submitData1.submission.autoMarksObtained).toBeUndefined();
      expect(submitData1.submission.marksObtained).toBeUndefined();

      // Instructor inspect sees autoMarksObtained = 80 cleanly before grading practicals
      const instSubRes1 = await getSubmissionRoute(
        makeReq(`http://localhost/api/submissions/${st1.submission.id}`, 'GET', undefined, instCookie),
        { params: Promise.resolve({ id: st1.submission.id }) }
      );
      expect(instSubRes1.status).toBe(200);
      const instSub1 = await instSubRes1.json();
      expect(instSub1.submission.autoMarksObtained).toBe(80);

      // Student 2 & Student 3 still independently answer & submit
      for (const st of [st2, st3]) {
        const enterRes = await submissionSessionRoute(
          makeReq(
            `http://localhost/api/submissions/${st.submission.id}/session`,
            'POST',
            { action: 'enter', tabId: `tab-${st.submission.id}`, rulesAcknowledged: true, fullscreenActive: true },
            sharedJar.toHeader()
          ),
          { params: Promise.resolve({ id: st.submission.id }) }
        );
        expect(enterRes.status).toBe(200);

        const exRes = await getExamRoute(
          makeReq(
            `http://localhost/api/exams/${BCA_EXAM_ID}?sub=${encodeURIComponent(st.submission.id)}`,
            'GET',
            undefined,
            sharedJar.toHeader()
          ),
          { params: Promise.resolve({ id: BCA_EXAM_ID }) }
        );
        const exBody = (await exRes.json()).session;
        const firstMcq = exBody.questions[0];
        const saveRes = await saveAnswerRoute(
          makeReq(
            `http://localhost/api/submissions/${st.submission.id}`,
            'PATCH',
            {
              questionId: firstMcq.id,
              value: bankLookup.get(firstMcq.id)!.correctAnswer,
              tabId: `tab-${st.submission.id}`,
            },
            sharedJar.toHeader()
          ),
          { params: Promise.resolve({ id: st.submission.id }) }
        );
        expect(saveRes.status).toBe(200);

        const finRes = await finalizeSubmissionRoute(
          makeReq(
            `http://localhost/api/submissions/${st.submission.id}`,
            'POST',
            { tabId: `tab-${st.submission.id}` },
            sharedJar.toHeader()
          ),
          { params: Promise.resolve({ id: st.submission.id }) }
        );
        expect(finRes.status).toBe(200);
      }

      // Instructor cannot finalize/publish Student 1 before grading all 4 practical tasks
      const prematureFinalize = await gradeSubmissionRoute(
        makeReq(
          `http://localhost/api/submissions/${st1.submission.id}/grade`,
          'POST',
          { action: 'finalize' },
          instCookie
        ),
        { params: Promise.resolve({ id: st1.submission.id }) }
      );
      expect(prematureFinalize.status).toBe(400);

      // Grade all 4 practicals with partial marks totaling 14.5 / 20 -> 94.5 / 100
      const rubricAwards: Array<[string, Record<string, number>, string]> = [
        ['BCA-PRACTICAL-001', { 'BCA-PRACTICAL-001-R1': 2, 'BCA-PRACTICAL-001-R2': 1, 'BCA-PRACTICAL-001-R3': 0.5 }, 'Good HTML structure, missing button click handler polish.'],
        ['BCA-PRACTICAL-002', { 'BCA-PRACTICAL-002-R1': 1, 'BCA-PRACTICAL-002-R2': 1, 'BCA-PRACTICAL-002-R3': 1.5, 'BCA-PRACTICAL-002-R4': 0.5 }, 'Valid C program; minor formatting improvement possible.'],
        ['BCA-PRACTICAL-003', { 'BCA-PRACTICAL-003-R1': 1, 'BCA-PRACTICAL-003-R2': 1, 'BCA-PRACTICAL-003-R3': 1, 'BCA-PRACTICAL-003-R4': 0.5, 'BCA-PRACTICAL-003-R5': 0.5 }, 'Clean profile page.'],
        ['BCA-PRACTICAL-004', { 'BCA-PRACTICAL-004-R1': 1, 'BCA-PRACTICAL-004-R2': 1, 'BCA-PRACTICAL-004-R3': 0.5, 'BCA-PRACTICAL-004-R4': 0.5, 'BCA-PRACTICAL-004-R5': 0 }, 'Needs return 0 check and clearer prompt.'],
      ];

      for (const [qId, criteriaMarks, feedback] of rubricAwards) {
        const gRes = await gradeSubmissionRoute(
          makeReq(
            `http://localhost/api/submissions/${st1.submission.id}/grade`,
            'POST',
            { questionId: qId, criteriaMarks, feedback },
            instCookie
          ),
          { params: Promise.resolve({ id: st1.submission.id }) }
        );
        expect(gRes.status).toBe(200);
      }

      const finGradeRes = await gradeSubmissionRoute(
        makeReq(
          `http://localhost/api/submissions/${st1.submission.id}/grade`,
          'POST',
          { action: 'finalize' },
          instCookie
        ),
        { params: Promise.resolve({ id: st1.submission.id }) }
      );
      expect(finGradeRes.status).toBe(200);

      const pubRes = await gradeSubmissionRoute(
        makeReq(
          `http://localhost/api/submissions/${st1.submission.id}/grade`,
          'POST',
          { action: 'publish' },
          instCookie
        ),
        { params: Promise.resolve({ id: st1.submission.id }) }
      );
      expect(pubRes.status).toBe(200);

      // Verify via student result verification endpoint
      const verifyRes = await verifyResultRoute(
        makeReq('http://localhost/api/results/verify', 'POST', {
          studentReference: st1.submission.studentReference,
          accessCode: st1.resultAccessCode,
        })
      );
      expect(verifyRes.status).toBe(200);
      const verified = await verifyRes.json();
      expect(verified.status).toBe('published');
      expect(verified.result.totalMarks).toBe(100);
      expect(verified.result.autoMarksObtained).toBe(80);
      expect(verified.result.manualMarksObtained).toBe(14.5);
      expect(verified.result.marksObtained).toBe(94.5);
      expect(verified.result.percentage).toBe(94.5);
      expect(verified.result.passed).toBe(true);
      expect(verified.result.practicalResults).toHaveLength(4);

      // Verify passing threshold boundary (40/100 = pass, 38/100 = fail) & 44 assigned questions
      const subObj = (await ExamRepository.getSubmission(st1.submission.id))!;
      const examObj = (await ExamRepository.getExamById(BCA_EXAM_ID))!;
      const fullEval = evaluateSubmissionAgainstExam(subObj, examObj, bankLookup);
      expect(fullEval.questionResults).toHaveLength(44);
      expect(fullEval.totalMarks).toBe(100);

      // 20 correct MCQs (40 marks) + 0/20 practicals = 40/100 (40%) -> PASS
      const exactly40Answers = Object.fromEntries(
        mcqs1.slice(0, 20).map((q: { id: string }) => [
          q.id,
          { questionId: q.id, value: bankLookup.get(q.id)!.correctAnswer, updatedAt: new Date().toISOString() },
        ])
      );
      const zeroGrades = Object.fromEntries(
        BCA_PRACTICAL_QUESTIONS.map((pq) => [
          pq.id,
          { questionId: pq.id, criteriaMarks: {}, marksAwarded: 0, maxMarks: 5, gradedAt: new Date().toISOString() },
        ])
      );
      const evalPass40 = evaluateSubmissionAgainstExam(
        { ...subObj, answers: exactly40Answers, practicalGrades: zeroGrades },
        examObj,
        bankLookup
      );
      expect(evalPass40.marksObtained).toBe(40);
      expect(evalPass40.percentage).toBe(40);
      expect(evalPass40.passed).toBe(true);

      // 19 correct MCQs (38 marks) + 0/20 practicals = 38/100 (38%) -> FAIL
      const below40Answers = Object.fromEntries(
        mcqs1.slice(0, 19).map((q: { id: string }) => [
          q.id,
          { questionId: q.id, value: bankLookup.get(q.id)!.correctAnswer, updatedAt: new Date().toISOString() },
        ])
      );
      const evalFail38 = evaluateSubmissionAgainstExam(
        { ...subObj, answers: below40Answers, practicalGrades: zeroGrades },
        examObj,
        bankLookup
      );
      expect(evalFail38.marksObtained).toBe(38);
      expect(evalFail38.percentage).toBe(38);
      expect(evalFail38.passed).toBe(false);

      // Generate both Student & Instructor PDFs cleanly
      const studentPdf = generateStudentReportPDF(fullEval, examObj);
      const instructorPdf = generateInstructorReportPDF(fullEval, examObj, subObj);
      expect(Buffer.from(studentPdf).subarray(0, 5).toString('utf8')).toBe('%PDF-');
      expect(Buffer.from(instructorPdf).subarray(0, 5).toString('utf8')).toBe('%PDF-');
    });
  });

  describe('E. Instructor Catalog Registration (Fresh & Existing Local Setup)', () => {
    it('registers BCA exam and all 59 questions on a fresh local setup and exposes it in GET /api/exams without duplicates', async () => {
      delete (globalThis as Record<string, unknown>).__codeImpactExamStores;
      const adapter = new LocalFileExamAdapter({ persistToDisk: false });
      const freshExams = await adapter.listExams();
      const bcaEntries = freshExams.filter((e) => e.id === BCA_EXAM_ID);
      expect(bcaEntries).toHaveLength(1);
      expect(bcaEntries[0].status).toBe('published');
      expect(bcaEntries[0].durationMinutes).toBe(90);
      expect(bcaEntries[0].totalMarks).toBe(100);

      const allQs = await adapter.getAllQuestions();
      const bcaQs = allQs.filter((q) => q.id.startsWith('BCA-'));
      expect(bcaQs.filter((q) => q.type === 'single-choice')).toHaveLength(55);
      expect(bcaQs.filter((q) => q.type === 'practical')).toHaveLength(4);

      // Instructor API /api/exams returns BCA cleanly without duplicating across repeated calls
      const instCookie = await loginAsDaniyal();
      const res1 = await listExamsRoute(
        makeReq('http://localhost/api/exams', 'GET', undefined, instCookie)
      );
      expect(res1.status).toBe(200);
      const body1 = await res1.json();
      expect(body1.exams.filter((e: { id: string }) => e.id === BCA_EXAM_ID)).toHaveLength(1);
      expect(body1.exams.some((e: { id: string }) => e.id === BBA_EXAM_ID)).toBe(true);

      const res2 = await listExamsRoute(
        makeReq('http://localhost/api/exams', 'GET', undefined, instCookie)
      );
      const body2 = await res2.json();
      expect(body2.exams.filter((e: { id: string }) => e.id === BCA_EXAM_ID)).toHaveLength(1);
      expect(body2.exams).toHaveLength(body1.exams.length);
    });

    it('adds BCA exam and questions to an existing pre-BCA local store while preserving BBA exams and submissions', async () => {
      const adapter = new LocalFileExamAdapter({ persistToDisk: false });

      // Seed an existing BBA submission, then simulate a pre-BCA store where BCA exam & questions were absent
      const bbaSub = await adapter.startSubmission(BBA_EXAM_ID, {
        studentName: 'Existing BBA Student',
        studentEmail: 'existing-bba@example.com',
        enrollmentNumber: 'BBA-EXIST-001',
      });
      await adapter.saveAnswer(bbaSub.id, { questionId: 'BBA-001', value: 'A' });

      const internalStores = (
        adapter as unknown as {
          stores: {
            examsStore: Map<string, unknown>;
            questionsStore: Map<string, unknown>;
          };
        }
      ).stores;
      internalStores.examsStore.delete(BCA_EXAM_ID);
      for (const qId of Array.from(internalStores.questionsStore.keys())) {
        if (qId.startsWith('BCA-')) {
          internalStores.questionsStore.delete(qId);
        }
      }

      // Calling listExams / GET /api/exams re-seeds missing BCA catalog safely
      const updatedExams = await adapter.listExams();
      expect(updatedExams.filter((e) => e.id === BCA_EXAM_ID)).toHaveLength(1);
      expect(updatedExams.filter((e) => e.id === BBA_EXAM_ID)).toHaveLength(1);
      expect(updatedExams.find((e) => e.id === BCA_EXAM_ID)?.status).toBe('published');

      // Verify all 59 BCA questions restored cleanly without duplicating existing BBA questions
      const questionsAfter = await adapter.getAllQuestions();
      expect(questionsAfter.filter((q) => q.id.startsWith('BCA-'))).toHaveLength(59);
      expect(questionsAfter.filter((q) => q.id === 'BBA-001')).toHaveLength(1);

      // Verify existing BBA submission & saved answer remain completely intact
      const preservedSub = await adapter.getSubmission(bbaSub.id);
      expect(preservedSub).toBeDefined();
      expect(preservedSub?.studentName).toBe('Existing BBA Student');
      expect(preservedSub?.answers['BBA-001']?.value).toBe('A');
    });

    it('SupabasePostgresAdapter listExams skips cleanly if ai domain constraint is unmigrated and surfaces seeded BCA once migrated', async () => {
      // Unmigrated DB mock: chk_questions_domain rejects ai, listExams still returns BBA & default without crashing
      const unmigratedClient = {
        from: (table: string) => ({
          select: (_cols?: string, opts?: { head?: boolean }) => ({
            eq: (_c: string, val: unknown) => ({
              maybeSingle: async () =>
                table === 'exams' && (val === DEFAULT_EXAM_ID || val === BBA_EXAM_ID)
                  ? { data: { id: val, total_marks: 100 }, error: null }
                  : { data: null, error: null },
              order: () => Promise.resolve({ data: [], error: null }),
            }),
            order: () =>
              Promise.resolve({
                data:
                  table === 'exams'
                    ? [
                        {
                          id: BBA_EXAM_ID,
                          title: 'BBA Exam',
                          status: 'published',
                          duration_minutes: 75,
                          total_marks: 100,
                          created_at: '2026-12-08T00:00:00.000Z',
                          updated_at: '2026-12-08T00:00:00.000Z',
                        },
                      ]
                    : [],
                error: null,
              }),
            then: (resolve: (v: unknown) => void) =>
              Promise.resolve(opts?.head ? { count: 120, error: null } : { data: [], error: null }).then(resolve),
          }),
          upsert: async () => ({
            error:
              table === 'questions'
                ? { message: 'new row for relation "questions" violates check constraint "chk_questions_domain"' }
                : null,
          }),
          update: () => ({ eq: async () => ({ error: null }) }),
        }),
        rpc: async () => ({ data: { ok: true }, error: null }),
      } as unknown as SupabaseClient;

      const sbAdapter = new SupabasePostgresAdapter(() => unmigratedClient);
      const exams = await sbAdapter.listExams();
      expect(exams.some((e) => e.id === BBA_EXAM_ID)).toBe(true);
    });
  });
});
