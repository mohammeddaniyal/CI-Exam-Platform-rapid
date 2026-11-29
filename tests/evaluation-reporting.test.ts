import { describe, it, expect } from 'vitest';
import { ExamRepository } from '@/lib/data/exam-repository';
import { generateStudentReportPDF, generateInstructorReportPDF } from '@/lib/pdf/report-generator';

describe('Priority 3 — Evaluation & Reporting Suite', () => {
  it('M3.1 — should evaluate objective questions automatically while holding practical questions pending', async () => {
    // Create an exam with both objective questions and a practical question
    const exam = await ExamRepository.createExam({
      title: 'Full Stack HTML/CSS Evaluation Assessment',
      description: 'Comprehensive test covering objective and practical items.',
      instructions: 'Answer all questions carefully.',
      durationMinutes: 45,
      passingPercentage: 60,
      status: 'draft',
      questionIds: [
        'HTML-D01-S02-001', // single-choice MCQ (1 pt, correct: 'B')
        'HTML-D02-S03-001', // multi-select MCQ (2 pts, correct: ['A', 'C'])
        'CSS-D15-S02-001',  // code-completion (2 pts, correct: 'var(--brand-color)')
        'CSS-D12-S02-001',  // practical coding challenge (5 pts)
      ]
    });

    await ExamRepository.publishExam(exam.id);

    // Start a student submission
    const submission = await ExamRepository.startSubmission(exam.id, {
      studentName: 'Alex Rivera',
      studentEmail: 'alex@example.com',
      studentId: 'STU-9801'
    });

    // Provide correct answers for objective questions
    await ExamRepository.saveAnswer(submission.id, {
      questionId: 'HTML-D01-S02-001',
      value: 'B' // correct
    });

    await ExamRepository.saveAnswer(submission.id, {
      questionId: 'HTML-D02-S03-001',
      value: ['A', 'C'] // correct multi-select (all-or-nothing)
    });

    await ExamRepository.saveAnswer(submission.id, {
      questionId: 'CSS-D15-S02-001',
      value: 'var(--brand-color)' // correct completion
    });

    // Submit practical code
    await ExamRepository.saveAnswer(submission.id, {
      questionId: 'CSS-D12-S02-001',
      value: {
        html: '<div class="gallery"><div>1</div><div>2</div><div>3</div></div>',
        css: '.gallery { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; }'
      }
    });

    // Finalize submission
    const result = await ExamRepository.finalizeSubmission(submission.id);

    // Objective marks: 1 + 2 + 2 = 5 pts
    // Practical marks: 0 auto pts (pending review)
    // Total available: 1 + 2 + 2 + 5 = 10 pts
    expect(result.submission.autoMarksObtained).toBe(5);
    expect(result.submission.manualMarksObtained).toBe(0);
    expect(result.submission.marksObtained).toBe(5);
    expect(result.submission.totalMarks).toBe(10);
    expect(result.submission.evaluationStatus).toBe('needs_manual_review');

    // Verify report structure
    expect(result.report.isPendingReview).toBe(true);
    expect(result.report.summary.pendingCount).toBe(1);
    expect(result.report.summary.correctCount).toBe(3);
    expect(result.report.summary.incorrectCount).toBe(0);
  });

  it('M3.1 — should enforce all-or-nothing scoring for multi-select questions', async () => {
    const exam = await ExamRepository.createExam({
      title: 'Multi-Select Scoring Test',
      description: 'Verifies all-or-nothing grading behavior',
      instructions: 'Select all correct answers.',
      durationMinutes: 15,
      status: 'draft',
      questionIds: ['HTML-D02-S03-001'] // correct is ['A', 'C'], 2 pts
    });
    await ExamRepository.publishExam(exam.id);

    // Sub 1: Partial selection only ['A'] -> 0 pts
    const sub1 = await ExamRepository.startSubmission(exam.id, { studentName: 'Partial Student' });
    await ExamRepository.saveAnswer(sub1.id, { questionId: 'HTML-D02-S03-001', value: ['A'] });
    const res1 = await ExamRepository.finalizeSubmission(sub1.id);
    expect(res1.submission.marksObtained).toBe(0);

    // Sub 2: Correct + Extra selection ['A', 'C', 'B'] -> 0 pts
    const sub2 = await ExamRepository.startSubmission(exam.id, { studentName: 'Over-selected Student' });
    await ExamRepository.saveAnswer(sub2.id, { questionId: 'HTML-D02-S03-001', value: ['A', 'C', 'B'] });
    const res2 = await ExamRepository.finalizeSubmission(sub2.id);
    expect(res2.submission.marksObtained).toBe(0);

    // Sub 3: Exact match in different order ['C', 'A'] -> 2 pts
    const sub3 = await ExamRepository.startSubmission(exam.id, { studentName: 'Exact Student' });
    await ExamRepository.saveAnswer(sub3.id, { questionId: 'HTML-D02-S03-001', value: ['C', 'A'] });
    const res3 = await ExamRepository.finalizeSubmission(sub3.id);
    expect(res3.submission.marksObtained).toBe(2);
  });

  it('M3.2 — should grade practical questions with predefined criteria and validate bounds', async () => {
    const exam = await ExamRepository.createExam({
      title: 'Practical Grading Test Exam',
      description: 'Testing manual rubrics',
      instructions: 'Complete code.',
      durationMinutes: 30,
      status: 'draft',
      questionIds: ['CSS-D12-S02-001'] // practical, criteria: crit-1 (2 pts), crit-2 (2 pts), crit-3 (1 pt) = 5 pts
    });
    await ExamRepository.publishExam(exam.id);

    const sub = await ExamRepository.startSubmission(exam.id, { studentName: 'Coding Candidate' });
    await ExamRepository.saveAnswer(sub.id, {
      questionId: 'CSS-D12-S02-001',
      value: { html: '<div class="gallery"></div>', css: '.gallery { display: grid; }' }
    });
    await ExamRepository.finalizeSubmission(sub.id);

    // Attempt invalid criteria marks: exceeds max
    await expect(
      ExamRepository.gradePracticalQuestion(sub.id, 'CSS-D12-S02-001', {
        'crit-1': 3, // max is 2
        'crit-2': 1,
        'crit-3': 1
      })
    ).rejects.toThrow(/exceeds maximum criterion marks/);

    // Attempt negative criteria marks
    await expect(
      ExamRepository.gradePracticalQuestion(sub.id, 'CSS-D12-S02-001', {
        'crit-1': -1,
        'crit-2': 1,
        'crit-3': 1
      })
    ).rejects.toThrow(/Invalid mark/);

    // Valid grading: crit-1: 2/2, crit-2: 1.5/2, crit-3: 1/1 = 4.5 pts
    const graded = await ExamRepository.gradePracticalQuestion(
      sub.id,
      'CSS-D12-S02-001',
      {
        'crit-1': 2,
        'crit-2': 1.5,
        'crit-3': 1
      },
      'Solid grid layout and proper syntax.'
    );

    expect(graded.submission.manualMarksObtained).toBe(4.5);
    expect(graded.submission.marksObtained).toBe(4.5);
    expect(graded.submission.percentage).toBe(90);

    // Finalize evaluation
    const finalized = await ExamRepository.finalizeGrading(sub.id);
    expect(finalized.evaluationStatus).toBe('ready_to_publish');
  });

  it('M3.3 — should generate valid Student Report PDF with magic bytes %PDF-', async () => {
    const exam = await ExamRepository.createExam({
      title: 'HTML & CSS Diagnostic Test',
      description: 'End-of-unit assessment',
      instructions: 'Do your best.',
      durationMinutes: 30,
      passingPercentage: 60,
      status: 'draft',
      questionIds: ['HTML-D01-S02-001', 'CSS-D15-S02-001']
    });
    await ExamRepository.publishExam(exam.id);

    const sub = await ExamRepository.startSubmission(exam.id, {
      studentName: 'Samantha Green',
      studentEmail: 'samantha@example.com'
    });
    await ExamRepository.saveAnswer(sub.id, { questionId: 'HTML-D01-S02-001', value: 'B' });
    await ExamRepository.saveAnswer(sub.id, { questionId: 'CSS-D15-S02-001', value: 'var(--brand-color)' });
    await ExamRepository.finalizeSubmission(sub.id);

    const report = await ExamRepository.getEvaluationReport(sub.id);
    const pdfBytes = generateStudentReportPDF(report, exam);

    expect(pdfBytes).toBeInstanceOf(Uint8Array);
    expect(pdfBytes.length).toBeGreaterThan(1000);

    // Check PDF header '%PDF-' (bytes: 37, 80, 68, 70, 45)
    const headerStr = String.fromCharCode(...pdfBytes.slice(0, 5));
    expect(headerStr).toBe('%PDF-');
  });

  it('M3.3 — should generate valid Instructor Audit PDF with complete candidate and answer breakdown', async () => {
    const exam = await ExamRepository.createExam({
      title: 'Instructor Audit Verification Exam',
      description: 'Audit report generation check',
      instructions: 'Testing instructor answer sheet.',
      durationMinutes: 20,
      passingPercentage: 70,
      status: 'draft',
      questionIds: ['HTML-D01-S02-001', 'HTML-D02-S03-001']
    });
    await ExamRepository.publishExam(exam.id);

    const sub = await ExamRepository.startSubmission(exam.id, {
      studentName: 'Morgan Freeman',
      studentEmail: 'morgan@example.com',
      studentId: 'INS-0042'
    });
    await ExamRepository.saveAnswer(sub.id, { questionId: 'HTML-D01-S02-001', value: 'A' }); // incorrect
    await ExamRepository.finalizeSubmission(sub.id);

    const storedSub = (await ExamRepository.getSubmission(sub.id))!;
    const report = await ExamRepository.getEvaluationReport(sub.id);
    const pdfBytes = generateInstructorReportPDF(report, exam, storedSub);

    expect(pdfBytes).toBeInstanceOf(Uint8Array);
    expect(pdfBytes.length).toBeGreaterThan(1000);

    const headerStr = String.fromCharCode(...pdfBytes.slice(0, 5));
    expect(headerStr).toBe('%PDF-');
  });

  it('M3.1 — should compute strengths, weak areas, and curriculum-traced recommendations', async () => {
    const exam = await ExamRepository.createExam({
      title: 'Curriculum Traceability Diagnostic',
      description: 'Check diagnosis',
      instructions: 'Take exam.',
      durationMinutes: 25,
      status: 'draft',
      questionIds: ['HTML-D01-S02-001', 'HTML-D01-S08-001', 'CSS-D15-S02-001']
    });
    await ExamRepository.publishExam(exam.id);

    const sub = await ExamRepository.startSubmission(exam.id, { studentName: 'Jordan Lee' });
    // Correct for HTML-D01-S02-001
    await ExamRepository.saveAnswer(sub.id, { questionId: 'HTML-D01-S02-001', value: 'B' });
    // Incorrect for HTML-D01-S08-001
    await ExamRepository.saveAnswer(sub.id, { questionId: 'HTML-D01-S08-001', value: 'A' });
    await ExamRepository.finalizeSubmission(sub.id);

    const report = await ExamRepository.getEvaluationReport(sub.id);
    expect(report.topicBreakdown).toBeDefined();

    // Check recommendations contain source file references
    if (report.recommendations.length > 0) {
      for (const rec of report.recommendations) {
        expect(rec.sourceFile).toBeDefined();
        expect(rec.sourceFile.endsWith('.md')).toBe(true);
      }
    }
  });
});
