import { describe, it, expect, beforeEach } from 'vitest';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { SAMPLE_QUESTIONS } from '../src/data/sample-questions';

describe('Examination Lifecycle & Student Experience Engine', () => {
  const approvedQ = SAMPLE_QUESTIONS.filter(q => q.status === 'approved');

  it('allows instructor to create an examination with approved questions', async () => {
    const selectedIds = approvedQ.slice(0, 3).map(q => q.id);
    const expectedMarks = selectedIds.reduce((sum, id) => {
      const q = approvedQ.find(item => item.id === id);
      return sum + (q ? q.marks : 0);
    }, 0);

    const exam = await ExamRepository.createExam({
      title: 'HTML Basics Unit Test',
      description: 'Introductory test on document structure and headings.',
      instructions: 'Answer all 3 questions.',
      durationMinutes: 30,
      passingPercentage: 70,
      allowPartialCredit: false,
      status: 'draft',
      questionIds: selectedIds,
    });

    expect(exam.id).toBeDefined();
    expect(exam.title).toBe('HTML Basics Unit Test');
    expect(exam.totalMarks).toBe(expectedMarks);
    expect(exam.status).toBe('draft');
  });

  it('rejects creating an examination with unapproved or nonexistent questions', async () => {
    await expect(
      ExamRepository.createExam({
        title: 'Invalid Exam',
        description: 'Test',
        instructions: 'Test',
        durationMinutes: 30,
        status: 'draft',
        questionIds: ['NONEXISTENT-QUESTION-ID'],
      })
    ).rejects.toThrow(/does not exist/i);
  });

  it('publishes a draft examination and enables student access', async () => {
    const selectedIds = approvedQ.slice(0, 2).map(q => q.id);
    const exam = await ExamRepository.createExam({
      title: 'CSS Box Model Quiz',
      description: 'Testing margin and padding.',
      instructions: 'Complete in 15 mins.',
      durationMinutes: 15,
      status: 'draft',
      questionIds: selectedIds,
    });

    expect(exam.status).toBe('draft');

    const published = await ExamRepository.publishExam(exam.id);
    expect(published.status).toBe('published');
    expect(published.publishedAt).toBeDefined();

    // Verify student payload is available
    const studentPayload = await ExamRepository.getStudentExamPayload(exam.id);
    expect(studentPayload).toBeDefined();
    expect(studentPayload?.questions.length).toBe(2);
  });

  it('guarantees that student payload is strictly sanitized (NO answer keys or explanations)', async () => {
    const selectedIds = ['HTML-D01-S02-001', 'HTML-D02-S03-001'];
    const exam = await ExamRepository.createExam({
      title: 'Sanitization Test Exam',
      description: 'Testing payload security.',
      instructions: 'No cheating.',
      durationMinutes: 20,
      status: 'published',
      questionIds: selectedIds,
    });

    const payload = (await ExamRepository.getStudentExamPayload(exam.id))!;
    expect(payload).toBeDefined();

    for (const q of payload.questions) {
      // 1. Correct answer must NOT exist on sanitized question
      expect((q as any).correctAnswer).toBeUndefined();

      // 2. Explanation must NOT exist
      expect((q as any).explanation).toBeUndefined();

      // 3. Options must NOT contain isCorrect flag
      if (q.options) {
        for (const opt of q.options) {
          expect((opt as any).isCorrect).toBeUndefined();
        }
      }
    }
  });

  it('supports complete student submission workflow with autosave, refresh persistence, and evaluation', async () => {
    const exam = await ExamRepository.createExam({
      title: 'Full Workflow Test Exam',
      description: 'Integration test.',
      instructions: 'Go through.',
      durationMinutes: 30,
      passingPercentage: 60,
      status: 'published',
      questionIds: ['HTML-D01-S02-001', 'CSS-D05-S03-001'],
    });

    // 1. Student starts exam
    const submission = await ExamRepository.startSubmission(exam.id, {
      studentName: 'Morgan Smith',
      studentEmail: 'morgan@example.com',
      studentId: 'STU-99',
    });

    expect(submission.id).toBeDefined();
    expect(submission.status).toBe('in_progress');
    expect(submission.deadlineAt).toBeDefined();

    // 2. Student answers Question 1 (Correct)
    await ExamRepository.saveAnswer(submission.id, {
      questionId: 'HTML-D01-S02-001',
      value: 'B',
      markedForReview: false,
    });

    // 3. Student answers Question 2 (Wrong) and marks for review
    await ExamRepository.saveAnswer(submission.id, {
      questionId: 'CSS-D05-S03-001',
      value: 'A',
      markedForReview: true,
    });

    // 4. Verify refresh persistence by reading back from repository
    const fetched = (await ExamRepository.getSubmission(submission.id))!;
    expect(fetched.answers['HTML-D01-S02-001'].value).toBe('B');
    expect(fetched.answers['CSS-D05-S03-001'].value).toBe('A');
    expect(fetched.answers['CSS-D05-S03-001'].markedForReview).toBe(true);

    // 5. Finalize submission
    const { submission: finalized, report } = await ExamRepository.finalizeSubmission(submission.id);

    expect(finalized.status).toBe('evaluated');
    expect(finalized.submittedAt).toBeDefined();
    expect(finalized.marksObtained).toBe(1); // 1 out of 2
    expect(finalized.totalMarks).toBe(2);
    expect(finalized.percentage).toBe(50);
    expect(finalized.passed).toBe(false);

    expect(report.summary.correctCount).toBe(1);
    expect(report.summary.incorrectCount).toBe(1);

    // 6. Prevent duplicate submission
    await expect(
      ExamRepository.finalizeSubmission(submission.id)
    ).rejects.toThrow(/already been submitted/i);

    // 7. Prevent modifying answers after submission
    await expect(
      ExamRepository.saveAnswer(submission.id, {
        questionId: 'CSS-D05-S03-001',
        value: 'B',
      })
    ).rejects.toThrow(/already submitted/i);
  });
});
