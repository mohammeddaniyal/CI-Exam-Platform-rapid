import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { ExamRepository } from '@/lib/data/exam-repository';
import {
  generateStudentReportPDF,
  generateInstructorReportPDF,
  getSignatureAsset,
  OFFICIAL_INSTRUCTOR_IDENTITY,
} from '@/lib/pdf/report-generator';

describe('Official Instructor Identity & Signature PDF Integration', () => {
  it('loads the exact untouched signature.png asset from project root preserving original dimensions and aspect ratio', () => {
    const rawFile = fs.readFileSync(path.resolve(process.cwd(), 'signature.png'));
    const asset = getSignatureAsset();

    expect(asset).not.toBeNull();
    expect(asset!.widthPx).toBe(rawFile.readUInt32BE(16));
    expect(asset!.heightPx).toBe(rawFile.readUInt32BE(20));
    expect(asset!.widthPx).toBe(1536);
    expect(asset!.heightPx).toBe(1024);
    expect(asset!.aspectRatio).toBeCloseTo(1.5, 4);
    expect(asset!.dataUri).toBe(`data:image/png;base64,${rawFile.toString('base64')}`);
  });

  it('defines exact official instructor identity without generic placeholders or banned brand phrases', () => {
    expect(OFFICIAL_INSTRUCTOR_IDENTITY).toEqual({
      name: 'Mohammed Daniyal',
      designation: 'Lead Instructor & Examination Coordinator',
      organization: 'Code Impact',
    });
  });

  it('embeds the signature image and official authorization block consistently in both Student and Instructor PDFs', async () => {
    const exam = await ExamRepository.createExam({
      title: 'Signature Verification Exam',
      description: 'Verifies instructor authorization block rendering.',
      instructions: 'Complete exam.',
      durationMinutes: 30,
      passingPercentage: 60,
      status: 'draft',
      questionIds: ['HTML-D01-S02-001', 'CSS-D15-S02-001'],
    });
    await ExamRepository.publishExam(exam.id);

    const sub = await ExamRepository.startSubmission(exam.id, {
      studentName: 'Aarav Sharma',
      studentEmail: 'aarav@example.com',
    });
    await ExamRepository.saveAnswer(sub.id, { questionId: 'HTML-D01-S02-001', value: 'B' });
    await ExamRepository.saveAnswer(sub.id, { questionId: 'CSS-D15-S02-001', value: 'var(--brand-color)' });
    await ExamRepository.finalizeSubmission(sub.id);

    const storedSub = (await ExamRepository.getSubmission(sub.id))!;
    const report = await ExamRepository.getEvaluationReport(sub.id);

    const studentPdfBytes = generateStudentReportPDF(report, exam);
    const instructorPdfBytes = generateInstructorReportPDF(report, exam, storedSub);

    for (const pdfBytes of [studentPdfBytes, instructorPdfBytes]) {
      const pdfBuf = Buffer.from(pdfBytes);
      expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      // Verify embedded signature XObject uses exact 1536x1024 natural pixel dimensions
      expect(pdfBuf.includes('/Width 1536')).toBe(true);
      expect(pdfBuf.includes('/Height 1024')).toBe(true);
      // Verify exact Authorization Block identity strings
      expect(pdfBuf.includes('Authorized By')).toBe(true);
      expect(pdfBuf.includes('Mohammed Daniyal')).toBe(true);
      expect(pdfBuf.includes('Lead Instructor & Examination Coordinator')).toBe(true);
      expect(pdfBuf.includes('Code Impact')).toBe(true);
      // Verify banned labels do not appear
      expect(pdfBuf.includes('Authorized Signatory')).toBe(false);
      expect(pdfBuf.includes('Code Impact Academy')).toBe(false);
    }
  }, 20000);
});
