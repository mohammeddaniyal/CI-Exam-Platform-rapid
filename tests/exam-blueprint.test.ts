import { describe, it, expect } from 'vitest';
import { SAMPLE_QUESTIONS } from '../src/data/sample-questions';
import {
  ACTIVE_EXAM_DURATION_MINUTES,
  ACTIVE_EXAM_QUESTION_IDS,
  ACTIVE_EXAM_TOTAL_MARKS,
  ACTIVE_OBJECTIVE_QUESTION_IDS,
  ACTIVE_PRACTICAL_QUESTION_IDS,
  OBJECTIVE_TARGET_MARKS,
  OBJECTIVE_TARGET_TIME_MINUTES,
  PRACTICAL_TARGET_MARKS,
  PRACTICAL_TARGET_TIME_MINUTES,
  REPLACED_LEGACY_PRACTICAL_IDS,
  UNUSED_BANK_QUESTION_IDS,
  getQuestionBankUsageStatus,
  summarizeExamBlueprint,
} from '../src/data/exam-blueprint';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { evaluateSubmission } from '../src/lib/evaluation/evaluator';
import { StudentAnswer } from '../src/types/question';
import { validateQuestion } from '../src/lib/curriculum/curriculum-validator';

describe('60-Minute / 100-Mark Examination Blueprint & Practical Redesign Verification', () => {
  const EXAM_ID = 'exam-html-css-foundations';

  it('maintains 30 active objective Qs, 5 active practical Qs, 21 unused objective Qs, and 3 retired legacy practicals', () => {
    expect(ACTIVE_OBJECTIVE_QUESTION_IDS.length).toBe(30);
    expect(ACTIVE_PRACTICAL_QUESTION_IDS.length).toBe(5);
    expect(UNUSED_BANK_QUESTION_IDS.length).toBe(21);
    expect(REPLACED_LEGACY_PRACTICAL_IDS.length).toBe(3);

    const allTrackedIds = [
      ...ACTIVE_OBJECTIVE_QUESTION_IDS,
      ...ACTIVE_PRACTICAL_QUESTION_IDS,
      ...UNUSED_BANK_QUESTION_IDS,
      ...REPLACED_LEGACY_PRACTICAL_IDS,
    ];
    expect(allTrackedIds.length).toBe(SAMPLE_QUESTIONS.length);
    expect(new Set(allTrackedIds).size).toBe(SAMPLE_QUESTIONS.length);
  });

  it('preserves all questions as approved, zero duplicates, and valid against notes/ curriculum', () => {
    const sampleMap = new Map(SAMPLE_QUESTIONS.map(q => [q.id, q]));

    for (const qId of ACTIVE_EXAM_QUESTION_IDS) {
      const q = sampleMap.get(qId);
      expect(q, `Missing active question ${qId}`).toBeDefined();
      expect(q!.status).toBe('approved');
      expect(validateQuestion(q!).isValid, `Validator failed for ${qId}`).toBe(true);
    }

    for (const qId of UNUSED_BANK_QUESTION_IDS) {
      const q = sampleMap.get(qId);
      expect(q, `Missing unused bank question ${qId}`).toBeDefined();
      expect(q!.status).toBe('approved');
      expect(getQuestionBankUsageStatus(qId)).toBe('unused-question-bank');
    }

    for (const qId of REPLACED_LEGACY_PRACTICAL_IDS) {
      expect(getQuestionBankUsageStatus(qId)).toBe('replaced-legacy-practical');
    }

    expect(new Set(ACTIVE_EXAM_QUESTION_IDS).size).toBe(ACTIVE_EXAM_QUESTION_IDS.length);
  });

  it('configures the five concept-based beginner practical challenges summing to 30 marks and 25 minutes', () => {
    expect(ACTIVE_PRACTICAL_QUESTION_IDS).toEqual([
      'HTML-D02-S04-001',
      'HTML-D04-S02-002',
      'CSS-D06-S03-003',
      'CSS-D09-S04-003',
      'CSS-D12-S02-002',
    ]);

    const practicals = ACTIVE_PRACTICAL_QUESTION_IDS.map(id => SAMPLE_QUESTIONS.find(q => q.id === id)!);
    expect(practicals.map(p => p.marks)).toEqual([5, 6, 6, 6, 7]);

    for (const p of practicals) {
      expect(p.type).toBe('practical');
      expect(getQuestionBankUsageStatus(p.id)).toBe('active-practical');
      expect(p.starterHtml).toBeTruthy();
      expect(p.starterCss).toBeTruthy();
      expect(p.practicalCriteria?.length).toBeGreaterThanOrEqual(3);
      const criteriaSum = p.practicalCriteria!.reduce((sum, c) => sum + c.marks, 0);
      expect(criteriaSum).toBe(p.marks);
    }

    const summary = summarizeExamBlueprint(SAMPLE_QUESTIONS);
    expect(summary.practicalMarks).toBe(PRACTICAL_TARGET_MARKS);
    expect(summary.practicalSolvingMinutes).toBe(PRACTICAL_TARGET_TIME_MINUTES);
  });

  it('exposes dual HTML & CSS starter code safely in sanitized student payload', async () => {
    const payload = (await ExamRepository.getStudentExamPayload(EXAM_ID))!;
    expect(payload).toBeDefined();
    expect(payload.totalMarks).toBe(100);
    expect(payload.durationMinutes).toBe(60);

    const practicals = payload.questions.filter(q => q.type === 'practical');
    expect(practicals.length).toBe(5);
    for (const p of practicals) {
      expect(p.starterHtml).toBeTruthy();
      expect(p.starterCss).toBeTruthy();
      expect((p as any).correctAnswer).toBeUndefined();
      expect((p as any).explanation).toBeUndefined();
    }
  });

  it('maps sections, marks, and total duration consistently for the 60-minute / 100-mark exam', async () => {
    const exam = (await ExamRepository.getExam(EXAM_ID))!;
    expect(exam).toBeDefined();
    expect(exam.durationMinutes).toBe(60);
    expect(ACTIVE_EXAM_DURATION_MINUTES).toBe(OBJECTIVE_TARGET_TIME_MINUTES + PRACTICAL_TARGET_TIME_MINUTES);
    expect(exam.sections.length).toBe(7);

    const summary = summarizeExamBlueprint(SAMPLE_QUESTIONS);
    expect(summary.objectiveQuestionCount).toBe(30);
    expect(summary.practicalQuestionCount).toBe(5);
    expect(summary.objectiveMarks).toBe(OBJECTIVE_TARGET_MARKS);
    expect(summary.practicalMarks).toBe(PRACTICAL_TARGET_MARKS);
    expect(summary.totalMarks).toBe(ACTIVE_EXAM_TOTAL_MARKS);
    expect(exam.totalMarks).toBe(100);

    const sectionMarksSum = exam.sections.reduce((sum, sec) => sum + (sec.marks ?? 0), 0);
    expect(sectionMarksSum).toBe(100);

    expect(exam.sections.map(s => s.questionIds.length)).toEqual([5, 4, 4, 5, 6, 6, 5]);
    expect(exam.sections.map(s => s.marks)).toEqual([10, 11, 10, 13, 13, 13, 30]);
  });

  it('keeps realistic objective (~35m) and practical (25m) completion time aligned with 60 minutes', () => {
    const summary = summarizeExamBlueprint(SAMPLE_QUESTIONS);
    expect(summary.activeSolvingMinutes).toBeGreaterThanOrEqual(29);
    expect(summary.activeSolvingMinutes).toBeLessThanOrEqual(33);
    expect(summary.estimatedObjectiveMinutesWithBuffer).toBe(35);
    expect(summary.estimatedPracticalMinutes).toBe(25);
  });

  it('prevents code-completion starterCode hints from leaking canonical answers', () => {
    const codeCompletions = SAMPLE_QUESTIONS.filter(q => q.type === 'code-completion');
    for (const q of codeCompletions) {
      if (q.starterCode && typeof q.correctAnswer === 'string') {
        expect(q.starterCode.toLowerCase()).not.toBe(q.correctAnswer.toLowerCase());
      }
    }
  });

  it('distinguishes unattempted vs attempted practicals, never treats pending practicals as final zero, and reaches 100 marks cleanly', async () => {
    const exam = (await ExamRepository.getExam(EXAM_ID))!;
    const allQIds = exam.sections.flatMap(s => s.questionIds);
    const canonicalQuestions = (await Promise.all(allQIds.map(id => ExamRepository.getQuestionById(id)))).map(q => q!);

    // 1. Submit all 30 objective questions cleanly and leave practicals unattempted
    const objectiveOnlyAnswers: StudentAnswer[] = canonicalQuestions
      .filter(q => q.type !== 'practical')
      .map(q => ({
        questionId: q.id,
        value: q.correctAnswer,
      }));

    const ungradedReport = evaluateSubmission(canonicalQuestions, objectiveOnlyAnswers, {
      submissionId: 'sub-blueprint-ungraded',
      examId: EXAM_ID,
      studentName: 'Blueprint QA Student',
      passingPercentage: 60,
      sections: exam.sections,
    });

    expect(ungradedReport.autoMarksObtained).toBe(70);
    expect(ungradedReport.manualMarksObtained).toBe(0);
    expect(ungradedReport.totalMarks).toBe(100);
    // Unattempted practicals stay pending instructor confirmation AND count under unansweredCount
    expect(ungradedReport.isPendingReview).toBe(true);
    expect(ungradedReport.evaluationStatus).toBe('needs_manual_review');
    expect(ungradedReport.summary.correctCount).toBe(30);
    expect(ungradedReport.summary.incorrectCount).toBe(0);
    expect(ungradedReport.summary.pendingCount).toBe(5);
    expect(ungradedReport.summary.unansweredCount).toBe(5);

    const objSections = ungradedReport.sectionSummaries!.filter(s => !s.isPractical);
    expect(objSections.map(s => s.totalQuestions)).toEqual([5, 4, 4, 5, 6, 6]);
    expect(objSections.map(s => s.correctCount)).toEqual([5, 4, 4, 5, 6, 6]);
    expect(objSections.every(s => s.percentage === 100)).toBe(true);

    const pracSectionPending = ungradedReport.sectionSummaries!.find(s => s.isPractical)!;
    expect(pracSectionPending.unansweredCount).toBe(5);
    expect(pracSectionPending.attemptedCount).toBe(0);
    expect(pracSectionPending.pendingCount).toBe(5);

    // 2. Compare an attempted incorrect practical (0 marks graded) vs an unattempted practical (0 marks graded)
    const mixedPracticalAnswers: StudentAnswer[] = [
      ...objectiveOnlyAnswers,
      {
        questionId: 'HTML-D02-S04-001',
        value: { html: '<p>Attempted wrong structure</p>', css: '' },
      },
      {
        questionId: 'HTML-D04-S02-002',
        value: {
          html: '<form class="newsletter-form"><label for="student-email">Email Address</label><input id="student-email" type="email" placeholder="Enter email" required><button type="submit">Subscribe</button></form>',
          css: '',
        },
      },
    ];

    const practicalGrades = {
      'HTML-D02-S04-001': {
        questionId: 'HTML-D02-S04-001',
        criteriaMarks: { 'crit-1': 0, 'crit-2': 0, 'crit-3': 0 },
        marksAwarded: 0,
        maxMarks: 5,
        feedback: 'Attempted paragraph instead of ul/li links.',
        gradedAt: new Date().toISOString(),
      },
      'HTML-D04-S02-002': {
        questionId: 'HTML-D04-S02-002',
        criteriaMarks: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 2 },
        marksAwarded: 6,
        maxMarks: 6,
        feedback: 'Clean semantic form controls.',
        gradedAt: new Date().toISOString(),
      },
      'CSS-D06-S03-003': {
        questionId: 'CSS-D06-S03-003',
        criteriaMarks: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 1, 'crit-4': 1 },
        marksAwarded: 6,
        maxMarks: 6,
        gradedAt: new Date().toISOString(),
      },
      'CSS-D09-S04-003': {
        questionId: 'CSS-D09-S04-003',
        criteriaMarks: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 2 },
        marksAwarded: 6,
        maxMarks: 6,
        gradedAt: new Date().toISOString(),
      },
      'CSS-D12-S02-002': {
        questionId: 'CSS-D12-S02-002',
        criteriaMarks: { 'crit-1': 0, 'crit-2': 0, 'crit-3': 0 },
        marksAwarded: 0,
        maxMarks: 7,
        feedback: 'Left unattempted.',
        gradedAt: new Date().toISOString(),
      },
    };

    const gradedReport = evaluateSubmission(canonicalQuestions, mixedPracticalAnswers, {
      submissionId: 'sub-blueprint-graded',
      examId: EXAM_ID,
      studentName: 'Blueprint Graded Student',
      passingPercentage: 60,
      practicalGrades,
      sections: exam.sections,
    });

    expect(gradedReport.isPendingReview).toBe(false);
    expect(gradedReport.autoMarksObtained).toBe(70);
    expect(gradedReport.manualMarksObtained).toBe(18);
    expect(gradedReport.marksObtained).toBe(88);
    expect(gradedReport.percentage).toBe(88);
    expect(gradedReport.passed).toBe(true);
    // Attempted-incorrect vs unattempted-0 are tracked separately in section Breakdown
    const gradedPracSection = gradedReport.sectionSummaries!.find(s => s.isPractical)!;
    expect(gradedPracSection.incorrectCount).toBe(1); // HTML-D02-S04-001 was attempted incorrectly
    expect(gradedPracSection.unansweredCount).toBe(3); // CSS-D06, CSS-D09, CSS-D12 had empty code
  });

  it('exposes selection manifest clearly distinguishing active vs unused bank questions', async () => {
    const summary = await ExamRepository.getQuestionSelectionSummary();
    expect(summary.objectiveQuestionCount).toBe(30);
    expect(summary.practicalQuestionCount).toBe(5);
    expect(summary.unusedBankQuestionCount).toBe(21);
    expect(summary.replacedPracticalQuestionCount).toBe(3);
    expect(summary.objectiveMarks).toBe(70);
    expect(summary.practicalMarks).toBe(30);
    expect(summary.totalMarks).toBe(100);
    expect((await ExamRepository.getActiveExamQuestions()).length).toBe(35);
    expect((await ExamRepository.getUnusedBankQuestions()).length).toBe(21);
  });
});
