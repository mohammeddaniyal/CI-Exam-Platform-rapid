import { describe, it, expect, afterEach } from 'vitest';
import { seedThreeDevelopmentScenarios } from '../src/lib/testing/dev-scenarios';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { verifyAccessCode } from '../src/lib/security/credentials';

const ORIGINAL_NODE_ENV = process.env.NODE_ENV;

describe('Three Intentional Development Scenarios Seeding', () => {
  afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = ORIGINAL_NODE_ENV;
  });

  it('creates exactly 3 distinct scenarios matching the 100-mark exam blueprint', async () => {
    const seeded = await seedThreeDevelopmentScenarios();
    expect(seeded).toHaveLength(3);

    const allExams = await ExamRepository.listExams();
    const foundations = allExams.find((exam) => exam.id === 'exam-html-css-foundations');
    expect(foundations).toBeDefined();
    expect(foundations?.totalMarks).toBe(100);
    expect(foundations?.durationMinutes).toBe(60);
    expect(allExams.some((exam) => exam.id === 'exam-bba-ai-digital-skills')).toBe(true);

    const allSubmissions = await ExamRepository.listAllSubmissions();
    expect(allSubmissions).toHaveLength(3);

    // Scenario A: Completed Student
    const scenA = seeded.find((s) => s.scenario === 'A')!;
    const subA = (await ExamRepository.getSubmission(scenA.submissionId))!;
    expect(scenA.evaluationStatus).toBe('published');
    expect(scenA.objectiveCorrect).toBeGreaterThan(20);
    expect(scenA.objectiveCorrect).toBeLessThan(30);
    expect(scenA.objectiveUnanswered).toBe(0);
    expect(scenA.manualMarksObtained).toBeGreaterThan(20);
    expect(scenA.passed).toBe(true);
    expect(await verifyAccessCode(scenA.accessCode, subA.accessCodeHash!, subA.accessCodeSalt!)).toBe(true);

    // Scenario B: Pending Practical Evaluation (not published, pending practicals stay isPendingReview)
    const scenB = seeded.find((s) => s.scenario === 'B')!;
    const subB = (await ExamRepository.getSubmission(scenB.submissionId))!;
    const reportB = await ExamRepository.getEvaluationReport(scenB.submissionId);
    expect(scenB.evaluationStatus).toBe('needs_manual_review');
    expect(subB.isPendingReview).toBe(true);
    expect(subB.passed).toBeUndefined();
    expect(scenB.objectiveCorrect).toBeGreaterThan(0);
    expect(scenB.objectiveUnanswered).toBeGreaterThan(0);
    expect(scenB.objectiveAnswered + scenB.objectiveUnanswered).toBe(30);
    expect(Object.keys(subB.practicalGrades || {})).toHaveLength(0);
    expect(reportB.isPendingReview).toBe(true);
    expect(reportB.questionResults.filter((q: any) => q.type === 'practical').every((q: any) => q.isPendingReview)).toBe(true);
    expect(Object.keys(subB.answers)).toContain('HTML-D02-S04-001');

    // Scenario C: Mixed Performance (graded with partial practical marks and published)
    const scenC = seeded.find((s) => s.scenario === 'C')!;
    const subC = (await ExamRepository.getSubmission(scenC.submissionId))!;
    expect(scenC.evaluationStatus).toBe('published');
    expect(scenC.objectiveUnanswered).toBeGreaterThan(0);
    expect(scenC.manualMarksObtained).toBeGreaterThan(0);
    expect(scenC.manualMarksObtained).toBeLessThan(30);
    expect(Object.keys(subC.practicalGrades || {})).toHaveLength(5);
  });

  it('refuses to seed development scenarios when NODE_ENV is production', async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    await expect(seedThreeDevelopmentScenarios()).rejects.toThrow(/production/i);
  });
});
