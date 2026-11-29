import { describe, it, expect, beforeEach } from 'vitest';
import { ExamRepository } from '../src/lib/data/exam-repository';
import {
  verifyAccessCode,
  isValidStudentReference,
  isValidAccessCode,
  normalizeAccessCode,
  normalizeStudentReference
} from '../src/lib/security/credentials';
import { generateStudentReportPDF, generateInstructorReportPDF } from '../src/lib/pdf/report-generator';

describe('Cycle 9: Complete End-to-End Examination Lifecycle QA', () => {
  const EXAM_ID = 'exam-html-css-foundations';

  it('executes full examination lifecycle from registration to published result verification', async () => {
    // ------------------------------------------------------------------------
    // Step 1: Candidate registers and begins examination
    // ------------------------------------------------------------------------
    const registration = await ExamRepository.startSubmission(EXAM_ID, {
      studentName: 'Amina Al-Mansoor',
      studentEmail: 'amina@example.com',
      clientAttemptKey: 'qa-attempt-test-001'
    });

    expect(registration.id).toBeDefined();
    expect(registration.studentName).toBe('Amina Al-Mansoor');
    expect(registration.studentReference).toBeDefined();
    expect(isValidStudentReference(registration.studentReference)).toBe(true);

    // Private access code returned on registration
    const plaintextAccessCode = registration.accessCode;
    expect(plaintextAccessCode).toBeDefined();
    expect(isValidAccessCode(plaintextAccessCode)).toBe(true);

    // ------------------------------------------------------------------------
    // Step 2: Verify Plaintext Access Code is NEVER stored in repository/submission
    // ------------------------------------------------------------------------
    const retrievedSubmission = await ExamRepository.getSubmission(registration.id);
    expect(retrievedSubmission).toBeDefined();
    expect((retrievedSubmission as any).accessCode).toBeUndefined();
    expect(retrievedSubmission!.accessCodeHash).toBeDefined();
    expect(retrievedSubmission!.accessCodeSalt).toBeDefined();
    expect(retrievedSubmission!.accessCodeHash!.length).toBe(128); // 64 bytes in hex
    expect(retrievedSubmission!.accessCodeSalt!.length).toBe(32);  // 16 bytes in hex

    // Verify stored hash matches the plaintext code
    const isCodeValid = await verifyAccessCode(
      plaintextAccessCode,
      retrievedSubmission!.accessCodeHash!,
      retrievedSubmission!.accessCodeSalt!
    );
    expect(isCodeValid).toBe(true);

    // ------------------------------------------------------------------------
    // Step 3: Candidate auto-saves answers for objective and practical questions
    // ------------------------------------------------------------------------
    const exam = (await ExamRepository.getExam(EXAM_ID))!;
    const practicalSection = exam.sections.find(s => s.order === 7 || s.title.includes('Practical'));
    const practicalQIds = practicalSection ? practicalSection.questionIds : [];
    expect(practicalQIds.length).toBeGreaterThan(0);

    // Answer practical questions
    for (const qId of practicalQIds) {
      await ExamRepository.saveAnswer(registration.id, {
        questionId: qId,
        value: {
          html: '<div class="card"><h1>Product Card</h1></div>',
          css: '.card { display: flex; justify-content: center; }'
        }
      });
    }

    // Submit exam
    const finalized = await ExamRepository.finalizeSubmission(registration.id);
    expect(['submitted', 'evaluated']).toContain(finalized.submission.status);
    expect(finalized.submission.submittedAt).toBeDefined();

    // ------------------------------------------------------------------------
    // Step 4: Verify Evaluation Status is 'needs_manual_review' due to practical Qs
    // ------------------------------------------------------------------------
    const submittedSub = (await ExamRepository.getSubmission(registration.id))!;
    expect(submittedSub.evaluationStatus).toBe('needs_manual_review');
    expect(submittedSub.isPendingReview).toBe(true);
    expect(submittedSub.publishedAt).toBeUndefined();

    // ------------------------------------------------------------------------
    // Step 5: Prevent publishing before practical grading is complete
    // ------------------------------------------------------------------------
    await expect(
      ExamRepository.finalizeGrading(registration.id)
    ).rejects.toThrow(/Cannot finalize evaluation.*unreviewed/);

    await expect(
      ExamRepository.publishResult(registration.id)
    ).rejects.toThrow(/Cannot publish/);

    // ------------------------------------------------------------------------
    // Step 6: Instructor assesses practical challenges against rubrics
    // ------------------------------------------------------------------------
    for (const qId of practicalQIds) {
      const q = (await ExamRepository.getQuestionById(qId))!;
      const criteriaMarks: Record<string, number> = {};
      for (const crit of q.practicalCriteria || []) {
        criteriaMarks[crit.id] = crit.marks;
      }
      await ExamRepository.gradePracticalQuestion(
        registration.id,
        qId,
        criteriaMarks,
        `Solid semantic layout and implementation for ${qId}.`
      );
    }

    const gradedSub = (await ExamRepository.getSubmission(registration.id))!;
    expect(gradedSub.practicalGrades).toBeDefined();
    for (const qId of practicalQIds) {
      expect(gradedSub.practicalGrades![qId]).toBeDefined();
      expect(gradedSub.practicalGrades![qId].feedback).toContain('Solid semantic layout');
    }

    // ------------------------------------------------------------------------
    // Step 7: Finalize grading
    // ------------------------------------------------------------------------
    const finalizedGrading = await ExamRepository.finalizeGrading(registration.id);
    expect(finalizedGrading.evaluationStatus).toBe('ready_to_publish');
    expect(finalizedGrading.isPendingReview).toBe(false);
    expect(finalizedGrading.finalizedAt).toBeDefined();

    // ------------------------------------------------------------------------
    // Step 8: Publish result
    // ------------------------------------------------------------------------
    const published = await ExamRepository.publishResult(registration.id);
    expect(published.evaluationStatus).toBe('published');
    expect(published.publishedAt).toBeDefined();
    expect(published.resultVersion).toBe(1);

    // ------------------------------------------------------------------------
    // Step 9: Verify candidate retrieval by Student Reference Number
    // ------------------------------------------------------------------------
    const foundByRef = await ExamRepository.getSubmissionByReference(registration.studentReference);
    expect(foundByRef).toBeDefined();
    expect(foundByRef!.id).toBe(registration.id);

    // Verify access code authentication against published result
    const verifySuccess = await verifyAccessCode(
      plaintextAccessCode,
      foundByRef!.accessCodeHash!,
      foundByRef!.accessCodeSalt!
    );
    expect(verifySuccess).toBe(true);

    // Verify rejection of incorrect access code
    const verifyFail = await verifyAccessCode(
      '9999-9999',
      foundByRef!.accessCodeHash!,
      foundByRef!.accessCodeSalt!
    );
    expect(verifyFail).toBe(false);

    // ------------------------------------------------------------------------
    // Step 10: Generate official PDF reports
    // ------------------------------------------------------------------------
    const report = await ExamRepository.getEvaluationReport(registration.id);

    const studentPdfBytes = generateStudentReportPDF(report, exam);
    expect(studentPdfBytes).toBeInstanceOf(Uint8Array);
    expect(studentPdfBytes.length).toBeGreaterThan(1000);

    const instructorPdfBytes = generateInstructorReportPDF(report, exam, published);
    expect(instructorPdfBytes).toBeInstanceOf(Uint8Array);
    expect(instructorPdfBytes.length).toBeGreaterThan(1000);

    // ------------------------------------------------------------------------
    // Step 11: Reopen result for instructor correction
    // ------------------------------------------------------------------------
    const reopened = await ExamRepository.reopenResult(registration.id, 'Recalibrate criterion mark');
    expect(reopened.evaluationStatus).toBe('under_review');
    expect(reopened.resultVersion).toBe(2);

    // Re-finalize and re-publish
    await ExamRepository.finalizeGrading(registration.id);
    const republished = await ExamRepository.publishResult(registration.id);
    expect(republished.evaluationStatus).toBe('published');
    expect(republished.resultVersion).toBe(2);

    // ------------------------------------------------------------------------
    // Step 12: Regenerate access code
    // ------------------------------------------------------------------------
    const { newAccessCode } = await ExamRepository.regenerateAccessCode(registration.id);
    expect(newAccessCode).toBeDefined();
    expect(isValidAccessCode(newAccessCode)).toBe(true);
    expect(newAccessCode).not.toBe(plaintextAccessCode);

    const updatedSub = (await ExamRepository.getSubmission(registration.id))!;
    // Old access code no longer works
    expect(await verifyAccessCode(plaintextAccessCode, updatedSub.accessCodeHash!, updatedSub.accessCodeSalt!)).toBe(false);
    // New access code works
    expect(await verifyAccessCode(newAccessCode, updatedSub.accessCodeHash!, updatedSub.accessCodeSalt!)).toBe(true);
  }, 25000);
});
