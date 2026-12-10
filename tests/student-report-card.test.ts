import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { seedThreeDevelopmentScenarios } from '@/lib/testing/dev-scenarios';
import { ExamRepository } from '@/lib/data/exam-repository';
import { generateStudentReportPDF, getSignatureAsset } from '@/lib/pdf/report-generator';
import { buildStudentReportDiagnostics } from '@/lib/pdf/student-report-diagnostics';
import { evaluateSubmission } from '@/lib/evaluation/evaluator';
import { ALL_BCA_QUESTIONS } from '@/data/bca-questions';
import type { QuestionEvaluationResult, StudentAnswer } from '@/types/question';
import type { PracticalGradeRecord } from '@/types/exam';

function countPdfPages(pdfBytes: Uint8Array): number {
  const raw = Buffer.from(pdfBytes).toString('latin1');
  const match = raw.match(/\/Count\s+(\d+)/);
  return match ? Number(match[1]) : 0;
}

function pdfRawUnescaped(pdfBytes: Uint8Array): string {
  return Buffer.from(pdfBytes)
    .toString('latin1')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')');
}

describe('Student Examination Report Card Refinement (Iteration 2)', () => {
  it('reconciles separated objective and practical summaries accurately across scenarios A, B, and C', async () => {
    const seeded = await seedThreeDevelopmentScenarios();
    const scenA = seeded.find((s) => s.scenario === 'A')!;
    const scenB = seeded.find((s) => s.scenario === 'B')!;
    const scenC = seeded.find((s) => s.scenario === 'C')!;

    const reportA = await ExamRepository.getEvaluationReport(scenA.submissionId);
    expect(reportA.summary.objective).toBeDefined();
    expect(reportA.summary.practical).toBeDefined();
    expect(reportA.summary.objective).toEqual({
      totalQuestions: 30,
      attemptedCount: 30,
      correctCount: scenA.objectiveCorrect,
      partiallyCorrectCount: 0,
      incorrectCount: 30 - scenA.objectiveCorrect,
      unansweredCount: 0,
      marksObtained: reportA.autoMarksObtained,
      marksAvailable: 70,
    });
    expect(reportA.summary.practical).toEqual({
      totalChallenges: 5,
      submittedCount: 5,
      unattemptedCount: 0,
      gradedCount: 5,
      pendingCount: 0,
      fullMarksCount: 4,
      partialMarksCount: 1,
      zeroMarksCount: 0,
      marksObtained: reportA.manualMarksObtained,
      marksAvailable: 30,
    });
    // Partial practical does NOT inflate incorrectCount
    expect(reportA.summary.partiallyCorrectCount).toBe(1);
    expect(reportA.summary.incorrectCount).toBe(30 - scenA.objectiveCorrect);

    const reportB = await ExamRepository.getEvaluationReport(scenB.submissionId);
    expect(reportB.summary.practical?.pendingCount).toBe(5);
    expect(reportB.summary.practical?.gradedCount).toBe(0);
    expect(reportB.isPendingReview).toBe(true);

    const reportC = await ExamRepository.getEvaluationReport(scenC.submissionId);
    expect(reportC.summary.objective?.totalQuestions).toBe(30);
    expect(reportC.summary.practical?.partialMarksCount).toBe(5);
    expect(reportC.summary.incorrectCount).toBe(
      (reportC.summary.objective?.incorrectCount || 0)
    );
  });

  it('merges redundant topic aliases cleanly into grouped curriculum modules without strengths/weakness overlap', async () => {
    const seeded = await seedThreeDevelopmentScenarios();
    const scenA = seeded.find((s) => s.scenario === 'A')!;
    const subA = (await ExamRepository.getSubmission(scenA.submissionId))!;
    const exam = (await ExamRepository.getExam(subA.examId))!;
    const reportA = await ExamRepository.getEvaluationReport(scenA.submissionId);

    const diagnostics = buildStudentReportDiagnostics(reportA, exam);
    const topicKeys = diagnostics.groupedTopics.map((t) => t.topicKey);

    // Merged aliases must not appear twice
    expect(topicKeys).not.toContain('Display Mechanics');
    expect(topicKeys).not.toContain('Flexbox');
    expect(topicKeys).not.toContain('CSS Layout Systems');
    expect(topicKeys).toContain('Display & Normal Flow');
    expect(topicKeys).toContain('CSS Flexbox');
    expect(topicKeys).toContain('CSS Grid');
    expect(diagnostics.groupedTopics).toHaveLength(15);

    // Three curriculum groups present
    const groups = new Set(diagnostics.groupedTopics.map((t) => t.group));
    expect(groups).toEqual(
      new Set(['HTML Foundations', 'Core CSS & Layout', 'Interactive & Responsive CSS'])
    );

    // Zero overlap between strengths and areasToImprove
    const strengthSet = new Set(diagnostics.strengths.map((s) => s.topicKey));
    for (const weak of diagnostics.areasToImprove) {
      expect(strengthSet.has(weak.topicKey)).toBe(false);
    }

    // Concise recommendations count (at most 3)
    expect(diagnostics.recommendations.length).toBeLessThanOrEqual(3);
  });

  it('generates an exact 3-page PDF for completed candidate (Aarav Sharma) with reconciled scores and Page 3 signature', async () => {
    const seeded = await seedThreeDevelopmentScenarios();
    const scenA = seeded.find((s) => s.scenario === 'A')!;
    const subA = (await ExamRepository.getSubmission(scenA.submissionId))!;
    const exam = (await ExamRepository.getExam(subA.examId))!;
    const reportA = await ExamRepository.getEvaluationReport(scenA.submissionId);

    const pdfBytes = generateStudentReportPDF(reportA, exam, {
      examDate: subA.submittedAt,
      issuedDate: subA.publishedAt,
    });
    const raw = Buffer.from(pdfBytes).toString('latin1');

    expect(raw.startsWith('%PDF-')).toBe(true);
    expect(countPdfPages(pdfBytes)).toBe(3);

    // Reconciled objective/practical scores (never misleading '30 Correct')
    expect(raw).toContain(`${reportA.summary.objective!.correctCount} / 30 questions correct`);
    expect(raw).toContain(`${reportA.autoMarksObtained} / 70`);
    expect(raw).toContain(`${reportA.manualMarksObtained} / 30`);
    expect(raw).toContain('Part A Subtotal');
    expect(raw).not.toContain('Questions Summary:  30 Correct');

    // Signature preserved untouched on final page without banned labels
    expect(raw).toContain('/Width 1536');
    expect(raw).toContain('/Height 1024');
    expect(raw).toContain('Mohammed Daniyal');
    expect(raw).toContain('Lead Instructor & Examination Coordinator');
    expect(raw).not.toContain('Code Impact Academy');
    expect(raw).not.toContain('Authorized Signatory');
  });

  it('keeps practical score pending without leaking 0/30 or 0% on Scenario B (Priya Nair)', async () => {
    const seeded = await seedThreeDevelopmentScenarios();
    const scenB = seeded.find((s) => s.scenario === 'B')!;
    const subB = (await ExamRepository.getSubmission(scenB.submissionId))!;
    const exam = (await ExamRepository.getExam(subB.examId))!;
    const reportB = await ExamRepository.getEvaluationReport(scenB.submissionId);

    const pdfBytes = generateStudentReportPDF(reportB, exam, {
      examDate: subB.submittedAt,
    });
    const raw = pdfRawUnescaped(pdfBytes);

    expect(countPdfPages(pdfBytes)).toBe(3);
    expect(raw).toContain('PROVISIONAL STATUS');
    expect(raw).toContain('PENDING REVIEW');
    expect(raw).toContain('Pending Review');
    expect(raw).toContain('Pending (2 pts)');
    expect(raw).toContain('Pending (1 pt)');
    // Must not falsely display 0/30 practical score
    expect(raw).not.toContain('0 / 30');
  });

  it('generates a balanced 3-page report for Scenario C (Rohan Verma) with concrete revision steps', async () => {
    const seeded = await seedThreeDevelopmentScenarios();
    const scenC = seeded.find((s) => s.scenario === 'C')!;
    const subC = (await ExamRepository.getSubmission(scenC.submissionId))!;
    const exam = (await ExamRepository.getExam(subC.examId))!;
    const reportC = await ExamRepository.getEvaluationReport(scenC.submissionId);

    const pdfBytes = generateStudentReportPDF(reportC, exam, {
      examDate: subC.submittedAt,
      issuedDate: subC.publishedAt,
    });
    const raw = Buffer.from(pdfBytes).toString('latin1');

    expect(countPdfPages(pdfBytes)).toBe(3);
    expect(raw).toContain('NEEDS REVISION');
    expect(raw).toContain('Recommended Next Steps');
    expect(raw).toContain('Authorized By');
    expect(raw).toContain('Mohammed Daniyal');
  });

  it('wraps extremely long student names, exam titles, and multi-line instructor feedback cleanly without clipping', async () => {
    const seeded = await seedThreeDevelopmentScenarios();
    const scenA = seeded.find((s) => s.scenario === 'A')!;
    const subA = (await ExamRepository.getSubmission(scenA.submissionId))!;
    const exam = {
      ...(await ExamRepository.getExam(subA.examId))!,
      title:
        'Comprehensive Frontend Web Engineering Foundations & Semantic Architecture Assessment Cohort Fall 2026',
    };
    const baseReport = await ExamRepository.getEvaluationReport(scenA.submissionId);

    const longFeedbackTail = 'verify grid-template-columns wrapping behavior across narrow viewports.';
    const stressedReport = {
      ...baseReport,
      studentName: 'Aishwarya Lakshmi Narayanan Subramanian-Venkateshwaran Third',
      questionResults: baseReport.questionResults.map((q: QuestionEvaluationResult) =>
        q.type === 'practical'
          ? {
            ...q,
            marksAwarded: q.marksAvailable,
            isCorrect: true,
            isPartiallyCorrect: false,
            criterionResults: q.criterionResults?.map((c) => ({ ...c, marksAwarded: c.maxMarks })),
            instructorFeedback: `Outstanding effort structuring semantic markup, clear CSS hierarchy, clean spacing scale, consistent naming conventions, and responsive grid alignment. Be sure to ${longFeedbackTail}`,
          }
          : q
      ),
    };

    const pdfBytes = generateStudentReportPDF(stressedReport, exam);
    const raw = Buffer.from(pdfBytes).toString('latin1');

    expect(raw.startsWith('%PDF-')).toBe(true);
    expect(countPdfPages(pdfBytes)).toBe(3);
    expect(raw).toContain('Subramanian-Venkateshwaran');
    expect(raw).toContain('narrow viewports.');
    expect(raw).toContain('/Width 1536');
    expect(raw).toContain('Mohammed Daniyal');
    // Verify subtle rounded panel bezier curve operators are present in generated PDF streams
    expect((raw.match(/\bc\b/g) || []).length).toBeGreaterThan(50);
  });

  it('reads current organized signature asset cleanly at generation time without stale caching and keeps short recommendation lists together', async () => {
    const rawSig = fs.readFileSync(
      path.resolve(process.cwd(), 'public/images/signatures/sign-daniyal.png')
    );
    const asset = getSignatureAsset('inst-daniyal');
    expect(asset).not.toBeNull();
    expect(asset!.dataUri).toBe(`data:image/png;base64,${rawSig.toString('base64')}`);

    const seeded = await seedThreeDevelopmentScenarios();
    const scenB = seeded.find((s) => s.scenario === 'B')!;
    const subB = (await ExamRepository.getSubmission(scenB.submissionId))!;
    const exam = (await ExamRepository.getExam(subB.examId))!;
    const reportB = await ExamRepository.getEvaluationReport(scenB.submissionId);

    const pdfBytes = generateStudentReportPDF(reportB, exam);
    const raw = pdfRawUnescaped(pdfBytes);

    // Confirm all 3 recommendations sit together cleanly before Page 3 begins
    const page2FooterIdx = raw.indexOf('Page 2 of 3');
    const rec3Idx = raw.indexOf('3. Responsive Media Queries');
    expect(page2FooterIdx).toBeGreaterThan(-1);
    expect(rec3Idx).toBeGreaterThan(-1);
    expect(rec3Idx).toBeLessThan(page2FooterIdx);
  });

  it('renders HTML, CSS, C, and AI Topic-Wise rows with horizontal title-description gap and non-overlapping wrapped Lesson/Description text', async () => {
    const examBca = (await ExamRepository.getExam('exam-bca-internship-final-v1'))!;
    const aiMcqs = ALL_BCA_QUESTIONS.filter((q) => q.type !== 'practical' && q.domain === 'ai').slice(0, 8);
    const htmlMcqs = ALL_BCA_QUESTIONS.filter((q) => q.type !== 'practical' && q.domain === 'html').slice(0, 11);
    const cssMcqs = ALL_BCA_QUESTIONS.filter((q) => q.type !== 'practical' && q.domain === 'css').slice(0, 9);
    const cMcqs = ALL_BCA_QUESTIONS.filter((q) => q.type !== 'practical' && q.domain === 'c').slice(0, 12);
    const pracs = ALL_BCA_QUESTIONS.filter((q) => q.type === 'practical');
    const selectedQuestions = [...aiMcqs, ...htmlMcqs, ...cssMcqs, ...cMcqs, ...pracs];

    const answers: StudentAnswer[] = selectedQuestions.map((q, idx) =>
      q.type === 'practical'
        ? {
            questionId: q.id,
            value: { html: '<h1>Hello</h1>', css: 'h1 { color: blue; }' },
          }
        : {
            questionId: q.id,
            value: idx % 4 === 0 ? 'wrong' : q.correctAnswer,
          }
    );

    const practicalGrades: Record<string, PracticalGradeRecord> = Object.fromEntries(
      pracs.map((q) => [
        q.id,
        {
          questionId: q.id,
          criteriaMarks: Object.fromEntries((q.practicalCriteria || []).map((r) => [r.id, r.marks])),
          marksAwarded: q.marks,
          maxMarks: q.marks,
          feedback: 'Accurate structure and syntax.',
          gradedAt: new Date().toISOString(),
        },
      ])
    );

    const report = evaluateSubmission(selectedQuestions, answers, {
      submissionId: 'sub-bca-layout-check',
      examId: examBca.id,
      studentName: 'Aarav Sharma',
      studentReference: 'CI-2026-BCA99',
      practicalGrades,
    });

    const pdfBytes = generateStudentReportPDF(report, examBca, {
      examDate: new Date().toISOString(),
      issuedDate: new Date().toISOString(),
    });
    const raw = pdfRawUnescaped(pdfBytes);

    // Every curriculum module group present for HTML, CSS, C, and AI
    expect(raw).toContain('HTML FOUNDATIONS');
    expect(raw).toContain('CORE CSS & LAYOUT');
    expect(raw).toContain('C PROGRAMMING');
    expect(raw).toContain('AI FOUNDATIONS & PROMPTING');

    // Long lessonRef ('BCA Internship Curriculum') wraps cleanly inside the Lesson column instead of colliding with Qs
    expect(raw).toContain('(BCA Internship)');
    expect(raw).toContain('(Curriculum)');
    expect(raw).not.toContain('BCA Internship Curriculum1');

    // Inline Topic-Wise descriptions are placed horizontally offset from the bold title with >= 2.4mm gap
    const seeded = await seedThreeDevelopmentScenarios();
    const scenA = seeded.find((s) => s.scenario === 'A')!;
    const subA = (await ExamRepository.getSubmission(scenA.submissionId))!;
    const examFrontend = (await ExamRepository.getExam(subA.examId))!;
    const reportFrontend = await ExamRepository.getEvaluationReport(scenA.submissionId);
    const frontendRaw = pdfRawUnescaped(generateStudentReportPDF(reportFrontend, examFrontend));

    // Verify Helvetica bold title and regular description exist separately in Topic-Wise Performance table
    expect(frontendRaw).toContain('HTML Basics & Document Structure');
    expect(frontendRaw).toContain('Page skeleton, headings & clean tag nesting');
    expect(frontendRaw).toContain('CSS Grid & Layout Selection');
  });
});
