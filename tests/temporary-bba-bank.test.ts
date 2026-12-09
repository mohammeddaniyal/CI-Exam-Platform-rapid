import fs from 'fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as getExam } from '../src/app/api/exams/[id]/route';
import { POST as startSubmission } from '../src/app/api/submissions/route';
import { GET as getSubmission, PATCH as saveAnswer, POST as finalizeSubmission } from '../src/app/api/submissions/[id]/route';
import { POST as sessionAction } from '../src/app/api/submissions/[id]/session/route';
import { POST as gradeSubmission } from '../src/app/api/submissions/[id]/grade/route';
import { ExamRepository } from '../src/lib/data/exam-repository';
import {
  INSTRUCTOR_AUTH_COOKIE_NAME,
  createInstructorSessionToken,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import {
  TemporaryBankImportError,
  importTemporarySingleChoiceBank,
  loadBundledTemporaryBbaCatalog,
  parseTemporarySingleChoiceBank,
  TEMPORARY_BBA_BANK_PATH,
  TEMPORARY_BBA_EXAM_ID,
} from '../src/lib/questions/temporary-bank';

const INLINE_TEMPORARY_BANK_JSON = JSON.stringify({
  bankId: 'bba-ai-in-business-sample',
  questions: [
    {
      id: 'BBA-001',
      version: 1,
      domain: 'business',
      topic: 'AI in Business',
      concept: 'Sample prompt check',
      learningObjective: 'Select the sample answer used to prove the temporary MCQ path.',
      source: { file: 'temporary-bba-sample', section: 'Sample 1' },
      type: 'single-choice',
      difficulty: 'easy',
      marks: 1,
      statement: 'A sample shop wants a short definition. Which phrase best describes a customer prompt to an AI assistant?',
      options: [
        { id: 'A', text: 'A printed invoice stored in a filing cabinet.', isCorrect: false },
        { id: 'B', text: 'The instruction a person gives the assistant.', isCorrect: true },
        { id: 'C', text: "The shop's annual profit figure.", isCorrect: false },
        { id: 'D', text: 'A locked storeroom key.', isCorrect: false },
      ],
      correctAnswer: 'B',
      explanation: 'A prompt is the instruction given to the AI assistant.',
      status: 'approved',
      createdBy: 'manual',
      createdAt: '2026-12-06T00:00:00.000Z',
      updatedAt: '2026-12-06T00:00:00.000Z',
    },
    {
      id: 'BBA-002',
      version: 1,
      domain: 'business',
      topic: 'AI in Business',
      concept: 'Sample human verification check',
      learningObjective: 'Identify safe review practices for AI output.',
      source: { file: 'temporary-bba-sample', section: 'Sample 2' },
      type: 'single-choice',
      difficulty: 'easy',
      marks: 1,
      statement: 'A team receives an AI-drafted customer reply. What should the staff member do before sending it?',
      options: [
        { id: 'A', text: 'Review accuracy and tone before sending.', isCorrect: true },
        { id: 'B', text: 'Send automatically without reading.', isCorrect: false },
        { id: 'C', text: 'Delete all customer details permanently.', isCorrect: false },
        { id: 'D', text: 'Turn off internet access.', isCorrect: false },
      ],
      correctAnswer: 'A',
      explanation: 'Human review verifies accuracy and business appropriateness.',
      status: 'approved',
      createdBy: 'manual',
      createdAt: '2026-12-06T00:00:00.000Z',
      updatedAt: '2026-12-06T00:00:00.000Z',
    },
    {
      id: 'BBA-003',
      version: 1,
      domain: 'business',
      topic: 'AI in Business',
      concept: 'Sample business workflow check',
      learningObjective: 'Recognize structured AI summarization benefits.',
      source: { file: 'temporary-bba-sample', section: 'Sample 3' },
      type: 'single-choice',
      difficulty: 'easy',
      marks: 1,
      statement: 'Which task is well suited to an AI assistant during daily operations?',
      options: [
        { id: 'A', text: 'Signing bank cheques physically.', isCorrect: false },
        { id: 'B', text: 'Delivering parcels across town.', isCorrect: false },
        { id: 'C', text: 'Summarizing meeting notes into action points.', isCorrect: true },
        { id: 'D', text: 'Replacing physical inventory shelves.', isCorrect: false },
      ],
      correctAnswer: 'C',
      explanation: 'Summarizing structured notes into clear action items is an ideal AI assistant use case.',
      status: 'approved',
      createdBy: 'manual',
      createdAt: '2026-12-06T00:00:00.000Z',
      updatedAt: '2026-12-06T00:00:00.000Z',
    },
  ],
});

const realReadFileSync = fs.readFileSync.bind(fs);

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

function sampleQuestion(overrides: Record<string, unknown> = {}) {
  return {
    id: 'BBA-010',
    version: 1,
    domain: 'business',
    topic: 'AI in Business',
    concept: 'Sample',
    learningObjective: 'Choose the sample answer.',
    source: { file: 'temporary-bba-sample', section: 'Sample' },
    type: 'single-choice',
    difficulty: 'easy',
    marks: 1,
    statement: 'Which sample option is correct for this check?',
    options: [
      { id: 'A', text: 'First sample option.', isCorrect: false },
      { id: 'B', text: 'Second sample option.', isCorrect: true },
    ],
    correctAnswer: 'B',
    explanation: 'The sample key is B.',
    status: 'approved',
    createdBy: 'manual',
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
    ...overrides,
  };
}

describe('Temporary BBA single-choice bank', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('imports the bundled sample bank into the existing question model', () => {
    if (!fs.existsSync(TEMPORARY_BBA_BANK_PATH)) {
      vi.spyOn(fs, 'readFileSync').mockImplementation(((filePath: Parameters<typeof fs.readFileSync>[0], ...rest: unknown[]) => {
        if (String(filePath) === TEMPORARY_BBA_BANK_PATH) {
          return INLINE_TEMPORARY_BANK_JSON;
        }
        return (realReadFileSync as (...args: unknown[]) => ReturnType<typeof fs.readFileSync>)(filePath, ...rest);
      }) as typeof fs.readFileSync);
    }
    const { questions, exam } = loadBundledTemporaryBbaCatalog();
    expect(questions.map((question) => question.id)).toEqual(['BBA-001', 'BBA-002', 'BBA-003']);
    expect(questions.every((question) => question.type === 'single-choice')).toBe(true);
    expect(exam.id).toBe(TEMPORARY_BBA_EXAM_ID);
    expect(exam.totalMarks).toBe(3);
    expect(exam.status).toBe('published');
  });

  it('rejects invalid JSON, duplicates, missing keys, bad option references, bad marks, and other types', () => {
    expect(() => parseTemporarySingleChoiceBank('{')).toThrow(TemporaryBankImportError);

    const valid = importTemporarySingleChoiceBank({
      bankId: 'sample',
      questions: [sampleQuestion()],
    });
    expect(valid).toHaveLength(1);
    expect(valid[0].correctAnswer).toBe('B');

    expect(() =>
      importTemporarySingleChoiceBank({
        bankId: 'sample',
        questions: [sampleQuestion({ id: 'BBA-010' }), sampleQuestion({ id: 'BBA-010' })],
      })
    ).toThrow(/Duplicate question id BBA-010/);

    const missingKey = sampleQuestion();
    delete (missingKey as { correctAnswer?: string }).correctAnswer;
    expect(() =>
      importTemporarySingleChoiceBank({ bankId: 'sample', questions: [missingKey] })
    ).toThrow(/correctAnswer is required/);

    expect(() =>
      importTemporarySingleChoiceBank({
        bankId: 'sample',
        questions: [sampleQuestion({ correctAnswer: 'Z' })],
      })
    ).toThrow(/correctAnswer must be the id of the option marked isCorrect/);

    expect(() =>
      importTemporarySingleChoiceBank({
        bankId: 'sample',
        questions: [sampleQuestion({ marks: 0 })],
      })
    ).toThrow(/marks must be a positive integer/);

    expect(() =>
      importTemporarySingleChoiceBank({
        bankId: 'sample',
        questions: [sampleQuestion({ marks: 1.5 })],
      })
    ).toThrow(/marks must be a positive integer/);

    expect(() =>
      importTemporarySingleChoiceBank({
        bankId: 'sample',
        questions: [sampleQuestion({ type: 'multi-select' })],
      })
    ).toThrow(/Unsupported question type/);
  });
});

describe('Temporary BBA exam lifecycle', () => {
  beforeEach(async () => {
    vi.spyOn(fs, 'readFileSync').mockImplementation(((filePath: Parameters<typeof fs.readFileSync>[0], ...rest: unknown[]) => {
      if (String(filePath) === TEMPORARY_BBA_BANK_PATH && !fs.existsSync(TEMPORARY_BBA_BANK_PATH)) {
        return INLINE_TEMPORARY_BANK_JSON;
      }
      return (realReadFileSync as (...args: unknown[]) => ReturnType<typeof fs.readFileSync>)(filePath, ...rest);
    }) as typeof fs.readFileSync);
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Test-Key-Rotation-Alpha-991';
    process.env.AUTH_SECRET = 'test-auth-secret-hmac-key-0123456789';
    await resetAllInstructorAuthRateLimits();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    process.env = { ...ORIGINAL_ENV };
    await resetAllInstructorAuthRateLimits();
  });

  it('serves a student payload without answer keys and scores the attempt through the existing routes', async () => {
    const examRes = await getExam(new Request(`http://localhost/api/exams/${TEMPORARY_BBA_EXAM_ID}`), {
      params: Promise.resolve({ id: TEMPORARY_BBA_EXAM_ID }),
    });
    expect(examRes.status).toBe(200);
    const examBody = await examRes.json();
    const serialized = JSON.stringify(examBody);
    expect(serialized).not.toContain('"correctAnswer"');
    expect(serialized).not.toContain('"explanation"');
    expect(serialized).not.toContain('"isCorrect"');
    expect(examBody.session.questions).toHaveLength(3);
    expect(examBody.session.questions[0].options.map((option: { id: string }) => option.id)).toEqual([
      'A',
      'B',
      'C',
      'D',
    ]);

    const startRes = await startSubmission(
      makeJsonReq('http://localhost/api/submissions', 'POST', {
        examId: TEMPORARY_BBA_EXAM_ID,
        studentName: 'Sample Student',
        studentEmail: 'sample.student@example.com',
        clientAttemptKey: 'temporary-bba-lifecycle-1',
      })
    );
    expect(startRes.status).toBe(201);
    const started = await startRes.json();
    expect(started.studentReference).toMatch(/^CI-\d{4}-[A-Z0-9]{5}$/);
    expect(started.accessCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    const attemptCookie = extractSetCookieValue(startRes, 'ci_attempt_auth');
    expect(attemptCookie).toBeTruthy();
    const submissionId = started.submission.id as string;
    const cookies = { ci_attempt_auth: attemptCookie as string };
    const tabId = 'tab-temporary-bba-1';

    const enterRes = await sessionAction(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/session`,
        'POST',
        { action: 'enter', tabId, rulesAcknowledged: true, fullscreenActive: true },
        cookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(enterRes.status).toBe(200);

    const forged = await saveAnswer(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'PATCH',
        { questionId: 'BBA-001', value: { marksAwarded: 1, isCorrect: true }, tabId },
        cookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(forged.status).toBe(400);

    const saved = await saveAnswer(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'PATCH',
        { questionId: 'BBA-001', value: 'B', tabId },
        cookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(saved.status).toBe(200);

    await saveAnswer(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'PATCH',
        { questionId: 'BBA-002', value: 'A', tabId },
        cookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    await saveAnswer(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'PATCH',
        { questionId: 'BBA-003', value: 'C', tabId },
        cookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );

    const recovered = await getSubmission(
      makeJsonReq(`http://localhost/api/submissions/${submissionId}`, 'GET', undefined, cookies),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(recovered.status).toBe(200);
    const recoveredBody = await recovered.json();
    expect(recoveredBody.submission.answers['BBA-001'].value).toBe('B');
    expect(recoveredBody.submission.marksObtained).toBeUndefined();

    const submitted = await finalizeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'POST',
        { tabId },
        cookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(submitted.status).toBe(200);
    const submittedBody = await submitted.json();
    expect(submittedBody.alreadySubmitted).toBe(false);

    const duplicate = await finalizeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'POST',
        { tabId },
        cookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(duplicate.status).toBe(200);
    expect((await duplicate.json()).alreadySubmitted).toBe(true);

    const instructorToken = await createInstructorSessionToken();
    const instructorCookies = { [INSTRUCTOR_AUTH_COOKIE_NAME]: instructorToken };
    const instructorView = await getSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}`,
        'GET',
        undefined,
        instructorCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(instructorView.status).toBe(200);
    const instructorBody = await instructorView.json();
    expect(instructorBody.report.marksObtained).toBe(3);
    expect(instructorBody.report.percentage).toBe(100);
    expect(instructorBody.report.passed).toBe(true);
    expect(instructorBody.report.questionResults.find((row: { questionId: string }) => row.questionId === 'BBA-001').correctAnswer).toBe('B');

    const published = await gradeSubmission(
      makeJsonReq(
        `http://localhost/api/submissions/${submissionId}/grade`,
        'POST',
        { action: 'publish' },
        instructorCookies
      ),
      { params: Promise.resolve({ id: submissionId }) }
    );
    expect(published.status).toBe(200);
    const publishedBody = await published.json();
    expect(publishedBody.submission.evaluationStatus).toBe('published');
    expect(publishedBody.submission.marksObtained).toBe(3);

    const stored = await ExamRepository.getSubmission(submissionId);
    expect(stored?.status).toBe('evaluated');
    expect(stored?.evaluationStatus).toBe('published');
  });
});
