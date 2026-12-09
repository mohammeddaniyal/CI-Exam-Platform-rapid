import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { GET as listExams } from '../src/app/api/exams/route';
import { GET as getExam } from '../src/app/api/exams/[id]/route';
import { POST as startSubmission } from '../src/app/api/submissions/route';
import {
  GET as getSubmission,
  PATCH as saveAnswer,
  POST as finalizeSubmission,
} from '../src/app/api/submissions/[id]/route';
import { POST as sessionAction } from '../src/app/api/submissions/[id]/session/route';
import { POST as gradeSubmission } from '../src/app/api/submissions/[id]/grade/route';
import { POST as verifyResult } from '../src/app/api/results/verify/route';
import { GET as downloadReport } from '../src/app/api/reports/[submissionId]/route';
import {
  ALL_BBA_QUESTIONS,
  BBA_LEGACY_QUESTIONS,
  BBA_QUESTIONS,
} from '../src/data/bba-questions';
import {
  BBA_EXAM_DURATION_MINUTES,
  BBA_EXAM_ID,
  BBA_EXAM_PASSING_MARKS,
  BBA_EXAM_PASSING_PERCENTAGE,
  BBA_EXAM_SECTIONS,
  BBA_EXAM_TITLE,
  BBA_EXAM_TOTAL_MARKS,
  BBA_LEGACY_EXAM_ID,
  BBA_LEGACY_EXAM_TOTAL_MARKS,
  HISTORICAL_BBA_90_QUESTION_MARKS,
  buildBbaExamDefinition,
  buildLegacyBbaExamDefinition,
} from '../src/data/bba-exam-blueprint';
import { ExamRepository } from '../src/lib/data/exam-repository';
import {
  SupabasePostgresAdapter,
  syncQuestionsAndDefaultExamToSupabase,
} from '../src/lib/data/adapters/supabase-postgres-adapter';
import {
  buildDefaultExamDefinition,
  buildStaticQuestionMap,
  toDbSectionId,
} from '../src/lib/data/repository-helpers';
import { evaluateSubmission } from '../src/lib/evaluation/evaluator';
import { buildStudentReportDiagnostics } from '../src/lib/pdf/student-report-diagnostics';
import {
  generateInstructorReportPDF,
  generateStudentReportPDF,
} from '../src/lib/pdf/report-generator';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  createInstructorSessionToken,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import { RESULT_AUTH_COOKIE_NAME } from '../src/lib/security/result-auth';
import { resetAllResultVerifyRateLimits } from '../src/lib/security/rate-limiter';
import { DEFAULT_EXAM_ID } from '../src/lib/data/repository-helpers';

const ORIGINAL_ENV = { ...process.env };

interface RawJsonQuestion {
  id: string;
  topic: string;
  type: string;
  difficulty: string;
  marks: number;
  statement: string;
  options?: Array<{ id: string; text: string }>;
  correctAnswer?: string;
  instructions?: string[];
  grading?: {
    criteria?: Array<{
      id: string;
      title: string;
      description: string;
      maxMarks: number;
    }>;
  };
}

interface RawBbaJson {
  exam: {
    id: string;
    title: string;
    totalMarks: number;
    passingPercentage: number;
    passingMarks: number;
  };
  sections: Array<{
    id: string;
    title: string;
    order: number;
    questionIds: string[];
    marks: number;
  }>;
  questions: RawJsonQuestion[];
}

function loadReferenceJson(): RawBbaJson {
  const movedPath = path.resolve(process.cwd(), 'question-banks', 'BBA-QUESTIONS.json');
  const rootPath = path.resolve(process.cwd(), 'BBA-QUESTIONS.json');
  const jsonPath = fs.existsSync(movedPath) ? movedPath : rootPath;
  return JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as RawBbaJson;
}

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

function makeJsonReq(
  url: string,
  method: string,
  body?: unknown,
  cookies?: Record<string, string>,
  headers?: Record<string, string>
): NextRequest {
  const cookieHeader = cookies
    ? Object.entries(cookies)
        .map(([key, value]) => `${key}=${value}`)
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

function pdfRawUnescaped(pdfBytes: Uint8Array): string {
  return Buffer.from(pdfBytes)
    .toString('latin1')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')');
}

describe('BBA Question Bank, Blueprint & Static Source Verification', () => {
  it('matches all 40 MCQs and legacy BBA-041 against BBA-QUESTIONS.json and allocates 70 MCQ + 30 descriptive (6x5) totaling 100 marks', () => {
    const raw = loadReferenceJson();
    expect(raw.questions).toHaveLength(41);
    expect(BBA_QUESTIONS).toHaveLength(45);
    expect(BBA_LEGACY_QUESTIONS).toHaveLength(1);
    expect(ALL_BBA_QUESTIONS).toHaveLength(46);

    const UPGRADED_MEDIUM_MCQ_IDS = new Set([
      'BBA-007',
      'BBA-013',
      'BBA-016',
      'BBA-021',
      'BBA-024',
      'BBA-027',
      'BBA-032',
      'BBA-034',
      'BBA-036',
      'BBA-040',
    ]);
    const jsonById = new Map(raw.questions.map((q) => [q.id, q]));
    const seenIds = new Set<string>();

    let easyMcqCount = 0;
    let easyMcqMarks = 0;
    let mediumMcqCount = 0;
    let mediumMcqMarks = 0;
    let descriptiveCount = 0;
    let descriptiveMarks = 0;

    for (const q of BBA_QUESTIONS) {
      expect(seenIds.has(q.id)).toBe(false);
      seenIds.add(q.id);
      expect(q.domain).toBe('business');
      expect(q.status).toBe('approved');

      if (q.type === 'single-choice') {
        const refQ = jsonById.get(q.id);
        expect(refQ).toBeDefined();
        expect(q.statement).toBe(refQ!.statement);
        expect(q.topic).toBe(refQ!.topic);
        const expectedMarks = UPGRADED_MEDIUM_MCQ_IDS.has(q.id) ? 2 : refQ!.marks;
        expect(q.marks).toBe(expectedMarks);
        expect(HISTORICAL_BBA_90_QUESTION_MARKS[q.id]).toBe(refQ!.marks);
        expect(q.options).toHaveLength(4);
        expect(q.options!.map((o) => o.id)).toEqual(refQ!.options!.map((o) => o.id));
        expect(q.correctAnswer).toBe(refQ!.correctAnswer);
        expect(q.options!.filter((o) => o.isCorrect).map((o) => o.id)).toEqual([
          refQ!.correctAnswer,
        ]);
        if (q.difficulty === 'easy') {
          easyMcqCount += 1;
          easyMcqMarks += q.marks;
        } else {
          expect(q.difficulty).toBe('medium');
          expect(refQ!.difficulty).toBe('moderate');
          mediumMcqCount += 1;
          mediumMcqMarks += q.marks;
        }
      } else {
        expect(q.type).toBe('descriptive');
        expect(q.difficulty).toBe('medium');
        expect(q.shortTitle).toBeTruthy();
        expect(q.instructions && q.instructions.length).toBeGreaterThanOrEqual(2);
        expect(q.practicalCriteria).toHaveLength(1);
        expect(q.practicalCriteria![0].marks).toBe(q.marks);
        descriptiveCount += 1;
        descriptiveMarks += q.marks;
      }
    }

    const descriptiveQs = BBA_QUESTIONS.filter((q) => q.type === 'descriptive');
    expect(descriptiveQs.map((q) => q.id)).toEqual([
      'BBA-D41',
      'BBA-D42',
      'BBA-D43',
      'BBA-D44',
      'BBA-D45',
    ]);
    expect(descriptiveQs.map((q) => q.marks)).toEqual([6, 6, 6, 6, 6]);

    const legacyQ41 = BBA_LEGACY_QUESTIONS[0];
    const refQ41 = jsonById.get('BBA-041')!;
    expect(legacyQ41.id).toBe('BBA-041');
    expect(legacyQ41.marks).toBe(30);
    expect(legacyQ41.instructions).toEqual(refQ41.instructions);
    expect(legacyQ41.practicalCriteria).toHaveLength(5);

    expect(easyMcqCount).toBe(20);
    expect(easyMcqMarks).toBe(40);
    expect(mediumMcqCount).toBe(20);
    expect(mediumMcqMarks).toBe(30);
    expect(descriptiveCount).toBe(5);
    expect(descriptiveMarks).toBe(30);
    expect(easyMcqMarks + mediumMcqMarks + descriptiveMarks).toBe(100);
  });

  it('builds the 9-section v2 BBA exam blueprint totaling 100 marks across 45 questions with closed 90-mark legacy fallback', () => {
    const raw = loadReferenceJson();
    const exam = buildBbaExamDefinition(buildStaticQuestionMap());
    const legacyExam = buildLegacyBbaExamDefinition(buildStaticQuestionMap());

    expect(exam.id).toBe(BBA_EXAM_ID);
    expect(exam.status).toBe('published');
    expect(exam.title).toBe(BBA_EXAM_TITLE);
    expect(exam.durationMinutes).toBe(BBA_EXAM_DURATION_MINUTES);
    expect(exam.durationMinutes).toBe(75);
    expect(exam.totalMarks).toBe(BBA_EXAM_TOTAL_MARKS);
    expect(exam.totalMarks).toBe(100);
    expect(exam.passingPercentage).toBe(BBA_EXAM_PASSING_PERCENTAGE);
    expect(Math.round(((exam.passingPercentage ?? 0) / 100) * exam.totalMarks)).toBe(
      BBA_EXAM_PASSING_MARKS
    );
    expect(BBA_EXAM_PASSING_MARKS).toBe(40);
    expect(exam.allowPartialCredit).toBe(false);
    expect(exam.sections).toHaveLength(9);

    const mappedQuestionIds = exam.sections.flatMap((s) => s.questionIds);
    expect(mappedQuestionIds).toHaveLength(45);
    expect(new Set(mappedQuestionIds).size).toBe(45);
    expect(
      exam.sections.reduce((sum, s) => sum + (s.marks ?? 0), 0)
    ).toBe(100);
    expect(exam.sections.map((s) => s.marks)).toEqual([10, 11, 10, 14, 9, 7, 5, 4, 30]);

    for (let i = 0; i < 8; i++) {
      expect(exam.sections[i].id).toBe(raw.sections[i].id);
      expect(exam.sections[i].title).toBe(raw.sections[i].title);
      expect(exam.sections[i].questionIds).toEqual(raw.sections[i].questionIds);
      expect(exam.sections[i].marks).toBe(BBA_EXAM_SECTIONS[i].marks);
    }
    expect(exam.sections[8].id).toBe('BBA-SEC-09');
    expect(BBA_EXAM_SECTIONS[8].questionIds).toEqual([
      'BBA-D41',
      'BBA-D42',
      'BBA-D43',
      'BBA-D44',
      'BBA-D45',
    ]);
    expect(exam.sections[8].marks).toBe(30);

    expect(legacyExam.id).toBe(BBA_LEGACY_EXAM_ID);
    expect(legacyExam.status).toBe('closed');
    expect(legacyExam.totalMarks).toBe(BBA_LEGACY_EXAM_TOTAL_MARKS);
    expect(legacyExam.passingPercentage).toBe(40);
    expect(legacyExam.sections[8].questionIds).toEqual(['BBA-041']);
  });

  it('does not import or read BBA-QUESTIONS.json at runtime inside src/', () => {
    const srcDir = path.resolve(process.cwd(), 'src');
    const sourceFiles = collectSourceFiles(srcDir);
    const runtimeImportOrReadPattern =
      /(?:from\s+['"][^'"]*BBA-QUESTIONS\.json|require\s*\(\s*['"][^'"]*BBA-QUESTIONS\.json|readFile(?:Sync)?\s*\([^\n]*BBA-QUESTIONS\.json|fetch\s*\([^\n]*BBA-QUESTIONS\.json)/;
    const offenders = sourceFiles.filter((filePath) =>
      runtimeImportOrReadPattern.test(fs.readFileSync(filePath, 'utf-8'))
    );
    expect(offenders).toEqual([]);
  });
});

describe('BBA Descriptive Workflow, Rubric Grading, Publishing & Security', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Test-Key-BBA-Verification-2026';
    process.env.AUTH_SECRET = 'test-auth-secret-hmac-key-0123456789';
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
  });

  afterEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    await resetAllInstructorAuthRateLimits();
    await resetAllResultVerifyRateLimits();
  });

  it('executes full student attempt, descriptive persistence, security blocks, instructor rubric grading, publishing, result verify, and PDF generation', async () => {
    // 1. Catalog listing: coexists cleanly alongside Milestone A without key collisions
    const preInstructorToken = await createInstructorSessionToken();
    const catalogRes = await listExams(
      makeJsonReq('http://localhost/api/exams', 'GET', undefined, {
        [INSTRUCTOR_AUTH_COOKIE_NAME]: preInstructorToken,
      })
    );
    expect(catalogRes.status).toBe(200);
    const catalogBody = await catalogRes.json();
    const examIds = (catalogBody.exams as Array<{ id: string }>).map((e) => e.id);
    expect(examIds).toContain(BBA_EXAM_ID);
    expect(examIds).toContain(DEFAULT_EXAM_ID);

    // 2. Sanitized student payload preserves instructions & rubric criteria while stripping keys
    const examRes = await getExam(
      new Request(`http://localhost/api/exams/${BBA_EXAM_ID}`),
      { params: Promise.resolve({ id: BBA_EXAM_ID }) }
    );
    expect(examRes.status).toBe(200);
    const examBody = await examRes.json();
    const serializedExam = JSON.stringify(examBody);
    expect(serializedExam).not.toContain('"correctAnswer"');
    expect(serializedExam).not.toContain('"explanation"');
    expect(serializedExam).not.toContain('"isCorrect"');
    expect(examBody.session.questions).toHaveLength(45);
    const sanitizedDescQ = examBody.session.questions.find(
      (q: { id: string }) => q.id === 'BBA-D41'
    );
    expect(sanitizedDescQ.type).toBe('descriptive');
    expect(sanitizedDescQ.shortTitle).toBe('Understanding AI');
    expect(sanitizedDescQ.marks).toBe(6);
    expect(sanitizedDescQ.instructions).toHaveLength(2);
    expect(sanitizedDescQ.practicalCriteria).toHaveLength(1);

    // 3. Student starts attempt and enters session
    const startRes = await startSubmission(
      makeJsonReq('http://localhost/api/submissions', 'POST', {
        examId: BBA_EXAM_ID,
        studentName: 'Meera Kulkarni',
        studentEmail: 'meera.kulkarni@example.com',
        clientAttemptKey: 'bba-full-lifecycle-attempt-1',
      })
    );
    expect(startRes.status).toBe(201);
    const started = await startRes.json();
    const submissionId = started.submission.id as string;
    const studentReference = started.studentReference as string;
    const accessCode = started.accessCode as string;
    expect(studentReference).toMatch(/^CI-\d{4}-[A-Z0-9]{5}$/);
    expect(accessCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    const attemptCookie = extractSetCookieValue(startRes, 'ci_attempt_auth');
    expect(attemptCookie).toBeTruthy();
    const studentCookies = { ci_attempt_auth: attemptCookie as string };
    const tabId = 'tab-bba-student-1';

    const enterRes = await sessionAction(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/session`,
        'POST',
        { action: 'enter', tabId, rulesAcknowledged: true, fullscreenActive: true },
        studentCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(enterRes.status).toBe(200);

    // 4. Server validation rejects forged object & oversized string payloads for descriptive
    const forgedDescriptive = await saveAnswer(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'PATCH',
        {
          questionId: 'BBA-D41',
          value: { text: 'forged', marksAwarded: 30 },
          tabId,
        },
        studentCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(forgedDescriptive.status).toBe(400);

    const oversizedDescriptive = await saveAnswer(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'PATCH',
        {
          questionId: 'BBA-D41',
          value: 'A'.repeat(50001),
          tabId,
        },
        studentCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(oversizedDescriptive.status).toBe(400);

    // 5. Answer 10 easy MCQs (20 marks) + 6 medium MCQs
    //    plus wrong answers on the remaining MCQs, and multiline essays for Section 9
    const easyQuestions = BBA_QUESTIONS.filter(
      (q) => q.type === 'single-choice' && q.difficulty === 'easy'
    );
    const mediumQuestions = BBA_QUESTIONS.filter(
      (q) => q.type === 'single-choice' && q.difficulty === 'medium'
    );
    const expectedAutoMarks =
      easyQuestions.slice(0, 10).reduce((sum, q) => sum + q.marks, 0) +
      mediumQuestions.slice(0, 6).reduce((sum, q) => sum + q.marks, 0);

    for (let i = 0; i < easyQuestions.length; i++) {
      const q = easyQuestions[i];
      const chosen =
        i < 10
          ? (q.correctAnswer as string)
          : q.options!.find((o) => o.id !== q.correctAnswer)!.id;
      const res = await saveAnswer(
        makeJsonReq(
          `http://localhost/api/submissions/${submissionId}`,
          'PATCH',
          { questionId: q.id, value: chosen, tabId },
          studentCookies
        ),
        { params: Promise.resolve({ id: submissionId }) }
      );
      expect(res.status).toBe(200);
    }

    for (let i = 0; i < mediumQuestions.length; i++) {
      const q = mediumQuestions[i];
      const chosen =
        i < 6
          ? (q.correctAnswer as string)
          : q.options!.find((o) => o.id !== q.correctAnswer)!.id;
      const res = await saveAnswer(
        makeJsonReq(
          `http://localhost/api/submissions/${submissionId}`,
          'PATCH',
          { questionId: q.id, value: chosen, tabId },
          studentCookies
        ),
        { params: Promise.resolve({ id: submissionId }) }
      );
      expect(res.status).toBe(200);
    }

    const descriptiveResponses: Record<string, string> = {
      'BBA-D41': 'AI automates repetitive tasks; Generative AI drafts emails and content for shops.',
      'BBA-D42': 'Clear context and the SCOPE prompting approach help obtain accurate business outputs.',
      'BBA-D43': 'HR can screen resumes and Customer Support can draft consistent replies under review.',
      'BBA-D44': 'Google Sheets tracks daily SKU revenue and Gemini highlights slow-moving inventory trends.',
      'BBA-D45': 'Tools like ChatGPT, Sheets, Gamma, and email assistants help, provided facts are always verified.',
    };

    for (const [qId, text] of Object.entries(descriptiveResponses)) {
      const saveDescRes = await saveAnswer(
        makeJsonReq(
          `http://localhost/api/submissions/${submissionId}`,
          'PATCH',
          { questionId: qId, value: text, tabId },
          studentCookies
        ),
        { params: Promise.resolve({ id: submissionId }) }
      );
      expect(saveDescRes.status).toBe(200);
    }

    // 6. Refresh/reload recovery preserves descriptive responses and reveals no premature scores
    const reloadRes = await getSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'GET',
        undefined,
        studentCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(reloadRes.status).toBe(200);
    const reloadBody = await reloadRes.json();
    expect(reloadBody.submission.answers['BBA-D41'].value).toBe(descriptiveResponses['BBA-D41']);
    expect(reloadBody.submission.answers['BBA-D45'].value).toBe(descriptiveResponses['BBA-D45']);
    expect(reloadBody.submission.marksObtained).toBeUndefined();
    expect(reloadBody.submission.passed).toBeUndefined();

    // 7. Submit idempotently
    const submitRes = await finalizeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'POST',
        { tabId },
        studentCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(submitRes.status).toBe(200);
    const submitBody = await submitRes.json();
    expect(submitBody.alreadySubmitted).toBe(false);
    expect(submitBody.submission.evaluationStatus).toBe('needs_manual_review');

    const dupSubmitRes = await finalizeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'POST',
        { tabId },
        studentCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(dupSubmitRes.status).toBe(200);
    expect((await dupSubmitRes.json()).alreadySubmitted).toBe(true);

    // 8. Pre-publish security: student cannot call /grade, /verify returns pending, /reports blocked
    const unauthorizedGrade = await gradeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/grade`,
        'POST',
        {
          questionId: 'BBA-D41',
          criteriaMarks: { 'BBA-D41-R1': 5 },
        },
        studentCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(unauthorizedGrade.status).toBe(401);

    const prePublishVerify = await verifyResult(
      makeJsonReq('http://localhost/api/results/verify', 'POST', {
        studentReference,
        accessCode,
      })
    );
    expect(prePublishVerify.status).toBe(200);
    const prePublishBody = await prePublishVerify.json();
    expect(prePublishBody.status).toBe('under_evaluation');
    expect(prePublishBody.result).toBeUndefined();

    const prePublishPdf = await downloadReport(
      makeJsonReq(
        `http://localhost/api/reports/${submissionId}?type=student`,
        'GET'
      ),
      { params: Promise.resolve({ submissionId }) }
    );
    expect(prePublishPdf.status).toBe(401);

    // 9. Instructor view: ?objectiveOnly=1 returns 40 MCQs only, and detail helper exposes BBA-041 response
    const instructorToken = await createInstructorSessionToken();
    const instructorCookies = { [INSTRUCTOR_AUTH_COOKIE_NAME]: instructorToken };

    const objectiveOnlyRes = await getSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}?objectiveOnly=1`,
        'GET',
        undefined,
        instructorCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(objectiveOnlyRes.status).toBe(200);
    const objectiveOnlyBody = await objectiveOnlyRes.json();
    expect(objectiveOnlyBody.objectiveQuestions).toHaveLength(40);
    expect(
      objectiveOnlyBody.objectiveQuestions.some(
        (r: { questionId: string }) => r.questionId === 'BBA-D41'
      )
    ).toBe(false);

    const detailData = await ExamRepository.getInstructorSubmissionDetailData(
      submissionId
    );
    expect(detailData).not.toBeNull();
    expect(detailData!.auditSummary).not.toBeNull();
    expect(detailData!.auditSummary!.descriptiveQuestions).toHaveLength(5);
    const descAudit = detailData!.auditSummary!.descriptiveQuestions![0];
    expect(descAudit.questionId).toBe('BBA-D41');
    expect(descAudit.isPendingReview).toBe(true);
    expect(descAudit.studentAnswer).toBe(descriptiveResponses['BBA-D41']);

    // Cannot finalize or publish before grading all 5 descriptive questions
    const prematureFinalize = await gradeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/grade`,
        'POST',
        { action: 'finalize' },
        instructorCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(prematureFinalize.status).toBe(400);

    const prematurePublish = await gradeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/grade`,
        'POST',
        { action: 'publish' },
        instructorCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(prematurePublish.status).toBe(400);

    // 10. Rubric bounds enforcement
    const negativeMarkRes = await gradeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/grade`,
        'POST',
        {
          questionId: 'BBA-D41',
          criteriaMarks: { 'BBA-D41-R1': -1 },
        },
        instructorCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(negativeMarkRes.status).toBe(400);

    const exceedMaxRes = await gradeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/grade`,
        'POST',
        {
          questionId: 'BBA-D41',
          criteriaMarks: { 'BBA-D41-R1': 7 },
        },
        instructorCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(exceedMaxRes.status).toBe(400);

    const nonNumericCritRes = await gradeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/grade`,
        'POST',
        {
          questionId: 'BBA-D45',
          criteriaMarks: { 'BBA-D45-R1': 'five' },
        },
        instructorCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(nonNumericCritRes.status).toBe(400);

    // 11. Valid partial rubric marks across all 5 descriptive questions (4 + 3.5 + 4.5 + 3.5 + 5.5 = 21 / 30)
    const instructorFeedback =
      'Clear explanation of SCOPE prompting and realistic Sheets + Gemini examples; quantify KPI targets further.';
    const descriptiveGradesPlan = [
      { qId: 'BBA-D41', critId: 'BBA-D41-R1', marks: 4, feedback: instructorFeedback },
      { qId: 'BBA-D42', critId: 'BBA-D42-R1', marks: 3.5, feedback: 'Good SCOPE example.' },
      { qId: 'BBA-D43', critId: 'BBA-D43-R1', marks: 4.5, feedback: 'Practical department examples.' },
      { qId: 'BBA-D44', critId: 'BBA-D44-R1', marks: 3.5, feedback: 'Solid Sheets + Gemini workflow.' },
      { qId: 'BBA-D45', critId: 'BBA-D45-R1', marks: 5.5, feedback: 'Covered tools clearly.' },
    ];
    let gradeValidBody: {
      submission: { manualMarksObtained: number; autoMarksObtained: number; marksObtained: number };
    } | null = null;
    for (const plan of descriptiveGradesPlan) {
      const gradeRes = await gradeSubmission(
        makeJsonReq(
          `http://localhost/api/submissions/${submissionId}/grade`,
          'POST',
          {
            questionId: plan.qId,
            criteriaMarks: { [plan.critId]: plan.marks },
            feedback: plan.feedback,
          },
          instructorCookies
        ),
        { params: Promise.resolve({ id: submissionId }) }
      );
      expect(gradeRes.status).toBe(200);
      gradeValidBody = await gradeRes.json();
    }
    const expectedManualMarks = 21;
    const expectedTotalMarksObtained = expectedAutoMarks + expectedManualMarks;
    const expectedPercentage = Math.round((expectedTotalMarksObtained / 100) * 1000) / 10;
    expect(gradeValidBody!.submission.manualMarksObtained).toBe(expectedManualMarks);
    expect(gradeValidBody!.submission.autoMarksObtained).toBe(expectedAutoMarks);
    expect(gradeValidBody!.submission.marksObtained).toBe(expectedTotalMarksObtained);

    // Reload persistence check for graded descriptive submissions
    const reloadedDetail = await ExamRepository.getInstructorSubmissionDetailData(
      submissionId
    );
    expect(reloadedDetail!.submission.practicalGrades!['BBA-D41'].feedback).toBe(
      instructorFeedback
    );
    expect(reloadedDetail!.submission.practicalGrades!['BBA-D41'].marksAwarded).toBe(4);
    expect(reloadedDetail!.submission.practicalGrades!['BBA-D45'].marksAwarded).toBe(5.5);
    expect(reloadedDetail!.auditSummary!.descriptiveQuestions![0].isPendingReview).toBe(false);

    // Finalize -> Publish
    const finalizedGradeRes = await gradeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/grade`,
        'POST',
        { action: 'finalize' },
        instructorCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(finalizedGradeRes.status).toBe(200);
    expect((await finalizedGradeRes.json()).submission.evaluationStatus).toBe(
      'ready_to_publish'
    );

    const publishedRes = await gradeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/grade`,
        'POST',
        { action: 'publish' },
        instructorCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(publishedRes.status).toBe(200);
    const publishedBody = await publishedRes.json();
    expect(publishedBody.submission.evaluationStatus).toBe('published');
    expect(publishedBody.submission.totalMarks).toBe(100);
    expect(publishedBody.submission.marksObtained).toBe(expectedTotalMarksObtained);
    expect(publishedBody.submission.autoMarksObtained).toBe(expectedAutoMarks);
    expect(publishedBody.submission.manualMarksObtained).toBe(expectedManualMarks);
    expect(publishedBody.submission.percentage).toBe(expectedPercentage);
    expect(publishedBody.submission.passed).toBe(expectedPercentage >= 40);

    // 12. Published /api/results/verify exposes complete scorecard & descriptiveResults
    const verifiedRes = await verifyResult(
      makeJsonReq('http://localhost/api/results/verify', 'POST', {
        studentReference,
        accessCode,
      })
    );
    expect(verifiedRes.status).toBe(200);
    const verifiedBody = await verifiedRes.json();
    expect(verifiedBody.status).toBe('published');
    expect(verifiedBody.result.totalMarks).toBe(100);
    expect(verifiedBody.result.marksObtained).toBe(expectedTotalMarksObtained);
    expect(verifiedBody.result.autoMarksObtained).toBe(expectedAutoMarks);
    expect(verifiedBody.result.manualMarksObtained).toBe(expectedManualMarks);
    expect(verifiedBody.result.passed).toBe(expectedPercentage >= 40);
    expect(verifiedBody.result.sectionSummaries).toHaveLength(9);
    expect(verifiedBody.result.sectionSummaries[8].isDescriptive).toBe(true);
    expect(verifiedBody.result.descriptiveResults).toHaveLength(5);
    expect(verifiedBody.result.descriptiveResults[0].questionId).toBe('BBA-D41');
    expect(verifiedBody.result.descriptiveResults[0].marksAwarded).toBe(4);
    expect(verifiedBody.result.descriptiveResults[0].marksAvailable).toBe(6);
    expect(verifiedBody.result.descriptiveResults[0].feedback).toBe(
      instructorFeedback
    );
    expect(verifiedBody.result.descriptiveResults[4].questionId).toBe('BBA-D45');
    expect(verifiedBody.result.descriptiveResults[4].marksAwarded).toBe(5.5);
    expect(verifiedBody.result.descriptiveResults[4].marksAvailable).toBe(6);

    const resultCookie = extractSetCookieValue(verifiedRes, RESULT_AUTH_COOKIE_NAME);
    expect(resultCookie).toBeTruthy();

    // 13. Student & Instructor PDF downloads return valid PDFs with BBA Business diagnostics
    const studentPdfRes = await downloadReport(
      makeJsonReq(
        `http://localhost/api/reports/${submissionId}?type=student`,
        'GET',
        undefined,
        { [RESULT_AUTH_COOKIE_NAME]: resultCookie as string }
      ),
      { params: Promise.resolve({ submissionId }) }
    );
    expect(studentPdfRes.status).toBe(200);
    expect(studentPdfRes.headers.get('content-type')).toBe('application/pdf');
    const studentPdfBytes = new Uint8Array(await studentPdfRes.arrayBuffer());
    const studentPdfRaw = pdfRawUnescaped(studentPdfBytes);
    expect(studentPdfRaw.startsWith('%PDF-')).toBe(true);
    expect(studentPdfRaw).toContain('Meera Kulkarni');
    expect(studentPdfRaw).toContain(`${expectedTotalMarksObtained} / 100`);
    expect(studentPdfRaw).toContain(`${expectedAutoMarks} / 70`);
    expect(studentPdfRaw).toContain('21 / 30');
    expect(studentPdfRaw).toContain('DESCRIPTIVE');
    expect(studentPdfRaw).toContain('Understanding Artificial Intelligence');
    expect(studentPdfRaw).toContain('Communicating Effectively with AI');
    expect(studentPdfRaw).toContain('Your Digital Toolkit');
    expect(studentPdfRaw).toContain('AI FOUNDATIONS & PROMPTING');
    expect(studentPdfRaw).toContain('AI IN BUSINESS & DECISION-MAKING');
    expect(studentPdfRaw).toContain('OFFICE PRODUCTIVITY, PLANNING & REPORTING');
    expect(studentPdfRaw).not.toContain('CORE CSS & LAYOUT');
    expect(studentPdfRaw).not.toContain('Code Impact Academy');
    expect(studentPdfRaw).toContain('Code Impact');

    const instructorPdfRes = await downloadReport(
      makeJsonReq(
        `http://localhost/api/reports/${submissionId}?type=instructor`,
        'GET',
        undefined,
        instructorCookies
      ),
      { params: Promise.resolve({ submissionId }) }
    );
    expect(instructorPdfRes.status).toBe(200);
    expect(instructorPdfRes.headers.get('content-type')).toBe('application/pdf');
    const instructorPdfBytes = new Uint8Array(await instructorPdfRes.arrayBuffer());
    const instructorPdfRaw = pdfRawUnescaped(instructorPdfBytes);
    expect(instructorPdfRaw.startsWith('%PDF-')).toBe(true);
    expect(instructorPdfRaw).toContain('BBA-D41');
    expect(instructorPdfRaw).toContain('Understanding Artificial Intelligence');
    expect(instructorPdfRaw).not.toContain('Code Impact Academy');

    // Verify diagnostics helper routes business exam purely through BBA module groups
    const fullExam = (await ExamRepository.getExam(BBA_EXAM_ID))!;
    const fullReport = await ExamRepository.getEvaluationReport(submissionId);
    const fullSub = (await ExamRepository.getSubmission(submissionId))!;
    const diagnostics = buildStudentReportDiagnostics(fullReport, fullExam);
    expect(Array.from(new Set(diagnostics.groupedTopics.map((t) => t.group)))).toEqual([
      'AI Foundations & Prompting',
      'AI in Business & Decision-Making',
      'Office Productivity, Planning & Reporting',
    ]);
    expect(diagnostics.groupedTopics.every((t) => t.domain === 'business')).toBe(true);
    expect(
      generateStudentReportPDF(fullReport, fullExam, {
        examDate: fullSub.submittedAt,
        issuedDate: fullSub.publishedAt,
      }).byteLength
    ).toBeGreaterThan(2000);
    expect(
      generateInstructorReportPDF(fullReport, fullExam, fullSub).byteLength
    ).toBeGreaterThan(2000);
  }, 30000);

  it('enforces exact 40/100 (40%) pass boundary and treats whitespace-only descriptive responses as unattempted', () => {
    const exam = buildBbaExamDefinition(buildStaticQuestionMap());
    const easyQs = BBA_QUESTIONS.filter(
      (q) => q.type === 'single-choice' && q.difficulty === 'easy'
    );
    const mediumQs = BBA_QUESTIONS.filter(
      (q) => q.type === 'single-choice' && q.difficulty === 'medium'
    );

    // 10 easy = 20 marks; 20 + 19 = 39 (FAIL) vs 20 + 20 = 40 (PASS)
    const buildAnswers = (easyCorrectCount: number, descText: string) => {
      const answers: Record<
        string,
        { questionId: string; value: string; timeSpentSeconds: number; markedForReview: boolean; updatedAt: string }
      > = {};
      for (let i = 0; i < easyQs.length; i++) {
        const q = easyQs[i];
        answers[q.id] = {
          questionId: q.id,
          value:
            i < easyCorrectCount
              ? (q.correctAnswer as string)
              : q.options!.find((o) => o.id !== q.correctAnswer)!.id,
          timeSpentSeconds: 10,
          markedForReview: false,
          updatedAt: '2026-12-08T00:00:00.000Z',
        };
      }
      for (const q of mediumQs) {
        answers[q.id] = {
          questionId: q.id,
          value: q.options!.find((o) => o.id !== q.correctAnswer)!.id,
          timeSpentSeconds: 10,
          markedForReview: false,
          updatedAt: '2026-12-08T00:00:00.000Z',
        };
      }
      for (const qId of ['BBA-D41', 'BBA-D42', 'BBA-D43', 'BBA-D44', 'BBA-D45']) {
        answers[qId] = {
          questionId: qId,
          value: descText,
          timeSpentSeconds: 60,
          markedForReview: false,
          updatedAt: '2026-12-08T00:00:00.000Z',
        };
      }
      return answers;
    };

    const buildGrades = (d45Marks: number) => ({
      'BBA-D41': {
        questionId: 'BBA-D41',
        marksAwarded: 4,
        maxMarks: 6,
        criteriaMarks: { 'BBA-D41-R1': 4 },
        gradedAt: '2026-12-08T00:05:00.000Z',
      },
      'BBA-D42': {
        questionId: 'BBA-D42',
        marksAwarded: 4,
        maxMarks: 6,
        criteriaMarks: { 'BBA-D42-R1': 4 },
        gradedAt: '2026-12-08T00:05:00.000Z',
      },
      'BBA-D43': {
        questionId: 'BBA-D43',
        marksAwarded: 4,
        maxMarks: 6,
        criteriaMarks: { 'BBA-D43-R1': 4 },
        gradedAt: '2026-12-08T00:05:00.000Z',
      },
      'BBA-D44': {
        questionId: 'BBA-D44',
        marksAwarded: 4,
        maxMarks: 6,
        criteriaMarks: { 'BBA-D44-R1': 4 },
        gradedAt: '2026-12-08T00:05:00.000Z',
      },
      'BBA-D45': {
        questionId: 'BBA-D45',
        marksAwarded: d45Marks,
        maxMarks: 6,
        criteriaMarks: { 'BBA-D45-R1': d45Marks },
        gradedAt: '2026-12-08T00:05:00.000Z',
      },
    });

    // Fail boundary: 10 easy = 20 auto + 19 manual = 39 / 100 (39% < 40%)
    const failReport = evaluateSubmission(
      BBA_QUESTIONS,
      Object.values(buildAnswers(10, 'Substantive response')),
      {
        submissionId: 'sub-fail',
        examId: exam.id,
        studentName: 'Boundary Fail',
        studentReference: 'CI-2026-FAIL1',
        passingPercentage: exam.passingPercentage,
        sections: exam.sections,
        practicalGrades: buildGrades(3),
      }
    );
    expect(failReport.totalMarks).toBe(100);
    expect(failReport.marksObtained).toBe(39);
    expect(failReport.percentage).toBe(39);
    expect(failReport.passed).toBe(false);

    // Pass boundary: 10 easy = 20 auto + 20 manual = 40 / 100 (40% >= 40%)
    const passReport = evaluateSubmission(
      BBA_QUESTIONS,
      Object.values(buildAnswers(10, 'Substantive response')),
      {
        submissionId: 'sub-pass',
        examId: exam.id,
        studentName: 'Boundary Pass',
        studentReference: 'CI-2026-PASS1',
        passingPercentage: exam.passingPercentage,
        sections: exam.sections,
        practicalGrades: buildGrades(4),
      }
    );
    expect(passReport.totalMarks).toBe(100);
    expect(passReport.marksObtained).toBe(40);
    expect(passReport.percentage).toBe(40);
    expect(passReport.passed).toBe(true);

    // Whitespace-only descriptive responses without manual grades remain unattempted & pending
    const whitespacePendingReport = evaluateSubmission(
      BBA_QUESTIONS,
      Object.values(buildAnswers(10, '   \n\t  ')),
      {
        submissionId: 'sub-ws',
        examId: exam.id,
        studentName: 'Blank Essay',
        studentReference: 'CI-2026-BLANK',
        passingPercentage: exam.passingPercentage,
        sections: exam.sections,
      }
    );
    const descRes = whitespacePendingReport.questionResults.find(
      (q) => q.questionId === 'BBA-D41'
    )!;
    expect(descRes.studentAnswer).toBeNull();
    expect(descRes.evaluationNotes).toContain('unattempted');
    expect(descRes.isPendingReview).toBe(true);
    expect(whitespacePendingReport.isPendingReview).toBe(true);
    expect(whitespacePendingReport.summary.descriptive).toEqual({
      totalQuestions: 5,
      submittedCount: 0,
      unattemptedCount: 5,
      gradedCount: 0,
      pendingCount: 5,
      fullMarksCount: 0,
      partialMarksCount: 0,
      zeroMarksCount: 0,
      marksAvailable: 30,
      marksObtained: 0,
    });
  });
});

describe('Supabase Adapter & SQL Migration Descriptive Contract', () => {
  it('enforces descriptive validation, serialization, and publish gates on SupabasePostgresAdapter and defines additive SQL migration objects', async () => {
    const questionMap = buildStaticQuestionMap();
    const defaultExam = buildDefaultExamDefinition(questionMap);
    const bbaExam = buildBbaExamDefinition(questionMap);
    const seenRpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];

    const fakeSubmissionRow: Record<string, unknown> = {
      id: 'sub-bba-sb-1',
      exam_id: BBA_EXAM_ID,
      student_name: 'Supabase BBA Candidate',
      student_email: 'bba-sb@example.com',
      student_id: 'CI-2026-BBA01',
      student_reference: 'CI-2026-BBA01',
      client_attempt_key: 'bba-sb-attempt-1',
      attempt_secret_hash: 'hash-1',
      status: 'submitted',
      evaluation_status: 'needs_manual_review',
      is_pending_review: true,
      started_at: '2026-12-08T00:00:00.000Z',
      deadline_at: '2026-12-08T01:15:00.000Z',
      original_deadline_at: '2026-12-08T01:15:00.000Z',
      effective_deadline_at: '2026-12-08T01:15:00.000Z',
      session_id: 'sess-bba-1',
      session_status: 'submitted',
      paused_accumulated_ms: 0,
      violation_count: 0,
      flagged_for_review: false,
      fullscreen_active: true,
      connection_status: 'connected',
      total_marks: 100,
      result_version: 1,
      practical_grades: {},
    };

    const upsertedQuestions: Array<Record<string, unknown>> = [];

    const buildQueryChain = (table: string) => {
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
          if (state.eqs.id === defaultExam.id) {
            return { data: toRow(defaultExam), error: null };
          }
          if (state.eqs.id === bbaExam.id) {
            return { data: toRow(bbaExam), error: null };
          }
          return { data: [toRow(defaultExam), toRow(bbaExam)], error: null };
        }
        if (table === 'exam_sections') {
          const targetExam = state.eqs.exam_id === defaultExam.id ? defaultExam : bbaExam;
          return {
            data: targetExam.sections.map((s) => ({
              id: toDbSectionId(targetExam.id, s.id),
              exam_id: targetExam.id,
              section_key: s.id,
              title: s.title,
              description: s.description ?? null,
              instructions: s.instructions ?? null,
              order_num: s.order,
              questions_count: s.questionIds.length,
              marks_available: s.marks ?? 0,
            })),
            error: null,
          };
        }
        if (table === 'exam_section_questions') {
          const targetExam = state.eqs.exam_id === defaultExam.id ? defaultExam : bbaExam;
          return {
            data: targetExam.sections.flatMap((s) =>
              s.questionIds.map((qId, idx) => ({
                exam_id: targetExam.id,
                db_section_id: toDbSectionId(targetExam.id, s.id),
                question_id: qId,
                order_num: idx,
              }))
            ),
            error: null,
          };
        }
        if (table === 'examination_submissions') {
          return { data: fakeSubmissionRow, error: null };
        }
        if (table === 'result_access_credentials') {
          return {
            data: {
              submission_id: 'sub-bba-sb-1',
              student_reference: 'CI-2026-BBA01',
              access_code_hash: 'scrypt-hash',
              access_code_salt: 'scrypt-salt',
            },
            error: null,
          };
        }
        if (table === 'student_answers') {
          return { data: [], error: null };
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
        upsert: async (rows: Array<Record<string, unknown>>) => {
          if (table === 'questions') {
            upsertedQuestions.push(...rows);
          }
          return { data: null, error: null };
        },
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
        return { data: { ok: true }, error: null };
      },
    } as unknown as SupabaseClient;

    const adapter = new SupabasePostgresAdapter(() => mockClient);

    // Explicitly trigger catalog sync and inspect serialized BBA-D41 + legacy BBA-041 DB rows
    await syncQuestionsAndDefaultExamToSupabase(mockClient);
    const dbDescRow = upsertedQuestions.find((r) => r.id === 'BBA-D41');
    expect(dbDescRow).toBeDefined();
    expect(dbDescRow!.type).toBe('descriptive');
    expect(dbDescRow!.domain).toBe('business');
    expect(dbDescRow!.grading_type).toBe('manual');
    expect(dbDescRow!.marks).toBe(6);
    expect(
      (dbDescRow!.content as { shortTitle?: string }).shortTitle
    ).toBe('Understanding AI');
    expect(upsertedQuestions.find((r) => r.id === 'BBA-041')).toBeDefined();

    // Forged non-string descriptive answer rejected before calling fn_save_student_answer
    const rpcCountBeforeInvalid = seenRpcCalls.length;
    await expect(
      adapter.saveAnswer('sub-bba-sb-1', {
        questionId: 'BBA-D41',
        value: { forged: true } as unknown as string,
      })
    ).rejects.toThrow(/descriptive/i);
    expect(seenRpcCalls.length).toBe(rpcCountBeforeInvalid);

    // Valid descriptive save invokes fn_save_student_answer
    fakeSubmissionRow.status = 'in_progress';
    fakeSubmissionRow.session_status = 'active';
    await adapter.saveAnswer('sub-bba-sb-1', {
      questionId: 'BBA-D41',
      value: 'My structured BBA response explaining AI.',
    });
    expect(
      seenRpcCalls.some(
        (c) =>
          c.fn === 'fn_save_student_answer' &&
          c.params.p_question_id === 'BBA-D41' &&
          c.params.p_value === 'My structured BBA response explaining AI.'
      )
    ).toBe(true);

    // Unreviewed descriptive submission blocks finalizeGrading and publishResult before RPC
    fakeSubmissionRow.status = 'submitted';
    fakeSubmissionRow.session_status = 'submitted';
    fakeSubmissionRow.evaluation_status = 'needs_manual_review';
    const rpcCountBeforeGate = seenRpcCalls.length;
    await expect(adapter.finalizeGrading('sub-bba-sb-1')).rejects.toThrow(
      /must be graded|remain unreviewed/i
    );
    await expect(adapter.publishResult('sub-bba-sb-1')).rejects.toThrow(
      /pending review|pending instructor evaluation|lack instructor grading/i
    );
    expect(seenRpcCalls.length).toBe(rpcCountBeforeGate);

    // Verify SQL migration file contents for descriptive + business contract
    const migrationSql = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'supabase/migrations/20261208000001_descriptive_and_bba_support.sql'
      ),
      'utf-8'
    );
    expect(migrationSql).toContain("'descriptive'");
    expect(migrationSql).toContain("'business'");
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.fn_save_student_answer');
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.fn_finalize_grading');
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.fn_publish_result');
    expect(migrationSql).toContain('TO service_role');
  });
});
