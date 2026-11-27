import { jsPDF } from 'jspdf';
import fs from 'fs';
import path from 'path';
import { SubmissionEvaluationReport, QuestionEvaluationResult, SectionBreakdownItem } from '@/types/question';
import { Exam, ExamSubmission } from '@/types/exam';

/**
 * PDF Generator for Code Impact Examination Reports
 * 
 * Strict Standards:
 * - Brand: "Code Impact" only (never "Academy").
 * - Authentic Brand Colors: Midnight Navy (#05192F) and Impact Orange (#FF5800).
 * - Official Logo Integration from public/brand/logo.png.
 * - Deterministic: all marks from saved submission evaluation.
 * - Clear warning banners if practical grading is pending.
 * - Complete section-wise statistics separating objective from practical.
 * - Clean layout, proper pagination, readable typography, no overlapping text.
 */

const PAGE_HEIGHT = 297; // A4 height in mm
const PAGE_WIDTH = 210;  // A4 width in mm
const MARGIN = 15;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

export const OFFICIAL_INSTRUCTOR_IDENTITY = {
  name: 'Mohammed Daniyal',
  designation: 'Lead Instructor & Examination Coordinator',
  organization: 'Code Impact',
} as const;

export interface SignatureAsset {
  dataUri: string;
  widthPx: number;
  heightPx: number;
  aspectRatio: number;
}

function readPngDimensions(buffer: Buffer): { width: number; height: number } {
  const isPng =
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  if (!isPng) {
    throw new Error('Official signature file signature.png is not a valid PNG image.');
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width <= 0 || height <= 0) {
    throw new Error('Official signature file signature.png has invalid PNG dimensions.');
  }
  return { width, height };
}

// Cache logo base64 in memory
let cachedLogoBase64: string | null = null;
function getLogoBase64(): string | null {
  if (cachedLogoBase64) return cachedLogoBase64;
  try {
    const logoPath = path.resolve(process.cwd(), 'public/brand/logo.png');
    if (fs.existsSync(logoPath)) {
      const buffer = fs.readFileSync(logoPath);
      cachedLogoBase64 = `data:image/png;base64,${buffer.toString('base64')}`;
      return cachedLogoBase64;
    }
  } catch {
    // Fallback if filesystem read is unavailable
  }
  return null;
}

// Cache official untouched handwritten signature.png asset and its native pixel dimensions
let cachedSignatureAsset: SignatureAsset | null = null;
export function getSignatureAsset(): SignatureAsset | null {
  if (cachedSignatureAsset) return cachedSignatureAsset;
  try {
    const signaturePath = path.resolve(process.cwd(), 'signature.png');
    if (fs.existsSync(signaturePath)) {
      const buffer = fs.readFileSync(signaturePath);
      const { width, height } = readPngDimensions(buffer);
      cachedSignatureAsset = {
        dataUri: `data:image/png;base64,${buffer.toString('base64')}`,
        widthPx: width,
        heightPx: height,
        aspectRatio: width / height,
      };
      return cachedSignatureAsset;
    }
  } catch {
    // Graceful fallback if asset cannot be read in restricted runtime
  }
  return null;
}

function addHeader(doc: jsPDF, title: string, subtitle: string) {
  // Official Brand Logo
  const logoData = getLogoBase64();
  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', MARGIN, 11, 12, 12);
    } catch {
      // Fallback
      doc.setFillColor(5, 25, 47); // #05192F
      doc.rect(MARGIN, 11, 12, 12, 'F');
    }
  } else {
    doc.setFillColor(5, 25, 47); // #05192F
    doc.rect(MARGIN, 11, 12, 12, 'F');
  }

  // Wordmark: "Code Impact"
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(5, 25, 47); // #05192F
  doc.text('Code', MARGIN + 15, 19.5);
  doc.setTextColor(255, 88, 0); // #FF5800
  doc.text('Impact', MARGIN + 30.5, 19.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139); // #64748B
  doc.text('Technical Assessment Report', PAGE_WIDTH - MARGIN, 19.5, { align: 'right' });

  // Divider line
  doc.setDrawColor(226, 232, 240); // #E2E8F0
  doc.setLineWidth(0.5);
  doc.line(MARGIN, 25, PAGE_WIDTH - MARGIN, 25);

  // Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42); // #0F172A
  doc.text(title, MARGIN, 33);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, MARGIN, 38);
}

function addFooter(doc: jsPDF, pageNum: number, totalPages: number, studentRef?: string) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184); // slate-400
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, PAGE_HEIGHT - 12, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 12);

  const refLabel = studentRef ? ` • Ref: ${studentRef}` : '';
  doc.text(`Code Impact • Official Examination Report${refLabel}`, MARGIN, PAGE_HEIGHT - 8);
  doc.text(`Page ${pageNum} of ${totalPages}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 8, { align: 'right' });
}

function checkPageBreak(doc: jsPDF, currentY: number, neededSpace: number): number {
  if (currentY + neededSpace > PAGE_HEIGHT - 20) {
    doc.addPage();
    return 20;
  }
  return currentY;
}

/**
 * Renders the final Authorization Block consistently across all generated PDF reports.
 * Embeds the exact, unmodified signature.png at its native aspect ratio.
 */
function addAuthorizationSection(
  doc: jsPDF,
  currentY: number,
  meta: { studentReference?: string; issuedDate?: string }
): number {
  const blockHeight = 45;
  let y = currentY + 3;
  y = checkPageBreak(doc, y, blockHeight + 2);

  // Outer card background tuned to signature canvas white point so no seam appears in print
  doc.setFillColor(253, 255, 255);
  doc.setDrawColor(226, 232, 240); // #E2E8F0
  doc.setLineWidth(0.4);
  doc.rect(MARGIN, y, CONTENT_WIDTH, blockHeight, 'FD');

  // Subtle Navy accent bar
  doc.setFillColor(5, 25, 47); // #05192F
  doc.rect(MARGIN, y, 2.2, blockHeight, 'F');

  // Section header label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 80, 117); // #005075
  doc.text('Authorized By', MARGIN + 7, y + 6);

  // Render exact untouched signature.png preserving natural proportions (e.g., 1536x1024 -> 3:2)
  const signature = getSignatureAsset();
  const sigMaxHeight = 19; // mm — sized cleanly for clear printed legibility without distortion
  const sigY = y + 7.5;
  const sigX = MARGIN + 7;

  if (signature) {
    const sigWidth = Number((sigMaxHeight * signature.aspectRatio).toFixed(2));
    doc.addImage(
      signature.dataUri,
      'PNG',
      sigX,
      sigY,
      sigWidth,
      sigMaxHeight,
      'official-signature',
      'FAST'
    );
  }

  // Baseline rule beneath the signature
  const ruleY = sigY + sigMaxHeight + 0.5;
  doc.setDrawColor(203, 213, 225); // slate-300
  doc.setLineWidth(0.35);
  doc.line(MARGIN + 7, ruleY, MARGIN + 88, ruleY);

  // Instructor Name immediately below signature
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(5, 25, 47); // #05192F
  doc.text(OFFICIAL_INSTRUCTOR_IDENTITY.name, MARGIN + 7, ruleY + 4.5);

  // Official Designation
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85); // slate-700
  doc.text(OFFICIAL_INSTRUCTOR_IDENTITY.designation, MARGIN + 7, ruleY + 9);

  // Issuing Organization
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 88, 0); // #FF5800
  doc.text(OFFICIAL_INSTRUCTOR_IDENTITY.organization, MARGIN + 7, ruleY + 13.5);

  // Right-aligned official verification metadata (strictly from report facts)
  const rightX = PAGE_WIDTH - MARGIN - 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('ISSUING ORGANIZATION', rightX, y + 10, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(5, 25, 47);
  doc.text(OFFICIAL_INSTRUCTOR_IDENTITY.organization, rightX, y + 15, { align: 'right' });

  if (meta.studentReference) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Candidate Reference', rightX, y + 23, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 80, 117);
    doc.text(meta.studentReference, rightX, y + 27.5, { align: 'right' });
  }

  if (meta.issuedDate) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Issued: ${meta.issuedDate}`, rightX, y + 40.5, { align: 'right' });
  }

  return y + blockHeight;
}

/**
 * Generates the official Student Performance Scorecard PDF.
 * Focused, actionable, concise (3-4 pages), and curriculum-traced.
 */
export function generateStudentReportPDF(report: SubmissionEvaluationReport, exam: Exam): Uint8Array {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  let y = 43;

  // Add Header
  addHeader(
    doc,
    'Student Performance Scorecard',
    `Examination: ${exam.title} • Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`
  );

  // Provisional Warning Banner if practical challenges are pending
  if (report.isPendingReview) {
    doc.setFillColor(254, 243, 199); // amber-100
    doc.setDrawColor(245, 158, 11); // amber-500
    doc.rect(MARGIN, y, CONTENT_WIDTH, 12, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(180, 83, 9); // amber-700
    doc.text('PROVISIONAL RESULT — PENDING INSTRUCTOR PRACTICAL EVALUATION', MARGIN + 4, y + 4.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(146, 64, 14);
    doc.text('Scores for practical coding questions are awaiting instructor rubric grading. Final score may increase upon publication.', MARGIN + 4, y + 9);

    y += 15;
  }

  // Student & Examination Metadata Card
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(MARGIN, y, CONTENT_WIDTH, 22, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Candidate Name:', MARGIN + 4, y + 5.5);
  doc.text('Student Reference:', MARGIN + 4, y + 11);
  doc.text('Examination:', MARGIN + 4, y + 16.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(report.studentName, MARGIN + 32, y + 5.5);
  doc.setTextColor(0, 80, 117); // #005075
  doc.text(report.studentReference || report.studentId || 'N/A', MARGIN + 32, y + 11);
  doc.setTextColor(15, 23, 42);
  const examTitleFit = doc.splitTextToSize(exam.title, 70)[0] || exam.title;
  doc.text(examTitleFit, MARGIN + 32, y + 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Total Marks Available:', MARGIN + 105, y + 5.5);
  doc.text('Allocated Duration:', MARGIN + 105, y + 11);
  doc.text('Passing Threshold:', MARGIN + 105, y + 16.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`${report.totalMarks} Points`, MARGIN + 145, y + 5.5);
  doc.text(`${exam.durationMinutes} Minutes`, MARGIN + 145, y + 11);
  doc.text(`${exam.passingPercentage || 60}%`, MARGIN + 145, y + 16.5);

  y += 26;

  // Score Highlight Cards (3-Column Layout)
  const cardWidth = (CONTENT_WIDTH - 6) / 3;

  // Card 1: Marks Obtained
  doc.setFillColor(255, 243, 236); // #FFF3EC (Brand orange light)
  doc.setDrawColor(255, 216, 194);
  doc.rect(MARGIN, y, cardWidth, 19, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(204, 70, 0); // #CC4600
  doc.text('FINAL MARKS OBTAINED', MARGIN + 4, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(5, 25, 47); // #05192F
  doc.text(`${report.marksObtained} / ${report.totalMarks}`, MARGIN + 4, y + 13.5);

  // Card 2: Percentage
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(MARGIN + cardWidth + 3, y, cardWidth, 19, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('SCORE PERCENTAGE', MARGIN + cardWidth + 7, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 80, 117); // #005075
  doc.text(`${report.percentage}%`, MARGIN + cardWidth + 7, y + 13.5);

  // Card 3: Status / Result
  const isPass = report.passed ?? (report.percentage >= (exam.passingPercentage || 60));
  doc.setFillColor(isPass ? 236 : 254, isPass ? 253 : 242, isPass ? 245 : 242);
  doc.setDrawColor(isPass ? 167 : 254, isPass ? 243 : 202, isPass ? 208 : 202);
  doc.rect(MARGIN + (cardWidth + 3) * 2, y, cardWidth, 19, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(isPass ? 5 : 220, isPass ? 150 : 38, isPass ? 105 : 38);
  doc.text('EXAMINATION STATUS', MARGIN + (cardWidth + 3) * 2 + 4, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  const statusStr = report.isPendingReview ? 'PROVISIONAL' : isPass ? 'PASSED' : 'NEEDS REVISION';
  doc.text(statusStr, MARGIN + (cardWidth + 3) * 2 + 4, y + 13.5);

  y += 24;

  // Global Question Counts Line
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Questions Summary:  ${report.summary.correctCount} Correct   |   ${report.summary.incorrectCount} Incorrect   |   ${report.summary.unansweredCount} Unanswered   |   ${report.summary.pendingCount} Pending Evaluation`,
    MARGIN,
    y
  );
  y += 6;

  // Extract Section Summaries
  const sections: SectionBreakdownItem[] = report.sectionSummaries || (
    report.sectionBreakdown ? Object.values(report.sectionBreakdown).sort((a, b) => a.order - b.order) : []
  );

  const objectiveSections = sections.filter(s => !s.isPractical);
  const practicalSections = sections.filter(s => s.isPractical);

  // Part A: Section-Wise Performance Table (Objective Sections)
  if (objectiveSections.length > 0) {
    y = checkPageBreak(doc, y, 20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(5, 25, 47); // #05192F
    doc.text('Part A: Objective Sections Performance Breakdown', MARGIN, y);
    y += 4;

    // Table Header
    doc.setFillColor(5, 25, 47); // #05192F
    doc.rect(MARGIN, y, CONTENT_WIDTH, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('Section Title', MARGIN + 3, y + 4.2);
    doc.text('Total Qs', MARGIN + 72, y + 4.2, { align: 'center' });
    doc.text('Attempted', MARGIN + 94, y + 4.2, { align: 'center' });
    doc.text('Correct', MARGIN + 114, y + 4.2, { align: 'center' });
    doc.text('Incorrect', MARGIN + 134, y + 4.2, { align: 'center' });
    doc.text('Marks', MARGIN + 158, y + 4.2, { align: 'right' });
    doc.text('Score %', MARGIN + 177, y + 4.2, { align: 'right' });
    y += 6;

    for (let i = 0; i < objectiveSections.length; i++) {
      const sec = objectiveSections[i];
      y = checkPageBreak(doc, y, 7);

      // Alternating row background
      if (i % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(MARGIN, y, CONTENT_WIDTH, 6, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      const titleTruncated = doc.splitTextToSize(sec.title, 64)[0] || sec.title;
      doc.text(titleTruncated, MARGIN + 3, y + 4.2);
      doc.text(String(sec.totalQuestions || sec.questionsCount), MARGIN + 72, y + 4.2, { align: 'center' });
      doc.text(String(sec.attemptedCount ?? (sec.totalQuestions - (sec.unansweredCount || 0))), MARGIN + 94, y + 4.2, { align: 'center' });
      
      doc.setTextColor(22, 101, 52); // green
      doc.text(String(sec.correctCount ?? 0), MARGIN + 114, y + 4.2, { align: 'center' });

      doc.setTextColor(185, 28, 28); // red
      doc.text(String(sec.incorrectCount ?? 0), MARGIN + 134, y + 4.2, { align: 'center' });

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(`${sec.marksObtained} / ${sec.marksAvailable}`, MARGIN + 158, y + 4.2, { align: 'right' });
      
      const pctColor = sec.percentage >= 80 ? [5, 150, 105] : sec.percentage >= 50 ? [0, 80, 117] : [217, 119, 6];
      doc.setTextColor(pctColor[0], pctColor[1], pctColor[2]);
      doc.text(`${sec.percentage}%`, MARGIN + 177, y + 4.2, { align: 'right' });

      doc.setDrawColor(241, 245, 249);
      doc.setLineWidth(0.2);
      doc.line(MARGIN, y + 6, PAGE_WIDTH - MARGIN, y + 6);
      y += 6;
    }
    y += 4;
  }

  // Part B: Practical Coding Section Breakdown
  if (practicalSections.length > 0) {
    y = checkPageBreak(doc, y, 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(5, 25, 47);
    doc.text('Part B: Practical Implementation Section', MARGIN, y);
    y += 4;

    doc.setFillColor(0, 80, 117); // #005075
    doc.rect(MARGIN, y, CONTENT_WIDTH, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('Section Title', MARGIN + 3, y + 4.2);
    doc.text('Challenges', MARGIN + 80, y + 4.2, { align: 'center' });
    doc.text('Submitted', MARGIN + 110, y + 4.2, { align: 'center' });
    doc.text('Marks Awarded', MARGIN + 150, y + 4.2, { align: 'right' });
    doc.text('Score %', MARGIN + 177, y + 4.2, { align: 'right' });
    y += 6;

    for (const sec of practicalSections) {
      y = checkPageBreak(doc, y, 7);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(sec.title, MARGIN + 3, y + 4.2);
      doc.text(String(sec.totalQuestions || sec.questionsCount), MARGIN + 80, y + 4.2, { align: 'center' });
      doc.text(String(sec.attemptedCount ?? (sec.totalQuestions - (sec.unansweredCount || 0))), MARGIN + 110, y + 4.2, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.text(`${sec.marksObtained} / ${sec.marksAvailable}`, MARGIN + 150, y + 4.2, { align: 'right' });
      doc.text(`${sec.percentage}%`, MARGIN + 177, y + 4.2, { align: 'right' });

      doc.setDrawColor(241, 245, 249);
      doc.setLineWidth(0.2);
      doc.line(MARGIN, y + 6, PAGE_WIDTH - MARGIN, y + 6);
      y += 6;
    }
    y += 5;
  }

  // Page 2: Diagnostic Insights & Curriculum Revision Plan
  doc.addPage();
  y = 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(5, 25, 47);
  doc.text('Diagnostic Insights & Curriculum Revision Plan', MARGIN, y);
  y += 6;

  // Strengths & Weak Areas
  if (report.strengths.length > 0 || report.weakAreas.length > 0) {
    if (report.strengths.length > 0) {
      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(187, 247, 208);
      doc.rect(MARGIN, y, CONTENT_WIDTH, 12, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(22, 101, 52);
      doc.text('Key Strengths (Score >= 80%):', MARGIN + 3, y + 4.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      const strText = report.strengths.join(' • ');
      doc.text(doc.splitTextToSize(strText, CONTENT_WIDTH - 6)[0] || strText, MARGIN + 3, y + 9);
      y += 15;
    }

    if (report.weakAreas.length > 0) {
      doc.setFillColor(254, 242, 242);
      doc.setDrawColor(254, 202, 202);
      doc.rect(MARGIN, y, CONTENT_WIDTH, 12, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(185, 28, 28);
      doc.text('Revision Focus Areas (Score < 50%):', MARGIN + 3, y + 4.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      const weakText = report.weakAreas.join(' • ');
      doc.text(doc.splitTextToSize(weakText, CONTENT_WIDTH - 6)[0] || weakText, MARGIN + 3, y + 9);
      y += 15;
    }
  }

  // Topic Performance Table
  if (report.topicBreakdown && Object.keys(report.topicBreakdown).length > 0) {
    y = checkPageBreak(doc, y, 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Topic-Wise Performance Breakdown', MARGIN, y);
    y += 4;

    doc.setFillColor(241, 245, 249);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Curriculum Topic', MARGIN + 3, y + 4.2);
    doc.text('Domain', MARGIN + 75, y + 4.2);
    doc.text('Questions', MARGIN + 105, y + 4.2, { align: 'center' });
    doc.text('Score Obtained', MARGIN + 145, y + 4.2, { align: 'right' });
    doc.text('Percentage', MARGIN + 177, y + 4.2, { align: 'right' });
    y += 6;

    for (const [topic, data] of Object.entries(report.topicBreakdown)) {
      y = checkPageBreak(doc, y, 6.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(topic, MARGIN + 3, y + 4.2);
      doc.text(data.domain.toUpperCase(), MARGIN + 75, y + 4.2);
      doc.text(String(data.questionsCount), MARGIN + 105, y + 4.2, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.text(`${data.marksObtained} / ${data.marksAvailable}`, MARGIN + 145, y + 4.2, { align: 'right' });
      doc.text(`${data.percentage}%`, MARGIN + 177, y + 4.2, { align: 'right' });

      doc.setDrawColor(241, 245, 249);
      doc.setLineWidth(0.2);
      doc.line(MARGIN, y + 6, PAGE_WIDTH - MARGIN, y + 6);
      y += 6;
    }
    y += 5;
  }

  // Recommended Revision Plan linked to notes
  if (report.recommendations && report.recommendations.length > 0) {
    y = checkPageBreak(doc, y, 20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Targeted Syllabus Revision Roadmap', MARGIN, y);
    y += 4;

    for (const rec of report.recommendations) {
      y = checkPageBreak(doc, y, 12);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(MARGIN, y, CONTENT_WIDTH, 11, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(0, 80, 117);
      doc.text(`• ${rec.topic} (Lesson: ${rec.sourceFile})`, MARGIN + 3, y + 4);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(51, 65, 85);
      const recText = doc.splitTextToSize(rec.recommendation, CONTENT_WIDTH - 6)[0] || rec.recommendation;
      doc.text(recText, MARGIN + 3, y + 8);
      y += 13;
    }
  }

  // Page 3: Practical Coding Challenge Evaluation & Feedback
  const practicalResults = report.questionResults.filter(q => q.type === 'practical');
  if (practicalResults.length > 0) {
    doc.addPage();
    y = 20;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(5, 25, 47);
    doc.text('Section 7: Practical Coding Assessment & Rubric Feedback', MARGIN, y);
    y += 6;

    for (let idx = 0; idx < practicalResults.length; idx++) {
      const q = practicalResults[idx];
      y = checkPageBreak(doc, y, 45);

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(MARGIN, y, CONTENT_WIDTH, 8, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`Challenge #${idx + 1}: ${q.topic} — ${q.concept}`, MARGIN + 3, y + 5.5);

      const pScoreText = q.isPendingReview
        ? 'Pending Instructor Review'
        : `${q.marksAwarded} / ${q.marksAvailable} Points`;
      doc.setTextColor(q.isPendingReview ? 180 : 0, q.isPendingReview ? 83 : 80, q.isPendingReview ? 9 : 117);
      doc.text(pScoreText, PAGE_WIDTH - MARGIN - 3, y + 5.5, { align: 'right' });
      y += 10;

      // Rubric criteria list
      if (q.criterionResults && q.criterionResults.length > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(71, 85, 105);
        doc.text('Grading Rubric Criteria:', MARGIN + 3, y);
        y += 4;

        for (const crit of q.criterionResults) {
          y = checkPageBreak(doc, y, 5);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7);
          doc.setTextColor(51, 65, 85);
          doc.text(`- ${crit.description}`, MARGIN + 5, y);
          doc.setFont('helvetica', 'bold');
          doc.text(`${crit.marksAwarded} / ${crit.maxMarks} pts`, PAGE_WIDTH - MARGIN - 5, y, { align: 'right' });
          y += 4.5;
        }
      }

      // Instructor Qualitative Feedback
      if (q.instructorFeedback) {
        y = checkPageBreak(doc, y, 14);
        doc.setFillColor(255, 243, 236); // #FFF3EC
        doc.setDrawColor(255, 216, 194);
        doc.rect(MARGIN, y, CONTENT_WIDTH, 12, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(204, 70, 0); // #CC4600
        doc.text('Instructor Constructive Feedback:', MARGIN + 3, y + 4.5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        const fbLines = doc.splitTextToSize(q.instructorFeedback, CONTENT_WIDTH - 6);
        doc.text(fbLines[0] || '', MARGIN + 3, y + 9);
        y += 15;
      } else {
        y += 3;
      }
    }
  }

  // Final Authorization Block
  const issuedDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  addAuthorizationSection(doc, y, {
    studentReference: report.studentReference || report.studentId,
    issuedDate,
  });

  // Add Footers to all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    addFooter(doc, p, totalPages, report.studentReference || report.studentId);
  }

  return new Uint8Array(doc.output('arraybuffer'));
}

/**
 * Generates the Confidential Instructor Audit Sheet PDF.
 * Exhaustive, detailed, covering every question, student answer, canonical answer, rubric, and internal notes.
 */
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

  let y = 43;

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
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Submission ID:', MARGIN + 4, y + 5.5);
  doc.text('Candidate Name:', MARGIN + 4, y + 11);
  doc.text('Candidate Email:', MARGIN + 4, y + 16.5);
  doc.text('Student Reference:', MARGIN + 4, y + 22);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(submission.id, MARGIN + 32, y + 5.5);
  doc.text(submission.studentName, MARGIN + 32, y + 11);
  doc.text(submission.studentEmail || 'None provided', MARGIN + 32, y + 16.5);
  doc.setTextColor(0, 80, 117);
  doc.text(submission.studentReference || submission.studentId || 'None', MARGIN + 32, y + 22);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Started At:', MARGIN + 105, y + 5.5);
  doc.text('Submitted At:', MARGIN + 105, y + 11);
  doc.text('Time Spent:', MARGIN + 105, y + 16.5);
  doc.text('Lifecycle Status:', MARGIN + 105, y + 22);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(new Date(submission.startedAt).toLocaleTimeString(), MARGIN + 138, y + 5.5);
  doc.text(submission.submittedAt ? new Date(submission.submittedAt).toLocaleTimeString() : 'N/A', MARGIN + 138, y + 11);
  doc.text(`${Math.round((submission.timeUsedSeconds || 0) / 60)} minutes`, MARGIN + 138, y + 16.5);
  doc.setTextColor(submission.evaluationStatus === 'published' ? 22 : 180, submission.evaluationStatus === 'published' ? 101 : 83, submission.evaluationStatus === 'published' ? 52 : 9);
  doc.text((submission.evaluationStatus || 'evaluated').toUpperCase(), MARGIN + 138, y + 22);

  y += 29;

  // Marks Breakdown Box
  doc.setFillColor(5, 25, 47); // #05192F
  doc.rect(MARGIN, y, CONTENT_WIDTH, 12, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text(
    `Total Score: ${report.marksObtained} / ${report.totalMarks} (${report.percentage}%)   |   Auto-Scored: ${report.autoMarksObtained} pts   |   Practical: ${report.manualMarksObtained} pts`,
    MARGIN + 4,
    y + 7.5
  );

  y += 16;

  // Section Breakdown Summary
  const sections: SectionBreakdownItem[] = report.sectionSummaries || (
    report.sectionBreakdown ? Object.values(report.sectionBreakdown).sort((a, b) => a.order - b.order) : []
  );

  if (sections.length > 0) {
    y = checkPageBreak(doc, y, 16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Section Performance Audit Summary', MARGIN, y);
    y += 4;

    doc.setFillColor(241, 245, 249);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Section Title', MARGIN + 3, y + 4.2);
    doc.text('Questions', MARGIN + 85, y + 4.2, { align: 'center' });
    doc.text('Attempted', MARGIN + 115, y + 4.2, { align: 'center' });
    doc.text('Score Awarded', MARGIN + 150, y + 4.2, { align: 'right' });
    doc.text('Percentage', MARGIN + 177, y + 4.2, { align: 'right' });
    y += 6;

    for (const sec of sections) {
      y = checkPageBreak(doc, y, 6.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(sec.title, MARGIN + 3, y + 4.2);
      doc.text(String(sec.totalQuestions || sec.questionsCount), MARGIN + 85, y + 4.2, { align: 'center' });
      doc.text(String(sec.attemptedCount ?? (sec.totalQuestions - (sec.unansweredCount || 0))), MARGIN + 115, y + 4.2, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.text(`${sec.marksObtained} / ${sec.marksAvailable}`, MARGIN + 150, y + 4.2, { align: 'right' });
      doc.text(`${sec.percentage}%`, MARGIN + 177, y + 4.2, { align: 'right' });

      doc.setDrawColor(241, 245, 249);
      doc.setLineWidth(0.2);
      doc.line(MARGIN, y + 6, PAGE_WIDTH - MARGIN, y + 6);
      y += 6;
    }
    y += 5;
  }

  // Complete Question & Answer Audit Sheet
  y = checkPageBreak(doc, y, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Complete Question & Answer Audit Sheet (${report.questionResults.length} Items)`, MARGIN, y);
  y += 5;

  for (let i = 0; i < report.questionResults.length; i++) {
    const q = report.questionResults[i];

    y = checkPageBreak(doc, y, 28);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 25, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`Q${i + 1} (${q.questionId}) [${q.type}] - ${q.topic}: ${q.concept}`, MARGIN + 3, y + 4.5);

    const markStatus = `${q.marksAwarded} / ${q.marksAvailable} pts`;
    doc.setTextColor(q.isCorrect ? 22 : q.isPendingReview ? 180 : 185, q.isCorrect ? 101 : q.isPendingReview ? 83 : 28, q.isCorrect ? 52 : q.isPendingReview ? 9 : 28);
    doc.text(markStatus, PAGE_WIDTH - MARGIN - 3, y + 4.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text('Submitted Answer:', MARGIN + 3, y + 9.5);
    doc.text('Canonical Expected:', MARGIN + 3, y + 15);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(q.isCorrect ? 22 : 185, q.isCorrect ? 101 : 28, q.isCorrect ? 52 : 28);
    const submittedStr = typeof q.studentAnswer === 'object' && q.studentAnswer !== null
      ? JSON.stringify(q.studentAnswer)
      : String(q.studentAnswer ?? 'None (Unanswered)');
    doc.text(doc.splitTextToSize(submittedStr, CONTENT_WIDTH - 38)[0] || '', MARGIN + 32, y + 9.5);

    doc.setTextColor(15, 23, 42);
    const correctStr = typeof q.correctAnswer === 'object' && q.correctAnswer !== null
      ? JSON.stringify(q.correctAnswer)
      : String(q.correctAnswer);
    doc.text(doc.splitTextToSize(correctStr, CONTENT_WIDTH - 38)[0] || '', MARGIN + 32, y + 15);

    if (q.type === 'practical') {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(71, 85, 105);
      const critText = q.criterionResults?.map(c => `${c.description}: ${c.marksAwarded}/${c.maxMarks}`).join(' | ') || 'Pending grading';
      doc.text(`Rubric Criteria: ${critText}`, MARGIN + 3, y + 21);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`Notes: ${q.explanation}`, MARGIN + 3, y + 21);
    }

    y += 28;
  }

  // Final Authorization Block (consistent instructor identity across all reports)
  const auditIssuedDate = new Date(submission.publishedAt || submission.submittedAt || Date.now()).toLocaleDateString(
    'en-US',
    { year: 'numeric', month: 'short', day: 'numeric' }
  );
  addAuthorizationSection(doc, y, {
    studentReference: submission.studentReference || submission.studentId,
    issuedDate: auditIssuedDate,
  });

  // Add Footers to all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    addFooter(doc, p, totalPages, submission.studentReference || submission.studentId);
  }

  return new Uint8Array(doc.output('arraybuffer'));
}
