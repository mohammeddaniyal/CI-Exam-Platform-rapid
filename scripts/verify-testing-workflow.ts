import { ExamRepository } from '../src/lib/data/exam-repository';
import { verifyAccessCode } from '../src/lib/security/credentials';
import { generateStudentReportPDF, generateInstructorReportPDF } from '../src/lib/pdf/report-generator';
import fs from 'fs';
import path from 'path';

export function runFullWorkflowVerification() {
  console.log('========================================================================================');
  console.log('🧪 VERIFYING INSTRUCTOR GRADING & STUDENT RESULT REVIEW WORKFLOWS');
  console.log('========================================================================================\n');

  // Load local credentials
  const credsPath = path.resolve(process.cwd(), '.test-credentials.json');
  if (!fs.existsSync(credsPath)) {
    throw new Error('Missing .test-credentials.json. Run "npm run db:seed:test" first.');
  }

  const credentials: Array<any> = JSON.parse(fs.readFileSync(credsPath, 'utf-8'));
  console.log(`✓ Loaded ${credentials.length} test credentials records from .test-credentials.json`);

  // 1. Verify list of submissions
  const allSubmissions = ExamRepository.listAllSubmissions();
  if (allSubmissions.length !== 10) {
    throw new Error(`Expected 10 submissions in repository, found ${allSubmissions.length}`);
  }
  console.log(`✓ Repository contains exactly 10 submissions`);

  // Verify status distribution
  const awaiting = allSubmissions.filter(s => s.evaluationStatus === 'needs_manual_review' && Object.keys(s.practicalGrades || {}).length === 0);
  const partial = allSubmissions.filter(s => s.evaluationStatus === 'needs_manual_review' && Object.keys(s.practicalGrades || {}).length > 0);
  const finalized = allSubmissions.filter(s => s.evaluationStatus === 'ready_to_publish');
  const published = allSubmissions.filter(s => s.evaluationStatus === 'published');

  console.log(`✓ Scenario A (Awaiting Practical Evaluation): ${awaiting.length} submissions (Expected: 3)`);
  console.log(`✓ Scenario B (Partially Graded Draft): ${partial.length} submissions (Expected: 2)`);
  console.log(`✓ Scenario C (Fully Graded, Unpublished): ${finalized.length} submissions (Expected: 2)`);
  console.log(`✓ Scenario D (Published Results): ${published.length} submissions (Expected: 3)`);

  if (awaiting.length !== 3 || partial.length !== 2 || finalized.length !== 2 || published.length !== 3) {
    throw new Error('Scenario counts do not match expected distribution!');
  }

  // 2. Test Instructor Live Grading Workflow (Step 1-15) on Scenario A student (Aarav Sharma)
  console.log('\n--- Testing Instructor Live Grading on Scenario A (Aarav Sharma) ---');
  const aaravCred = credentials.find(c => c.studentName === 'Aarav Sharma');
  const aaravSub = ExamRepository.getSubmission(aaravCred.submissionId)!;

  console.log(`Candidate: ${aaravSub.studentName} (${aaravSub.studentReference})`);
  console.log(`Initial Status: ${aaravSub.evaluationStatus}, Auto Marks: ${aaravSub.autoMarksObtained} pts`);

  // Grade practical 1: save draft
  ExamRepository.gradePracticalQuestion(
    aaravSub.id,
    'HTML-D04-S01-001',
    { 'crit-1': 1, 'crit-2': 1, 'crit-3': 1, 'crit-4': 1, 'crit-5': 1 },
    'Live Test: Semantic form verified by instructor.'
  );

  // Reload submission to test draft persistence
  const aaravReloaded1 = ExamRepository.getSubmission(aaravSub.id)!;
  if (!aaravReloaded1.practicalGrades?.['HTML-D04-S01-001'] || aaravReloaded1.practicalGrades['HTML-D04-S01-001'].marksAwarded !== 5) {
    throw new Error('Draft practical grade 1 failed to persist upon reload!');
  }
  console.log('✓ Task 1 draft saved and verified upon reload (5/5 pts)');

  // Grade practical 2: save draft
  ExamRepository.gradePracticalQuestion(
    aaravSub.id,
    'CSS-D12-S02-001',
    { 'crit-1': 2, 'crit-2': 2, 'crit-3': 1 },
    'Live Test: Grid layout verified.'
  );
  console.log('✓ Task 2 draft saved (5/5 pts)');

  // Attempt to finalize while practical 3 is unreviewed (must throw)
  let threwUnreviewed = false;
  try {
    ExamRepository.finalizeGrading(aaravSub.id);
  } catch (err: any) {
    threwUnreviewed = true;
    console.log(`✓ Finalization correctly blocked while practical questions remain unreviewed: "${err.message}"`);
  }
  if (!threwUnreviewed) {
    throw new Error('Finalization should have failed because practical 3 was unreviewed!');
  }

  // Grade practical 3
  ExamRepository.gradePracticalQuestion(
    aaravSub.id,
    'CSS-D09-S01-001',
    { 'crit-1': 1, 'crit-2': 2, 'crit-3': 1, 'crit-4': 1 },
    'Live Test: Flexbox navigation verified.'
  );
  console.log('✓ Task 3 draft saved (5/5 pts)');

  // Finalize grading
  const aaravFinalized = ExamRepository.finalizeGrading(aaravSub.id);
  if (aaravFinalized.evaluationStatus !== 'ready_to_publish' || aaravFinalized.isPendingReview !== false) {
    throw new Error('Finalize grading failed to transition to ready_to_publish!');
  }
  console.log('✓ Finalize grading succeeded -> Status: ready_to_publish');

  // Publish result
  const aaravPublished = ExamRepository.publishResult(aaravSub.id);
  if (aaravPublished.evaluationStatus !== 'published' || !aaravPublished.publishedAt) {
    throw new Error('Publish result failed to transition to published!');
  }
  console.log(`✓ Publish result succeeded -> Status: published (v${aaravPublished.resultVersion})`);

  // Test Reopen
  const aaravReopened = ExamRepository.reopenResult(aaravSub.id, 'Recalibrate styling mark');
  if (aaravReopened.evaluationStatus !== 'under_review' || aaravReopened.resultVersion !== 2) {
    throw new Error('Reopen result failed to increment version or set under_review!');
  }
  console.log(`✓ Reopen result succeeded -> Status: under_review (v${aaravReopened.resultVersion})`);

  // Re-finalize
  ExamRepository.finalizeGrading(aaravSub.id);
  console.log('✓ Re-finalized after review');

  // 3. Test Student Result Verification on Scenario D student (Ananya Mishra)
  console.log('\n--- Testing Student Result Access Portal on Scenario D (Ananya Mishra) ---');
  const ananyaCred = credentials.find(c => c.studentName === 'Ananya Mishra');
  const ananyaSub = ExamRepository.getSubmission(ananyaCred.submissionId)!;

  // Test valid access code verification
  const isAuthValid = verifyAccessCode(ananyaCred.accessCode, ananyaSub.accessCodeHash!, ananyaSub.accessCodeSalt!);
  if (!isAuthValid) {
    throw new Error('Access code verification failed for valid credentials!');
  }
  console.log(`✓ Authentication succeeded for Student Reference: ${ananyaCred.studentReference}`);

  // Test invalid access code rejection
  const isWrongCodeRejected = !verifyAccessCode('INVALID-CODE', ananyaSub.accessCodeHash!, ananyaSub.accessCodeSalt!);
  if (!isWrongCodeRejected) {
    throw new Error('Wrong access code was not rejected!');
  }
  console.log('✓ Invalid access code correctly rejected');

  // Verify published report details
  const ananyaReport = ExamRepository.getEvaluationReport(ananyaSub.id);
  if (ananyaReport.percentage < 90 || !ananyaReport.passed) {
    throw new Error('Ananya score calculation mismatch!');
  }
  console.log(`✓ Ananya scorecard: ${ananyaReport.marksObtained}/${ananyaReport.totalMarks} (${ananyaReport.percentage}%) - PASSED`);
  console.log(`✓ Section breakdown generated across ${Object.keys(ananyaReport.sectionBreakdown || {}).length} sections`);

  // 4. Test PDF Generation
  console.log('\n--- Validating PDF Report Generation ---');
  const exam = ExamRepository.getExam('exam-html-css-foundations')!;
  const studentPdf = generateStudentReportPDF(ananyaReport, exam);
  const instructorPdf = generateInstructorReportPDF(ananyaReport, exam, ananyaSub);

  const studentPdfHeader = String.fromCharCode(...studentPdf.slice(0, 5));
  const instructorPdfHeader = String.fromCharCode(...instructorPdf.slice(0, 5));

  if (studentPdfHeader !== '%PDF-' || instructorPdfHeader !== '%PDF-') {
    throw new Error('Generated PDF byte buffer missing %PDF- magic bytes!');
  }

  console.log(`✓ Student PDF generated successfully (${studentPdf.length} bytes, header: ${studentPdfHeader})`);
  console.log(`✓ Instructor Audit PDF generated successfully (${instructorPdf.length} bytes, header: ${instructorPdfHeader})`);

  console.log('\n========================================================================================');
  console.log('🎯 ALL WORKFLOW VERIFICATIONS PASSED WITH ZERO ERRORS');
  console.log('========================================================================================\n');
}

// Direct execution from CLI
if (require.main === module || process.argv[1]?.endsWith('verify-testing-workflow.ts')) {
  try {
    runFullWorkflowVerification();
  } catch (err: any) {
    console.error('❌ Verification failed:', err.message);
    process.exit(1);
  }
}
