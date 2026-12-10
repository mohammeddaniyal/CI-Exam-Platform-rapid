import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { ExamRepository } from '@/lib/data/exam-repository';
import { NextRequest } from 'next/server';
import { GET as getReportPdfRoute } from '@/app/api/reports/[submissionId]/route';
import {
  createInstructorSessionToken,
  INSTRUCTOR_AUTH_COOKIE_NAME,
} from '@/lib/security/instructor-auth';
import {
  generateStudentReportPDF,
  generateInstructorReportPDF,
  getSignatureAsset,
  OFFICIAL_INSTRUCTOR_IDENTITY,
} from '@/lib/pdf/report-generator';

describe('Official Instructor Identity & Signature PDF Integration', () => {
  it('loads untouched organized signature assets preserving original dimensions and handles unknown instructors safely', () => {
    const daniyalFile = fs.readFileSync(
      path.resolve(process.cwd(), 'public/images/signatures/sign-daniyal.png')
    );
    const daniyalAsset = getSignatureAsset('inst-daniyal');
    expect(daniyalAsset).not.toBeNull();
    expect(daniyalAsset!.widthPx).toBe(daniyalFile.readUInt32BE(16));
    expect(daniyalAsset!.heightPx).toBe(daniyalFile.readUInt32BE(20));
    expect(daniyalAsset!.widthPx).toBe(1536);
    expect(daniyalAsset!.heightPx).toBe(1024);
    expect(daniyalAsset!.aspectRatio).toBeCloseTo(1.5, 4);
    expect(daniyalAsset!.dataUri).toBe(`data:image/png;base64,${daniyalFile.toString('base64')}`);

    const sachinFile = fs.readFileSync(
      path.resolve(process.cwd(), 'public/images/signatures/sign-sachin.png')
    );
    const sachinAsset = getSignatureAsset('inst-sachin');
    expect(sachinAsset).not.toBeNull();
    expect(sachinAsset!.widthPx).toBe(1600);
    expect(sachinAsset!.heightPx).toBe(600);
    expect(sachinAsset!.aspectRatio).toBeCloseTo(1600 / 600, 4);
    expect(sachinAsset!.dataUri).toBe(`data:image/png;base64,${sachinFile.toString('base64')}`);

    // Unrecognized instructor must never return a personal signature
    expect(getSignatureAsset('inst-unknown')).toBeNull();
    expect(getSignatureAsset({ instructorId: 'inst-daniyal', unresolved: true })).toBeNull();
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

    // Explicit Sachin Sharma context renders sign-sachin.png (1600x600) and never Daniyal's signature
    const sachinStudentPdf = Buffer.from(
      generateStudentReportPDF(report, exam, {
        instructor: { instructorId: 'inst-sachin', displayName: 'Sachin Sharma' },
      })
    );
    const sachinInstructorPdf = Buffer.from(
      generateInstructorReportPDF(report, exam, storedSub, {
        instructor: { instructorId: 'inst-sachin', displayName: 'Sachin Sharma' },
      })
    );
    for (const pdfBuf of [sachinStudentPdf, sachinInstructorPdf]) {
      expect(pdfBuf.includes('/Width 1600')).toBe(true);
      expect(pdfBuf.includes('/Height 600')).toBe(true);
      expect(pdfBuf.includes('/Width 1536')).toBe(false);
      expect(pdfBuf.includes('Sachin Sharma')).toBe(true);
      expect(pdfBuf.includes('Mohammed Daniyal')).toBe(false);
    }

    // Unresolved or unknown instructor suppresses signature image cleanly
    const unknownPdf = Buffer.from(
      generateStudentReportPDF(report, exam, {
        instructor: { instructorId: 'inst-guest', displayName: 'Guest Proctor' },
      })
    );
    expect(unknownPdf.includes('/Width 1536')).toBe(false);
    expect(unknownPdf.includes('/Width 1600')).toBe(false);
    expect(unknownPdf.includes('Guest Proctor')).toBe(true);
  }, 20000);

  it('resolves signature strictly from the conducting session instructor on /api/reports/[submissionId], ignoring logged-in user', async () => {
    process.env.AUTH_SECRET = 'test-auth-secret-minimum-32-chars-production-check';
    const exam = await ExamRepository.createExam({
      title: 'Sachin Conducted Session Exam',
      description: 'Proves report PDF uses session instructor instead of downloader.',
      instructions: 'Complete exam.',
      durationMinutes: 30,
      passingPercentage: 60,
      status: 'draft',
      questionIds: ['HTML-D01-S02-001'],
    });
    await ExamRepository.publishExam(exam.id);

    const createdSession = await ExamRepository.createExamSession(
      { examId: exam.id, durationMinutes: 30, title: 'Sachin Morning Batch' },
      'inst-sachin'
    );
    const started = await ExamRepository.startExamSession(createdSession.id, 'inst-sachin');

    const joined = await ExamRepository.joinExamSessionWithCode(started.invitationToken, {
      fullName: 'Meera Kapoor',
      enrollmentNumber: 'ENR-SACHIN-901',
      accessCode: started.accessCode,
    });
    await ExamRepository.saveAnswer(joined.submission.id, {
      questionId: 'HTML-D01-S02-001',
      value: 'B',
    });
    await ExamRepository.finalizeSubmission(joined.submission.id);
    await ExamRepository.finalizeGrading(joined.submission.id);
    await ExamRepository.publishResult(joined.submission.id);

    // Sign in as Mohammed Daniyal (NOT Sachin!) and download Sachin's student + instructor report PDFs
    process.env.INSTRUCTOR_ACCESS_KEY = 'test-instructor-shared-access-key-12345';
    process.env.INSTRUCTOR_KEY_DANIYAL = 'test-instructor-daniyal-key-12345';
    const daniyalToken = await createInstructorSessionToken({ instructorId: 'inst-daniyal' });
    const daniyalCookie = `${INSTRUCTOR_AUTH_COOKIE_NAME}=${daniyalToken}`;

    for (const reportType of ['student', 'instructor']) {
      const req = new NextRequest(
        `http://localhost:3000/api/reports/${joined.submission.id}?type=${reportType}`,
        { headers: { cookie: daniyalCookie } }
      );
      const res = await getReportPdfRoute(req, {
        params: Promise.resolve({ submissionId: joined.submission.id }),
      });
      expect(res.status).toBe(200);
      const buf = Buffer.from(await res.arrayBuffer());
      expect(buf.includes('/Width 1600')).toBe(true);
      expect(buf.includes('/Height 600')).toBe(true);
      expect(buf.includes('/Width 1536')).toBe(false);
      expect(buf.includes('Sachin Sharma')).toBe(true);
    }
  }, 20000);
});
