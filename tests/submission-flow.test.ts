import { describe, it, expect, beforeEach } from 'vitest';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { generateStudentReportPDF, generateInstructorReportPDF } from '../src/lib/pdf/report-generator';
import { SAMPLE_QUESTIONS } from '../src/data/sample-questions';

describe('Regression & Integration: Full Student Submission Lifecycle', () => {
  let examId: string;
  const approved = SAMPLE_QUESTIONS.filter(q => q.status === 'approved');

  beforeEach(async () => {
    // Create an exam with both objective questions and practical challenge
    const objectiveQ = approved.find(q => q.type === 'single-choice')!.id;
    const practicalQ = approved.find(q => q.type === 'practical')!.id;

    const exam = await ExamRepository.createExam({
      title: 'Submission Lifecycle Integration Test Exam',
      description: 'End-to-end verification of submission flow, persistence, and reporting.',
      instructions: 'Complete all questions.',
      durationMinutes: 45,
      passingPercentage: 60,
      status: 'published',
      sections: [
        {
          id: 'sec-objective',
          title: 'Section 1: Objective Questions',
          order: 1,
          questionIds: [objectiveQ]
        },
        {
          id: 'sec-practical',
          title: 'Section 2: Practical Coding Challenges',
          order: 2,
          questionIds: [practicalQ]
        }
      ]
    });

    examId = exam.id;
  });

  it('executes complete student flow without data loss or 404 Submission Not Found', async () => {
    // 1. Student registers and starts exam
    const candidate = {
      studentName: 'Alex Rivera',
      studentEmail: 'alex.rivera@example.com',
      studentId: 'CI-2026-981'
    };

    const initialSub = await ExamRepository.startSubmission(examId, candidate);
    expect(initialSub.id).toBeDefined();
    expect(initialSub.status).toBe('in_progress');
    expect(initialSub.studentName).toBe('Alex Rivera');
    const submissionId = initialSub.id;

    // 2. Verify server persistence: submission is immediately retrievable
    const retrievedAfterStart = await ExamRepository.getSubmission(submissionId);
    expect(retrievedAfterStart).toBeDefined();
    expect(retrievedAfterStart?.id).toBe(submissionId);
    expect(retrievedAfterStart?.examId).toBe(examId);

    // 3. Student answers objective question (autosave)
    const exam = (await ExamRepository.getExamById(examId))!;
    const objectiveQId = exam.sections[0].questionIds[0];
    const objectiveQ = (await ExamRepository.getQuestionById(objectiveQId))!;

    await ExamRepository.saveAnswer(submissionId, {
      questionId: objectiveQId,
      value: objectiveQ.correctAnswer, // Correct answer
      markedForReview: false
    });

    // 4. Student writes code for practical question (autosave)
    const practicalQId = exam.sections[1].questionIds[0];
    await ExamRepository.saveAnswer(submissionId, {
      questionId: practicalQId,
      value: {
        html: '<form><label for="n">Name</label><input id="n" type="text" /></form>',
        css: 'form { display: flex; }'
      },
      markedForReview: true
    });

    // Verify answers are persisted
    const retrievedAfterAnswers = await ExamRepository.getSubmission(submissionId);
    expect(retrievedAfterAnswers?.answers[objectiveQId].value).toBe(objectiveQ.correctAnswer);
    expect(retrievedAfterAnswers?.answers[practicalQId].markedForReview).toBe(true);

    // 5. Finalize Submission (student clicks Submit)
    const { submission: finalizedSub, report } = await ExamRepository.finalizeSubmission(submissionId);

    expect(finalizedSub.status).toBe('evaluated');
    expect(finalizedSub.submittedAt).toBeDefined();
    expect(finalizedSub.autoMarksObtained).toBe(objectiveQ.marks);
    // Practical has not been reviewed yet -> pending manual review
    expect(finalizedSub.isPendingReview).toBe(true);
    expect(finalizedSub.evaluationStatus).toBe('needs_manual_review');

    // 6. Result page view: verify getSubmission returns the evaluated state
    const resultPageSub = await ExamRepository.getSubmission(submissionId);
    expect(resultPageSub).toBeDefined();
    expect(resultPageSub?.id).toBe(submissionId);
    expect(resultPageSub?.status).toBe('evaluated');

    // 7. Verify evaluation report is complete
    const fullReport = await ExamRepository.getEvaluationReport(submissionId);
    expect(fullReport).toBeDefined();
    expect(fullReport.submissionId).toBe(submissionId);
    expect(fullReport.examId).toBe(examId);
    expect(fullReport.studentName).toBe('Alex Rivera');
    expect(fullReport.questionResults.length).toBe(2);

    // 8. PDF Download: Generate Student Report PDF
    const studentPdfBytes = generateStudentReportPDF(fullReport, exam);
    expect(studentPdfBytes).toBeInstanceOf(Uint8Array);
    expect(studentPdfBytes.length).toBeGreaterThan(100);

    // Verify PDF Magic Bytes (%PDF-)
    const pdfHeader = String.fromCharCode(...studentPdfBytes.slice(0, 5));
    expect(pdfHeader).toBe('%PDF-');

    // 9. PDF Download: Generate Instructor Audit Report PDF
    const instructorPdfBytes = generateInstructorReportPDF(fullReport, exam, resultPageSub!);
    expect(instructorPdfBytes).toBeInstanceOf(Uint8Array);
    expect(instructorPdfBytes.length).toBeGreaterThan(100);
    const instPdfHeader = String.fromCharCode(...instructorPdfBytes.slice(0, 5));
    expect(instPdfHeader).toBe('%PDF-');

    // 10. Instructor grades practical coding challenge
    const practicalQ = (await ExamRepository.getQuestionById(practicalQId))!;
    const criteriaAward: Record<string, number> = {};
    for (const c of practicalQ.practicalCriteria || []) {
      criteriaAward[c.id] = c.marks; // Award full marks
    }

    const { submission: gradedSub } = await ExamRepository.gradePracticalQuestion(
      submissionId,
      practicalQId,
      criteriaAward,
      'Excellent semantic markup and form accessibility.'
    );

    expect(gradedSub.manualMarksObtained).toBe(practicalQ.marks);
    expect(gradedSub.marksObtained).toBe(objectiveQ.marks + practicalQ.marks);

    // 11. Finalize instructor grading & publish
    const finalizedGrading = await ExamRepository.finalizeGrading(submissionId);
    expect(finalizedGrading.evaluationStatus).toBe('ready_to_publish');
    expect(finalizedGrading.isPendingReview).toBe(false);

    const published = await ExamRepository.publishResult(submissionId);
    expect(published.evaluationStatus).toBe('published');

    // 12. Final verification: ensure submission is permanently retrievable
    const finalCheck = await ExamRepository.getSubmission(submissionId);
    expect(finalCheck).toBeDefined();
    expect(finalCheck?.evaluationStatus).toBe('published');
    expect(finalCheck?.marksObtained).toBe(objectiveQ.marks + practicalQ.marks);
  });
});
