import fs from 'fs';
import path from 'path';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { verifyAccessCode } from '../src/lib/security/credentials';
import { generateStudentReportPDF, generateInstructorReportPDF } from '../src/lib/pdf/report-generator';

export async function runFullWorkflowVerification() {
  console.log('========================================================================================');
  console.log('VERIFYING 3-SCENARIO DEVELOPMENT DATASET & END-TO-END WORKFLOW');
  console.log('========================================================================================\n');

  const credsPath = path.resolve(process.cwd(), '.test-credentials.json');
  if (!fs.existsSync(credsPath)) {
    throw new Error('Missing .test-credentials.json. Run "npm run db:seed:test" first.');
  }

  const credentials: Array<any> = JSON.parse(fs.readFileSync(credsPath, 'utf-8'));
  const allSubmissions = await ExamRepository.listAllSubmissions();

  if (allSubmissions.length !== 3 || credentials.length !== 3) {
    throw new Error(`Expected exactly 3 submissions, found ${allSubmissions.length} in repo / ${credentials.length} in credentials.`);
  }
  console.log('Verified repository contains exactly 3 test scenarios.');

  const scenA = credentials.find((c) => c.scenario === 'A');
  const scenB = credentials.find((c) => c.scenario === 'B');
  const scenC = credentials.find((c) => c.scenario === 'C');

  if (!scenA || !scenB || !scenC) {
    throw new Error('Expected Scenarios A, B, and C in .test-credentials.json.');
  }

  const subA = (await ExamRepository.getSubmission(scenA.submissionId))!;
  const subB = (await ExamRepository.getSubmission(scenB.submissionId))!;
  const subC = (await ExamRepository.getSubmission(scenC.submissionId))!;

  if (subA.evaluationStatus !== 'published' || !subA.passed) {
    throw new Error('Scenario A should be published and passing.');
  }
  const reportB = await ExamRepository.getEvaluationReport(subB.id);
  const bPracticals = reportB.questionResults.filter((q: any) => q.type === 'practical');
  if (
    subB.evaluationStatus !== 'needs_manual_review' ||
    !subB.isPendingReview ||
    subB.passed !== undefined ||
    Object.keys(subB.practicalGrades || {}).length !== 0 ||
    bPracticals.length !== 5 ||
    !bPracticals.every((q: any) => q.isPendingReview === true)
  ) {
    throw new Error('Scenario B should be needs_manual_review without treating pending practicals as graded/0.');
  }
  if (subC.evaluationStatus !== 'published' || (subC.manualMarksObtained ?? 0) <= 0 || (subC.manualMarksObtained ?? 0) >= 30) {
    throw new Error('Scenario C should be published with partial practical marks.');
  }
  console.log(`Scenario A (${subA.studentName}): ${subA.marksObtained}/${subA.totalMarks} (${subA.evaluationStatus})`);
  console.log(`Scenario B (${subB.studentName}): Auto ${subB.autoMarksObtained}/70, 5 Practicals Pending (${subB.evaluationStatus})`);
  console.log(`Scenario C (${subC.studentName}): ${subC.marksObtained}/${subC.totalMarks} (${subC.evaluationStatus})`);

  // Verify access code check on Scenario A & C
  if (!(await verifyAccessCode(scenA.accessCode, subA.accessCodeHash!, subA.accessCodeSalt!))) {
    throw new Error('Scenario A access code check failed.');
  }
  if (await verifyAccessCode('WRONG-CODE', subA.accessCodeHash!, subA.accessCodeSalt!)) {
    throw new Error('Wrong access code was not rejected.');
  }
  console.log('Student Reference + Private Access Code verification passed.');

  // Verify PDF generation on Scenario A
  const exam = (await ExamRepository.getExam('exam-html-css-foundations'))!;
  const reportA = await ExamRepository.getEvaluationReport(subA.id);
  const studentPdf = generateStudentReportPDF(reportA, exam);
  const instructorPdf = generateInstructorReportPDF(reportA, exam, subA);
  if (String.fromCharCode(...studentPdf.slice(0, 5)) !== '%PDF-' || String.fromCharCode(...instructorPdf.slice(0, 5)) !== '%PDF-') {
    throw new Error('PDF generation missing %PDF- header.');
  }
  console.log('PDF report generation verified cleanly.');
}

if (require.main === module || process.argv[1]?.endsWith('verify-testing-workflow.ts')) {
  runFullWorkflowVerification().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Verification failed:', message);
    process.exit(1);
  });
}
