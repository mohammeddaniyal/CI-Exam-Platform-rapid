import { jsPDF } from 'jspdf';
import { SubmissionEvaluationReport, QuestionEvaluationResult } from '@/types/question';
import { Exam, ExamSubmission } from '@/types/exam';

/**
 * PDF Generator for Code Impact Examination Reports
 * 
 * Strict Standards:
 * - Brand: "Code Impact" only (never "Academy").
 * - Deterministic: all marks from saved submission evaluation.
 * - Clear warning banners if practical grading is pending.
 * - Clean layout, proper pagination, readable typography, no overlapping text.
 */

const PAGE_HEIGHT = 297; // A4 height in mm
const PAGE_WIDTH = 210;  // A4 width in mm
const MARGIN = 15;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

function addHeader(doc: jsPDF, title: string, subtitle: string) {
  // Brand header bar
  doc.setFillColor(37, 99, 235); // #2563EB
  doc.rect(MARGIN, 12, 10, 10, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(17, 24, 39); // #111827
  doc.text('Code', MARGIN + 13, 19.5);
  doc.setTextColor(37, 99, 235);
  doc.text('Impact', MARGIN + 28, 19.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128); // #6B7280
  doc.text('Technical Assessment Report', PAGE_WIDTH - MARGIN, 19.5, { align: 'right' });

  // Divider
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.5);
  doc.line(MARGIN, 25, PAGE_WIDTH - MARGIN, 25);

  // Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(17, 24, 39);
  doc.text(title, MARGIN, 33);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  doc.text(subtitle, MARGIN, 38);
}

function addFooter(doc: jsPDF, pageNum: number, totalPages: number) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(156, 163, 175);
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, PAGE_HEIGHT - 12, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 12);

  doc.text('Code Impact • Official Examination Document', MARGIN, PAGE_HEIGHT - 8);
  doc.text(`Page ${pageNum} of ${totalPages}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 8, { align: 'right' });
}

function checkPageBreak(doc: jsPDF, currentY: number, neededSpace: number): number {
  if (currentY + neededSpace > PAGE_HEIGHT - 20) {
    doc.addPage();
    return 20;
  }
  return currentY;
}

export function generateStudentReportPDF(report: SubmissionEvaluationReport, exam: Exam): Uint8Array {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  let y = 44;

  // Add Header
  addHeader(
    doc,
    'Student Performance Report',
    `Examination: ${exam.title} • Generated: ${new Date().toLocaleDateString()}`
  );

  // Pending Review Warning Banner if practical challenges are not yet marked
  if (report.isPendingReview) {
    doc.setFillColor(254, 243, 199); // amber-100
    doc.setDrawColor(245, 158, 11); // amber-500
    doc.rect(MARGIN, y, CONTENT_WIDTH, 12, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(180, 83, 9); // amber-700
    doc.text('PROVISIONAL RESULT — PENDING INSTRUCTOR PRACTICAL EVALUATION', MARGIN + 4, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(146, 64, 14);
    doc.text('Scores for practical coding questions are awaiting instructor rubric marking. Final result may increase.', MARGIN + 4, y + 9.5);

    y += 16;
  }

  // Student & Exam Meta Table Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(MARGIN, y, CONTENT_WIDTH, 22, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Student Name:', MARGIN + 4, y + 6);
  doc.text('Student Email:', MARGIN + 4, y + 12);
  doc.text('Reference No:', MARGIN + 4, y + 18);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(report.studentName, MARGIN + 28, y + 6);
  doc.text(report.studentEmail || 'N/A', MARGIN + 28, y + 12);
  doc.text(report.studentReference || report.studentId || 'N/A', MARGIN + 28, y + 18);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Total Marks:', MARGIN + 95, y + 6);
  doc.text('Duration:', MARGIN + 95, y + 12);
  doc.text('Pass Mark:', MARGIN + 95, y + 18);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`${report.totalMarks} Points`, MARGIN + 120, y + 6);
  doc.text(`${exam.durationMinutes} Minutes`, MARGIN + 120, y + 12);
  doc.text(`${exam.passingPercentage || 60}%`, MARGIN + 120, y + 18);

  y += 26;

  // Score Highlight Cards
  const cardWidth = (CONTENT_WIDTH - 6) / 3;

  // Card 1: Marks Obtained
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.rect(MARGIN, y, cardWidth, 20, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(37, 99, 235);
  doc.text('MARKS OBTAINED', MARGIN + 4, y + 5.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(30, 64, 175);
  doc.text(`${report.marksObtained} / ${report.totalMarks}`, MARGIN + 4, y + 14);

  // Card 2: Percentage
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(MARGIN + cardWidth + 3, y, cardWidth, 20, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('PERCENTAGE', MARGIN + cardWidth + 7, y + 5.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(`${report.percentage}%`, MARGIN + cardWidth + 7, y + 14);

  // Card 3: Status / Result
  const isPass = report.passed ?? (report.percentage >= (exam.passingPercentage || 60));
  doc.setFillColor(isPass ? 240 : 254, isPass ? 253 : 242, isPass ? 244 : 242);
  doc.setDrawColor(isPass ? 187 : 254, isPass ? 247 : 202, isPass ? 208 : 202);
  doc.rect(MARGIN + (cardWidth + 3) * 2, y, cardWidth, 20, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(isPass ? 22 : 220, isPass ? 101 : 38, isPass ? 52 : 38);
  doc.text('RESULT STATUS', MARGIN + (cardWidth + 3) * 2 + 4, y + 5.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(report.isPendingReview ? 'PROVISIONAL' : isPass ? 'PASSED' : 'NEEDS REVISION', MARGIN + (cardWidth + 3) * 2 + 4, y + 14);

  y += 25;

  // Breakdown summary line
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Questions Summary:  ${report.summary.correctCount} Correct   |   ${report.summary.incorrectCount} Incorrect   |   ${report.summary.unansweredCount} Unanswered   |   ${report.summary.pendingCount} Pending Review`,
    MARGIN,
    y
  );

  y += 7;

  // Section Performance Breakdown (Dynamic Sections)
  if (report.sectionBreakdown && Object.keys(report.sectionBreakdown).length > 0) {
    y = checkPageBreak(doc, y, 16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(17, 24, 39);
    doc.text('Section Performance Breakdown', MARGIN, y);
    y += 4;

    doc.setFillColor(241, 245, 249);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('Section', MARGIN + 3, y + 4.2);
    doc.text('Questions', MARGIN + 100, y + 4.2);
    doc.text('Score', MARGIN + 130, y + 4.2);
    doc.text('Percentage', MARGIN + 155, y + 4.2);
    y += 6;

    for (const sec of Object.values(report.sectionBreakdown)) {
      y = checkPageBreak(doc, y, 7);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 59);
      doc.text(doc.splitTextToSize(sec.title, 90)[0] || sec.title, MARGIN + 3, y + 4.5);
      doc.text(String(sec.questionsCount), MARGIN + 105, y + 4.5);
      doc.text(`${sec.marksObtained} / ${sec.marksAvailable}`, MARGIN + 130, y + 4.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`${sec.percentage}%`, MARGIN + 155, y + 4.5);

      doc.setDrawColor(241, 245, 249);
      doc.setLineWidth(0.3);
      doc.line(MARGIN, y + 6, PAGE_WIDTH - MARGIN, y + 6);
      y += 6;
    }
    y += 4;
  }

  // Topic Performance Section
  y = checkPageBreak(doc, y, 16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text('Topic-wise Performance Breakdown', MARGIN, y);
  y += 4;

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(MARGIN, y, CONTENT_WIDTH, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Topic', MARGIN + 3, y + 4.2);
  doc.text('Domain', MARGIN + 70, y + 4.2);
  doc.text('Questions', MARGIN + 100, y + 4.2);
  doc.text('Score', MARGIN + 130, y + 4.2);
  doc.text('Percentage', MARGIN + 155, y + 4.2);
  y += 6;

  for (const [topic, data] of Object.entries(report.topicBreakdown)) {
    y = checkPageBreak(doc, y, 7);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text(topic, MARGIN + 3, y + 4.5);
    doc.text(data.domain.toUpperCase(), MARGIN + 70, y + 4.5);
    doc.text(String(data.questionsCount), MARGIN + 105, y + 4.5);
    doc.text(`${data.marksObtained} / ${data.marksAvailable}`, MARGIN + 130, y + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.text(`${data.percentage}%`, MARGIN + 155, y + 4.5);

    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, y + 6, PAGE_WIDTH - MARGIN, y + 6);
    y += 6;
  }

  y += 5;

  // Strengths & Weak Areas
  if (report.strengths.length > 0 || report.weakAreas.length > 0) {
    y = checkPageBreak(doc, y, 22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(17, 24, 39);
    doc.text('Diagnostic Insights', MARGIN, y);
    y += 4.5;

    if (report.strengths.length > 0) {
      y = checkPageBreak(doc, y, 6);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(22, 101, 52);
      doc.text('• Strong Areas (>= 80%):', MARGIN + 2, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(report.strengths.join(', '), MARGIN + 38, y);
      y += 5;
    }

    if (report.weakAreas.length > 0) {
      y = checkPageBreak(doc, y, 6);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(185, 28, 28);
      doc.text('• Revision Areas (< 50%):', MARGIN + 2, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(report.weakAreas.join(', '), MARGIN + 38, y);
      y += 5;
    }

    if (report.recommendations.length > 0) {
      y = checkPageBreak(doc, y, 10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text('Recommended Revision Plan:', MARGIN + 2, y);
      y += 4;

      for (const rec of report.recommendations.slice(0, 3)) {
        y = checkPageBreak(doc, y, 6);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(71, 85, 105);
        doc.text(`- ${rec.topic} (${rec.sourceFile}): ${rec.recommendation}`, MARGIN + 4, y);
        y += 4;
      }
    }
  }

  // Question-by-Question Details on next page
  doc.addPage();
  y = 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text('Question-by-Question Evaluation Sheet', MARGIN, y);
  y += 6;

  for (let i = 0; i < report.questionResults.length; i++) {
    const q = report.questionResults[i];

    // Check if new page needed
    y = checkPageBreak(doc, y, 22);

    doc.setFillColor(q.isCorrect ? 240 : q.isPendingReview ? 254 : 254, q.isCorrect ? 253 : q.isPendingReview ? 243 : 242, q.isCorrect ? 244 : q.isPendingReview ? 199 : 242);
    doc.setDrawColor(226, 232, 240);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 18, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`Q${i + 1}. [${q.domain.toUpperCase()}] ${q.topic} - ${q.concept}`, MARGIN + 3, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Type: ${q.type}  |  Grading: ${q.gradingType.toUpperCase()}`, MARGIN + 3, y + 9.5);

    const statusText = q.isPendingReview
      ? 'Pending Review'
      : q.isCorrect
      ? 'Correct (+ ' + q.marksAwarded + ' pts)'
      : q.isPartiallyCorrect
      ? 'Partial (+ ' + q.marksAwarded + ' pts)'
      : 'Incorrect (0 pts)';

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(q.isCorrect ? 22 : q.isPendingReview ? 180 : 185, q.isCorrect ? 101 : q.isPendingReview ? 83 : 28, q.isCorrect ? 52 : q.isPendingReview ? 9 : 28);
    doc.text(statusText, PAGE_WIDTH - MARGIN - 3, y + 5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    const feedbackSnippet = q.evaluationNotes || q.explanation;
    doc.text(doc.splitTextToSize(feedbackSnippet, CONTENT_WIDTH - 6)[0] || '', MARGIN + 3, y + 14.5);

    y += 21;
  }

  // Add Footers to all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    addFooter(doc, p, totalPages);
  }

  return new Uint8Array(doc.output('arraybuffer'));
}

export function generateInstructorReportPDF(
  report: SubmissionEvaluationReport,
  exam: Exam,
  submission: ExamSubmission
): Uint8Array {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  let y = 44;

  // Add Header
  addHeader(
    doc,
    'Instructor Audit & Answer Sheet',
    `Confidential Assessment Record | Exam: ${exam.title} | Candidate: ${submission.studentName}`
  );

  // Candidate Audit Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(MARGIN, y, CONTENT_WIDTH, 26, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Submission ID:', MARGIN + 4, y + 6);
  doc.text('Candidate Name:', MARGIN + 4, y + 12);
  doc.text('Candidate Email:', MARGIN + 4, y + 18);
  doc.text('Student Ref:', MARGIN + 4, y + 24);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(submission.id, MARGIN + 30, y + 6);
  doc.text(submission.studentName, MARGIN + 30, y + 12);
  doc.text(submission.studentEmail || 'None provided', MARGIN + 30, y + 18);
  doc.text(submission.studentReference || submission.studentId || 'None provided', MARGIN + 30, y + 24);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Started At:', MARGIN + 105, y + 6);
  doc.text('Submitted At:', MARGIN + 105, y + 12);
  doc.text('Time Spent:', MARGIN + 105, y + 18);
  doc.text('Evaluation State:', MARGIN + 105, y + 24);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(new Date(submission.startedAt).toLocaleTimeString(), MARGIN + 135, y + 6);
  doc.text(submission.submittedAt ? new Date(submission.submittedAt).toLocaleTimeString() : 'N/A', MARGIN + 135, y + 12);
  doc.text(`${Math.round((submission.timeUsedSeconds || 0) / 60)} minutes`, MARGIN + 135, y + 18);
  doc.text((submission.evaluationStatus || 'evaluated').toUpperCase(), MARGIN + 135, y + 24);

  y += 30;

  // Marks Breakdown: Auto vs Manual
  doc.setFillColor(241, 245, 249);
  doc.rect(MARGIN, y, CONTENT_WIDTH, 14, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Total Score: ${report.marksObtained} / ${report.totalMarks} (${report.percentage}%)   |   Objective (Auto): ${report.autoMarksObtained} pts   |   Practical (Manual): ${report.manualMarksObtained} pts`,
    MARGIN + 4,
    y + 8.5
  );

  y += 18;

  // Complete Question & Answer Audit Sheet
  y = checkPageBreak(doc, y, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text('Complete Question & Answer Audit Sheet', MARGIN, y);
  y += 5;

  for (let i = 0; i < report.questionResults.length; i++) {
    const q = report.questionResults[i];

    y = checkPageBreak(doc, y, 30);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 26, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(`Q${i + 1} (${q.questionId}) [${q.type}] - ${q.topic}: ${q.concept}`, MARGIN + 3, y + 5);

    const markStatus = `${q.marksAwarded} / ${q.marksAvailable} pts`;
    doc.text(markStatus, PAGE_WIDTH - MARGIN - 3, y + 5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Submitted Answer:', MARGIN + 3, y + 10.5);
    doc.text('Canonical Expected:', MARGIN + 3, y + 16);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(q.isCorrect ? 22 : 185, q.isCorrect ? 101 : 28, q.isCorrect ? 52 : 28);
    const submittedStr = typeof q.studentAnswer === 'object' && q.studentAnswer !== null
      ? JSON.stringify(q.studentAnswer)
      : String(q.studentAnswer ?? 'None');
    doc.text(doc.splitTextToSize(submittedStr, CONTENT_WIDTH - 40)[0] || '', MARGIN + 32, y + 10.5);

    doc.setTextColor(15, 23, 42);
    const correctStr = typeof q.correctAnswer === 'object' && q.correctAnswer !== null
      ? JSON.stringify(q.correctAnswer)
      : String(q.correctAnswer);
    doc.text(doc.splitTextToSize(correctStr, CONTENT_WIDTH - 40)[0] || '', MARGIN + 32, y + 16);

    // Practical notes if present
    if (q.type === 'practical') {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      const critText = q.criterionResults?.map(c => `${c.description}: ${c.marksAwarded}/${c.maxMarks}`).join(' | ') || 'Pending grading';
      doc.text(`Rubric Criteria: ${critText}`, MARGIN + 3, y + 22);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(`Notes: ${q.explanation}`, MARGIN + 3, y + 22);
    }

    y += 29;
  }

  // Add Footers to all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    addFooter(doc, p, totalPages);
  }

  return new Uint8Array(doc.output('arraybuffer'));
}
