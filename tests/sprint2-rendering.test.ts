import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ExamRepository } from '../src/lib/data/exam-repository';
import {
  createInstructorSessionToken,
  INSTRUCTOR_AUTH_COOKIE_NAME,
  resetAllInstructorAuthRateLimits,
} from '../src/lib/security/instructor-auth';
import { GET as getSubmissionApi } from '../src/app/api/submissions/[id]/route';

const ORIGINAL_ENV = { ...process.env };
const SEEDED_EXAM_ID = 'exam-html-css-foundations';

async function createInstructorHeaders(): Promise<Record<string, string>> {
  const token = await createInstructorSessionToken();
  return {
    'Content-Type': 'application/json',
    Cookie: `${INSTRUCTOR_AUTH_COOKIE_NAME}=${token}`,
  };
}

describe('Sprint 2 Frontend Rendering, Bundle Exposure & Submission Detail Optimization', () => {
  beforeEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    process.env.INSTRUCTOR_ACCESS_KEY = 'Test-Sprint2-Render-Key-2026';
    process.env.AUTH_SECRET = 'test-sprint2-auth-secret-hmac-0123456789';
    await resetAllInstructorAuthRateLimits();
  });

  afterEach(async () => {
    process.env = { ...ORIGINAL_ENV };
    await resetAllInstructorAuthRateLimits();
  });

  it('Task 3: keeps full SAMPLE_QUESTIONS bank off /instructor/exams/new client code and strips answers/explanations from builder projection', async () => {
    const pageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/instructor/(portal)/exams/new/page.tsx'),
      'utf-8'
    );
    const clientSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/instructor/new-exam-client.tsx'),
      'utf-8'
    );

    expect(pageSrc).not.toContain("'use client'");
    expect(clientSrc).not.toContain('sample-questions');
    expect(clientSrc).not.toContain('SAMPLE_QUESTIONS');

    const summaries = await ExamRepository.listApprovedQuestionBankSummaries();
    expect(summaries.length).toBeGreaterThanOrEqual(50);

    const serialized = JSON.stringify(summaries);
    expect(serialized).not.toContain('"correctAnswer":');
    expect(serialized).not.toContain('"explanation":');
    expect(serialized).not.toContain('"isCorrect":');
    expect(serialized).not.toContain('"practicalCriteria":');
    expect(serialized).not.toContain('"starterHtml":');

    for (const q of summaries) {
      expect(Object.keys(q).sort()).toEqual([
        'domain',
        'id',
        'marks',
        'sourceFile',
        'statementPreview',
        'topic',
        'type',
      ]);
    }
  });

  it('Task 2: consolidates /instructor/submissions/[id] SSR data in one pass without leaking credentials or serialized collapsed objective items', async () => {
    const start = await ExamRepository.startSubmission(SEEDED_EXAM_ID, {
      studentName: 'Sprint 2 Detail Candidate',
      studentEmail: 'detail@codeimpact.test',
    });
    await ExamRepository.saveAnswer(start.id, { questionId: 'HTML-D01-S02-001', value: 'B' });
    await ExamRepository.saveAnswer(start.id, {
      questionId: 'HTML-D02-S04-001',
      value: { html: '<ul><li>HTML</li></ul>', css: 'ul { list-style: square; }' },
    });
    await ExamRepository.finalizeSubmission(start.id);
    await ExamRepository.addSessionNote(start.id, 'Instructor note preserved in control payload');

    const detail = await ExamRepository.getInstructorSubmissionDetailData(start.id);
    expect(detail).not.toBeNull();
    expect(detail!.submission.id).toBe(start.id);
    expect((detail!.submission as unknown as Record<string, unknown>).accessCodeHash).toBeUndefined();
    expect((detail!.submission as unknown as Record<string, unknown>).accessCodeSalt).toBeUndefined();
    // Redundant raw answers map stripped on detail SSR payload since practical code is in practicalQuestions
    expect(Object.keys(detail!.submission.answers)).toHaveLength(0);

    expect(detail!.auditSummary).not.toBeNull();
    expect(detail!.auditSummary!.sectionSummaries).toHaveLength(7);
    expect(detail!.auditSummary!.practicalQuestions).toHaveLength(5);
    expect(detail!.auditSummary!.objectiveQuestionCount).toBe(30);
    expect(detail!.control.snapshot.submissionId).toBe(start.id);
    expect(detail!.control.instructorNotes).toHaveLength(1);

    // Objective audit lazy endpoint requires instructor auth and serves 30 objective items on demand
    const unauthObjRes = await getSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${start.id}?objectiveOnly=1`),
      { params: Promise.resolve({ id: start.id }) }
    );
    expect(unauthObjRes.status).toBe(401);

    const headers = await createInstructorHeaders();
    const authObjRes = await getSubmissionApi(
      new Request(`http://localhost:3000/api/submissions/${start.id}?objectiveOnly=1`, { headers }),
      { params: Promise.resolve({ id: start.id }) }
    );
    expect(authObjRes.status).toBe(200);
    const authObjData = await authObjRes.json();
    expect(authObjData.objectiveQuestions).toHaveLength(30);
  });

  it('Task 1 & Task 4: trims heavy nested fields from monitor sessions and preserves authentic logo.png & untouched signature.png', async () => {
    const mon = await ExamRepository.getExamMonitorData(SEEDED_EXAM_ID);
    for (const s of mon.sessions) {
      const rec = s as unknown as Record<string, unknown>;
      expect(rec.answers).toBeUndefined();
      expect(rec.practicalGrades).toBeUndefined();
      expect(rec.interventions).toBeUndefined();
      expect(rec.instructorNotes).toBeUndefined();
    }

    const logoSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/brand/logo.tsx'),
      'utf-8'
    );
    expect(logoSrc).toContain('/brand/logo.png');
    expect(logoSrc).not.toContain('/brand/logo.svg');

    // Confirm official organized signatures and logo remain untouched and non-empty
    const daniyalSig = fs.statSync(
      path.resolve(process.cwd(), 'public/images/signatures/sign-daniyal.png')
    );
    const sachinSig = fs.statSync(
      path.resolve(process.cwd(), 'public/images/signatures/sign-sachin.png')
    );
    const brandLogo = fs.statSync(path.resolve(process.cwd(), 'public/brand/logo.png'));
    expect(daniyalSig.size).toBe(1066759);
    expect(sachinSig.size).toBe(384973);
    expect(brandLogo.size).toBe(39072);

    // Ensure converted pages are Server Components without top-level 'use client'
    for (const serverPage of [
      'src/app/exam/[id]/page.tsx',
      'src/app/instructor/(portal)/exams/page.tsx',
      'src/app/instructor/(portal)/submissions/page.tsx',
      'src/app/instructor/(portal)/submissions/[id]/page.tsx',
      'src/app/instructor/(portal)/exams/[id]/settings/page.tsx',
      'src/app/instructor/(portal)/exams/[id]/monitor/page.tsx',
      'src/app/instructor/(portal)/exams/new/page.tsx',
    ]) {
      const content = fs.readFileSync(path.resolve(process.cwd(), serverPage), 'utf-8');
      expect(content).not.toMatch(/^['"]use client['"]/m);
    }
  });
});
