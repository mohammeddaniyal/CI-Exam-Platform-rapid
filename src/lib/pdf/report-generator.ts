import { jsPDF } from 'jspdf';
import fs from 'fs';
import path from 'path';
import { SubmissionEvaluationReport, QuestionEvaluationResult, SectionBreakdownItem } from '@/types/question';
import { Exam, ExamSubmission } from '@/types/exam';
import { buildStudentReportDiagnostics, CurriculumTopicGroup } from '@/lib/pdf/student-report-diagnostics';

export interface ReportInstructorContext {
  instructorId?: string | null;
  displayName?: string | null;
  designation?: string | null;
  organization?: string | null;
  /** When true, the conducting instructor could not be verified safely; suppress personal signature images. */
  unresolved?: boolean;
}

export interface StudentReportRenderOptions {
  examDate?: string;
  issuedDate?: string;
  instructor?: ReportInstructorContext;
}

export interface InstructorReportRenderOptions {
  instructor?: ReportInstructorContext;
}

/**
 * PDF Generator for Code Impact Examination Reports
 * 
 * Strict Standards:
 * - Brand: "Code Impact" only (never "Academy").
 * - Authentic Brand Colors: Midnight Navy (#05192F) and Impact Orange (#FF5800).
 * Official Brand Integration from public/images/brand/logo-text.jpeg / public/brand/logo-wordmark-navy.png.
 * - Deterministic: all marks from saved submission evaluation.
 * - Clear warning banners if practical grading is pending.
 * - Complete section-wise statistics separating objective from practical.
 * - Clean layout, proper pagination, readable typography, no overlapping text.
 */

const PAGE_HEIGHT = 297; // A4 height in mm
const PAGE_WIDTH = 210;  // A4 width in mm
const MARGIN = 15;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const RADIUS_MAJOR = 1.8;   // ~5.1 pt for major cards & panels
const RADIUS_SUPPORT = 1.2; // ~3.4 pt for smaller supporting panels

export const OFFICIAL_INSTRUCTOR_IDENTITY = {
  name: 'Mohammed Daniyal',
  designation: 'Lead Instructor & Examination Coordinator',
  organization: 'Code Impact',
} as const;

export const INSTRUCTOR_SIGNATURE_REGISTRY = {
  'inst-daniyal': {
    instructorId: 'inst-daniyal',
    name: 'Mohammed Daniyal',
    designation: 'Lead Instructor & Examination Coordinator',
    organization: 'Code Impact',
    signatureRelativePath: 'public/images/signatures/sign-daniyal.png',
  },
  'inst-sachin': {
    instructorId: 'inst-sachin',
    name: 'Sachin Sharma',
    designation: 'Instructor & Examination Coordinator',
    organization: 'Code Impact',
    signatureRelativePath: 'public/images/signatures/sign-sachin.png',
  },
} as const;

export interface SignatureAsset {
  dataUri: string;
  widthPx: number;
  heightPx: number;
  aspectRatio: number;
}

function readPngDimensions(buffer: Buffer, assetLabel = 'signature PNG'): { width: number; height: number } {
  const isPng =
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  if (!isPng) {
    throw new Error(`Official signature file ${assetLabel} is not a valid PNG image.`);
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width <= 0 || height <= 0) {
    throw new Error(`Official signature file ${assetLabel} has invalid PNG dimensions.`);
  }
  return { width, height };
}

// Cache wordmark PNG metadata in memory
export interface BrandWordmarkAsset {
  dataUri: string;
  format: 'PNG' | 'JPEG';
  widthPx: number;
  heightPx: number;
  aspectRatio: number;
}

let cachedWordmarkAsset: BrandWordmarkAsset | null = null;
export function getOfficialWordmarkAsset(): BrandWordmarkAsset | null {
  if (cachedWordmarkAsset) return cachedWordmarkAsset;
  try {
    const derivedPngPath = path.resolve(process.cwd(), 'public/brand/logo-wordmark-navy.png');
    if (fs.existsSync(derivedPngPath)) {
      const buffer = fs.readFileSync(derivedPngPath);
      const isPng =
        buffer.length >= 24 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47;
      if (isPng) {
        const widthPx = buffer.readUInt32BE(16);
        const heightPx = buffer.readUInt32BE(20);
        if (widthPx > 0 && heightPx > 0) {
          cachedWordmarkAsset = {
            dataUri: `data:image/png;base64,${buffer.toString('base64')}`,
            format: 'PNG',
            widthPx,
            heightPx,
            aspectRatio: widthPx / heightPx,
          };
          return cachedWordmarkAsset;
        }
      }
    }
  } catch {
    // Fallback below if PNG unavailable
  }
  return null;
}

function resolveKnownInstructorKey(
  instructor?: ReportInstructorContext
): keyof typeof INSTRUCTOR_SIGNATURE_REGISTRY | null {
  if (!instructor) {
    // Legacy session-less V1 exams (pre-session HTML/CSS assessments) default to Lead Instructor
    return 'inst-daniyal';
  }
  if (instructor.unresolved) {
    return null;
  }

  const normalizedId = (instructor.instructorId || '').trim().toLowerCase();
  if (normalizedId === 'inst-daniyal' || normalizedId === 'auth-inst-daniyal') {
    return 'inst-daniyal';
  }
  if (normalizedId === 'inst-sachin' || normalizedId === 'auth-inst-sachin') {
    return 'inst-sachin';
  }
  if (normalizedId.length > 0) {
    // Explicit unknown/unmapped instructor ID (e.g. demo or unrecognized coordinator) must not display another instructor's signature
    return null;
  }

  const normalizedName = (instructor.displayName || '').trim().toLowerCase();
  if (normalizedName.includes('daniyal')) {
    return 'inst-daniyal';
  }
  if (normalizedName.includes('sachin')) {
    return 'inst-sachin';
  }
  return null;
}

/**
 * Reads the instructor-specific signature PNG freshly from public/images/signatures/
 * at PDF generation time without stale memory caching.
 */
export function getSignatureAsset(
  instructor?: string | ReportInstructorContext
): SignatureAsset | null {
  const ctx: ReportInstructorContext | undefined =
    typeof instructor === 'string' ? { instructorId: instructor } : instructor;
  const knownKey = resolveKnownInstructorKey(ctx);
  if (!knownKey) return null;

  const relPath = INSTRUCTOR_SIGNATURE_REGISTRY[knownKey].signatureRelativePath;
  try {
    const signaturePath = path.resolve(process.cwd(), relPath);
    if (fs.existsSync(signaturePath)) {
      const buffer = fs.readFileSync(signaturePath);
      const { width, height } = readPngDimensions(buffer, relPath);
      return {
        dataUri: `data:image/png;base64,${buffer.toString('base64')}`,
        widthPx: width,
        heightPx: height,
        aspectRatio: width / height,
      };
    }
  } catch {
    // Graceful fallback if asset cannot be read in restricted runtime
  }
  return null;
}

function resolveAuthorizationIdentity(instructor?: ReportInstructorContext): {
  name: string;
  designation: string;
  organization: string;
  signature: SignatureAsset | null;
} {
  const knownKey = resolveKnownInstructorKey(instructor);
  if (knownKey) {
    const entry = INSTRUCTOR_SIGNATURE_REGISTRY[knownKey];
    return {
      name: instructor?.displayName?.trim() || entry.name,
      designation: instructor?.designation?.trim() || entry.designation,
      organization: instructor?.organization?.trim() || entry.organization,
      signature: getSignatureAsset({ instructorId: entry.instructorId }),
    };
  }

  return {
    name: instructor?.displayName?.trim() || 'Code Impact Examination Board',
    designation: instructor?.designation?.trim() || 'Authorized Examination Coordinator',
    organization: instructor?.organization?.trim() || OFFICIAL_INSTRUCTOR_IDENTITY.organization,
    signature: null,
  };
}

function addHeader(doc: jsPDF, title: string, subtitle: string): number {
  // Full-width Midnight Navy institutional band matching public/images/brand/logo-text.jpeg (#0A1A2B)
  const bannerHeight = 21.5;
  doc.setFillColor(10, 26, 43); // #0A1A2B
  doc.rect(0, 0, PAGE_WIDTH, bannerHeight, 'F');

  // Impact Orange (#FF5800) lower accent rule
  doc.setFillColor(255, 88, 0);
  doc.rect(0, bannerHeight, PAGE_WIDTH, 1.1, 'F');

  // Official Brand Wordmark (preserving exact natural aspect ratio, zero distortion)
  const wordmark = getOfficialWordmarkAsset();
  if (wordmark) {
    try {
      const imgHeight = 7.6; // mm
      const imgWidth = Number((imgHeight * wordmark.aspectRatio).toFixed(2));
      const imgY = Number(((bannerHeight - imgHeight) / 2).toFixed(2));
      doc.addImage(wordmark.dataUri, wordmark.format, MARGIN, imgY, imgWidth, imgHeight, undefined, 'NONE');
    } catch {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(255, 255, 255);
      doc.text('CODE IMPACT', MARGIN, 13);
    }
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text('CODE IMPACT', MARGIN, 13);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225); // #CBD5E1
  doc.text('Official Examination Assessment', PAGE_WIDTH - MARGIN, 12.2, { align: 'right' });

  // Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42); // #0F172A
  doc.text(title, MARGIN, 29.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const subtitleLines = doc.splitTextToSize(subtitle, CONTENT_WIDTH);
  let subY = 34.5;
  for (const line of subtitleLines) {
    doc.text(line, MARGIN, subY);
    subY += 3.8;
  }
  return subY + 1.5;
}

function formatReportDate(isoDate?: string): string {
  const parsed = isoDate ? new Date(isoDate) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return safeDate.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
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
 * Embeds the conducting instructor's unmodified signature PNG at its native aspect ratio.
 */
function addAuthorizationSection(
  doc: jsPDF,
  currentY: number,
  meta: { studentReference?: string; issuedDate?: string; instructor?: ReportInstructorContext }
): number {
  const blockHeight = 45;
  let y = currentY + 3;
  y = checkPageBreak(doc, y, blockHeight + 2);

  // Outer card background tuned to signature canvas white point so no seam appears in print
  doc.setFillColor(253, 255, 255);
  doc.setDrawColor(226, 232, 240); // #E2E8F0
  doc.setLineWidth(0.4);
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, blockHeight, RADIUS_MAJOR, RADIUS_MAJOR, 'FD');

  // Inset Navy accent pill bar clipped cleanly within rounded corners
  doc.setFillColor(5, 25, 47); // #05192F
  doc.roundedRect(MARGIN + 2.2, y + 3, 1.2, blockHeight - 6, 0.6, 0.6, 'F');

  // Section header label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 80, 117); // #005075
  doc.text('Authorized By', MARGIN + 7, y + 6);

  // Render exact untouched instructor signature PNG preserving natural proportions at generation time
  const resolvedAuth = resolveAuthorizationIdentity(meta.instructor);
  const signature = resolvedAuth.signature;
  const sigBoxHeight = 19; // mm — fixed vertical slot preserving block layout consistency
  const sigMaxWidth = 72; // mm — cleanly within the 81mm signature line
  const sigY = y + 7.5;
  const sigX = MARGIN + 7;

  if (signature) {
    let sigHeight = sigBoxHeight;
    let sigWidth = Number((sigHeight * signature.aspectRatio).toFixed(2));
    if (sigWidth > sigMaxWidth) {
      sigWidth = sigMaxWidth;
      sigHeight = Number((sigWidth / signature.aspectRatio).toFixed(2));
    }
    const centeredSigY = sigY + (sigBoxHeight - sigHeight) / 2;
    doc.addImage(
      signature.dataUri,
      'PNG',
      sigX,
      centeredSigY,
      sigWidth,
      sigHeight,
      undefined,
      'FAST'
    );
  }

  // Baseline rule beneath the signature
  const ruleY = sigY + sigBoxHeight + 0.5;
  doc.setDrawColor(203, 213, 225); // slate-300
  doc.setLineWidth(0.35);
  doc.line(MARGIN + 7, ruleY, MARGIN + 88, ruleY);

  // Instructor Name immediately below signature
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(5, 25, 47); // #05192F
  doc.text(resolvedAuth.name, MARGIN + 7, ruleY + 4.5);

  // Official Designation
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85); // slate-700
  doc.text(resolvedAuth.designation, MARGIN + 7, ruleY + 9);

  // Issuing Organization
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 88, 0); // #FF5800
  doc.text(resolvedAuth.organization, MARGIN + 7, ruleY + 13.5);

  // Right-aligned official verification metadata (strictly from report facts)
  const rightX = PAGE_WIDTH - MARGIN - 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('ISSUING ORGANIZATION', rightX, y + 10, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(5, 25, 47);
  doc.text(resolvedAuth.organization, rightX, y + 15, { align: 'right' });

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
 * Generates the official Student Examination Report PDF.
 * Clean, structured 3-page layout for students, parents, and instructors:
 * - Page 1: Result Summary, Overall & Part A/B Scores, Objective & Practical Section Breakdowns
 * - Page 2: Strengths, Areas to Improve, Grouped Curriculum Topics, and Concrete Revision Next Steps
 * - Page 3: Practical Coding Challenges (Full Wrapped Criteria & Feedback) and Official Authorization
 */
export function generateStudentReportPDF(
  report: SubmissionEvaluationReport,
  exam: Exam,
  options?: StudentReportRenderOptions
): Uint8Array {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const issuedDateStr = formatReportDate(options?.issuedDate);
  const examDateStr = formatReportDate(options?.examDate || options?.issuedDate);
  const passingThreshold = exam.passingPercentage ?? 60;
  const passingMarks = Math.ceil((report.totalMarks * passingThreshold) / 100);

  const objectiveQuestions = report.questionResults.filter(
    (q) => q.type !== 'practical' && q.type !== 'descriptive'
  );
  const practicalQuestions = report.questionResults.filter((q) => q.type === 'practical');
  const descriptiveQuestions = report.questionResults.filter((q) => q.type === 'descriptive');
  const manualQuestions = [...practicalQuestions, ...descriptiveQuestions];
  const hasDescriptiveOnly = descriptiveQuestions.length > 0 && practicalQuestions.length === 0;

  const objSummary = report.summary.objective ?? {
    totalQuestions: objectiveQuestions.length,
    attemptedCount: objectiveQuestions.filter((q) => q.studentAnswer !== null && q.studentAnswer !== undefined).length,
    correctCount: objectiveQuestions.filter((q) => q.isCorrect).length,
    partiallyCorrectCount: objectiveQuestions.filter((q) => !q.isCorrect && q.isPartiallyCorrect).length,
    incorrectCount: objectiveQuestions.filter(
      (q) => !q.isCorrect && !q.isPartiallyCorrect && q.studentAnswer !== null && q.studentAnswer !== undefined
    ).length,
    unansweredCount: objectiveQuestions.filter((q) => q.studentAnswer === null || q.studentAnswer === undefined).length,
    marksObtained: Math.round(objectiveQuestions.reduce((sum, q) => sum + q.marksAwarded, 0) * 100) / 100,
    marksAvailable: Math.round(objectiveQuestions.reduce((sum, q) => sum + q.marksAvailable, 0) * 100) / 100,
  };

  const pracSummary = hasDescriptiveOnly
    ? {
        totalChallenges: descriptiveQuestions.length,
        submittedCount: report.summary.descriptive?.submittedCount ?? descriptiveQuestions.filter((q) => q.studentAnswer !== null && q.studentAnswer !== undefined).length,
        unattemptedCount: report.summary.descriptive?.unattemptedCount ?? descriptiveQuestions.filter((q) => q.studentAnswer === null || q.studentAnswer === undefined).length,
        gradedCount: report.summary.descriptive?.gradedCount ?? descriptiveQuestions.filter((q) => !q.isPendingReview).length,
        pendingCount: report.summary.descriptive?.pendingCount ?? descriptiveQuestions.filter((q) => q.isPendingReview).length,
        fullMarksCount: report.summary.descriptive?.fullMarksCount ?? descriptiveQuestions.filter((q) => !q.isPendingReview && q.isCorrect).length,
        partialMarksCount: report.summary.descriptive?.partialMarksCount ?? descriptiveQuestions.filter((q) => !q.isPendingReview && !q.isCorrect && q.isPartiallyCorrect).length,
        zeroMarksCount: report.summary.descriptive?.zeroMarksCount ?? descriptiveQuestions.filter((q) => !q.isPendingReview && q.marksAwarded === 0).length,
        marksObtained:
          report.summary.descriptive?.marksObtained ??
          Math.round(descriptiveQuestions.reduce((sum, q) => sum + (q.isPendingReview ? 0 : q.marksAwarded), 0) * 100) / 100,
        marksAvailable:
          report.summary.descriptive?.marksAvailable ??
          Math.round(descriptiveQuestions.reduce((sum, q) => sum + q.marksAvailable, 0) * 100) / 100,
      }
    : report.summary.practical ?? {
        totalChallenges: practicalQuestions.length,
        submittedCount: practicalQuestions.filter((q) => q.studentAnswer !== null && q.studentAnswer !== undefined).length,
        unattemptedCount: practicalQuestions.filter((q) => q.studentAnswer === null || q.studentAnswer === undefined).length,
        gradedCount: practicalQuestions.filter((q) => !q.isPendingReview).length,
        pendingCount: practicalQuestions.filter((q) => q.isPendingReview).length,
        fullMarksCount: practicalQuestions.filter((q) => !q.isPendingReview && q.isCorrect).length,
        partialMarksCount: practicalQuestions.filter((q) => !q.isPendingReview && !q.isCorrect && q.isPartiallyCorrect).length,
        zeroMarksCount: practicalQuestions.filter((q) => !q.isPendingReview && q.marksAwarded === 0).length,
        marksObtained:
          Math.round(practicalQuestions.reduce((sum, q) => sum + (q.isPendingReview ? 0 : q.marksAwarded), 0) * 100) / 100,
        marksAvailable: Math.round(practicalQuestions.reduce((sum, q) => sum + q.marksAvailable, 0) * 100) / 100,
      };

  const objPct =
    objSummary.marksAvailable > 0
      ? Math.round((objSummary.marksObtained / objSummary.marksAvailable) * 1000) / 10
      : 0;
  const pracPct =
    pracSummary.marksAvailable > 0
      ? Math.round((pracSummary.marksObtained / pracSummary.marksAvailable) * 1000) / 10
      : 0;

  const diagnostics = buildStudentReportDiagnostics(report, exam);

  // =========================================================================
  // PAGE 1 — YOUR EXAMINATION RESULT
  // =========================================================================
  let y = addHeader(
    doc,
    'Official Student Examination Report',
    `${exam.title}  •  Issued: ${issuedDateStr}`
  );

  // Provisional Warning Banner (only shown while manual grading is incomplete)
  if (report.isPendingReview) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    const pendingNote = doc.splitTextToSize(
      hasDescriptiveOnly
        ? 'Your objective questions are graded below. Your descriptive written report is awaiting instructor rubric review—final total and pass status will be published once review is complete.'
        : 'Your objective questions are graded below. Practical coding tasks are awaiting instructor rubric review—final total and pass status will be published once review is complete.',
      CONTENT_WIDTH - 8
    );
    const bannerHeight = 6.5 + pendingNote.length * 3.5 + 1.5;

    doc.setFillColor(255, 251, 235); // amber-50
    doc.setDrawColor(245, 158, 11);  // amber-500
    doc.setLineWidth(0.35);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, bannerHeight, RADIUS_SUPPORT, RADIUS_SUPPORT, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(180, 83, 9);
    doc.text(
      hasDescriptiveOnly
        ? 'PROVISIONAL STATUS — DESCRIPTIVE SECTION AWAITING INSTRUCTOR EVALUATION'
        : 'PROVISIONAL STATUS — PRACTICAL SECTION AWAITING INSTRUCTOR EVALUATION',
      MARGIN + 4,
      y + 4.8
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(146, 64, 14);
    let noteY = y + 8.6;
    for (const line of pendingNote) {
      doc.text(line, MARGIN + 4, noteY);
      noteY += 3.5;
    }

    y += bannerHeight + 3;
  }

  // Student & Examination Metadata Card (fully wrapped to avoid overflow/truncation)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const nameLines = doc.splitTextToSize(report.studentName || 'Candidate', 58);
  const refValue = report.studentReference || report.studentId || 'N/A';
  const examTitleLines = doc.splitTextToSize(exam.title, 58);
  const metaLeftRows = [
    { label: 'Candidate Name:', lines: nameLines, color: [15, 23, 42] as const },
    { label: 'Student Reference:', lines: [refValue], color: [0, 80, 117] as const },
    { label: 'Examination:', lines: examTitleLines, color: [15, 23, 42] as const },
  ];
  const metaRightRows = [
    { label: 'Assessment Date:', value: examDateStr },
    { label: 'Exam Duration:', value: `${exam.durationMinutes} Minutes` },
    { label: 'Passing Mark:', value: `${passingThreshold}% (${passingMarks} / ${report.totalMarks})` },
  ];

  let leftHeight = 3;
  for (const row of metaLeftRows) {
    leftHeight += Math.max(1, row.lines.length) * 3.8 + 1.4;
  }
  const rightHeight = 3 + metaRightRows.length * 5.2;
  const metaCardHeight = Math.max(21, leftHeight + 1.5, rightHeight + 1.5);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, metaCardHeight, RADIUS_MAJOR, RADIUS_MAJOR, 'FD');

  let curLeftY = y + 5.2;
  for (const row of metaLeftRows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(row.label, MARGIN + 4, curLeftY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(row.color[0], row.color[1], row.color[2]);
    let lineY = curLeftY;
    for (const line of row.lines) {
      doc.text(line, MARGIN + 33, lineY);
      lineY += 3.8;
    }
    curLeftY += Math.max(1, row.lines.length) * 3.8 + 1.4;
  }

  let curRightY = y + 5.2;
  for (const row of metaRightRows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(row.label, MARGIN + 98, curRightY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(row.value, MARGIN + 130, curRightY);
    curRightY += 5.2;
  }

  y += metaCardHeight + 4;

  // Score Summary Highlight Cards: Prominent Final Result + Objective Card + Practical Card
  const heroHeight = 29;
  const heroWidth = 86;
  const subCardWidth = (CONTENT_WIDTH - heroWidth - 6) / 2; // 44mm each
  const isPass = report.passed ?? report.percentage >= passingThreshold;

  // Card 1: Overall Result Hero
  if (report.isPendingReview) {
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(252, 211, 77);
  } else if (isPass) {
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(167, 243, 208);
  } else {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(254, 202, 202);
  }
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN, y, heroWidth, heroHeight, RADIUS_MAJOR, RADIUS_MAJOR, 'FD');

  // Inset accent bar clipped cleanly inside rounded panel corners
  if (report.isPendingReview) {
    doc.setFillColor(217, 119, 6);
  } else if (isPass) {
    doc.setFillColor(5, 150, 105);
  } else {
    doc.setFillColor(220, 38, 38);
  }
  doc.roundedRect(MARGIN + 2.2, y + 3, 1.3, heroHeight - 6, 0.65, 0.65, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(
    report.isPendingReview ? 180 : isPass ? 22 : 185,
    report.isPendingReview ? 83 : isPass ? 101 : 28,
    report.isPendingReview ? 9 : isPass ? 52 : 28
  );
  doc.text(
    report.isPendingReview ? 'AUTO-GRADED OBJECTIVE SCORE' : 'OVERALL EXAMINATION RESULT',
    MARGIN + 6,
    y + 5.5
  );

  if (report.isPendingReview) {
    const scoreMain = `${objSummary.marksObtained} / ${objSummary.marksAvailable}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15.5);
    doc.setTextColor(5, 25, 47);
    doc.text(scoreMain, MARGIN + 6, y + 14.5);

    const scoreW = doc.getTextWidth(scoreMain);
    doc.setFontSize(10.5);
    doc.setTextColor(0, 80, 117);
    doc.text(`(${objPct}%)`, MARGIN + 6 + scoreW + 2.5, y + 14.5);

    // Status Tag: PENDING REVIEW
    doc.setFillColor(217, 119, 6);
    doc.roundedRect(MARGIN + 6, y + 19.2, 30, 5.5, 0.9, 0.9, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(255, 255, 255);
    doc.text('PENDING REVIEW', MARGIN + 21, y + 22.9, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(146, 64, 14);
    doc.text(
      hasDescriptiveOnly
        ? `+${pracSummary.marksAvailable} Descriptive marks pending`
        : `+${pracSummary.marksAvailable} Practical marks pending`,
      MARGIN + 38.5,
      y + 22.9
    );
  } else {
    const scoreMain = `${report.marksObtained} / ${report.totalMarks}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(5, 25, 47);
    doc.text(scoreMain, MARGIN + 6, y + 15);

    const scoreW = doc.getTextWidth(scoreMain);
    doc.setFontSize(12);
    doc.setTextColor(0, 80, 117);
    doc.text(`(${report.percentage}%)`, MARGIN + 6 + scoreW + 2.5, y + 15);

    const pillLabel = isPass ? 'PASSED' : 'NEEDS REVISION';
    const pillWidth = isPass ? 20 : 30;
    doc.setFillColor(isPass ? 5 : 220, isPass ? 150 : 38, isPass ? 105 : 38);
    doc.roundedRect(MARGIN + 6, y + 19.2, pillWidth, 5.5, 0.9, 0.9, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    doc.text(pillLabel, MARGIN + 6 + pillWidth / 2, y + 22.9, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(`Pass threshold: ${passingThreshold}%`, MARGIN + 6 + pillWidth + 3, y + 22.9);
  }

  // Card 2: Part A Objective Score
  const card2X = MARGIN + heroWidth + 3;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(card2X, y, subCardWidth, heroHeight, RADIUS_MAJOR, RADIUS_MAJOR, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(0, 80, 117);
  doc.text('PART A: OBJECTIVE', card2X + 3.5, y + 5.5);

  const objMain = `${objSummary.marksObtained} / ${objSummary.marksAvailable}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text(objMain, card2X + 3.5, y + 13.5);

  const objW = doc.getTextWidth(objMain);
  doc.setFontSize(8.2);
  doc.setTextColor(0, 80, 117);
  doc.text(`${objPct}%`, card2X + 3.5 + objW + 1.8, y + 13.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text(`${objSummary.correctCount} / ${objSummary.totalQuestions} questions correct`, card2X + 3.5, y + 19.8);
  doc.text(
    `${objSummary.incorrectCount} incorrect • ${objSummary.unansweredCount} skipped`,
    card2X + 3.5,
    y + 24.2
  );

  // Card 3: Part B Practical Score
  const card3X = card2X + subCardWidth + 3;
  const hasPendingPrac = pracSummary.pendingCount > 0;
  doc.setFillColor(hasPendingPrac ? 255 : 255, hasPendingPrac ? 251 : 247, hasPendingPrac ? 235 : 242);
  doc.setDrawColor(hasPendingPrac ? 252 : 255, hasPendingPrac ? 211 : 216, hasPendingPrac ? 77 : 194);
  doc.roundedRect(card3X, y, subCardWidth, heroHeight, RADIUS_MAJOR, RADIUS_MAJOR, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(hasPendingPrac ? 180 : 204, hasPendingPrac ? 83 : 70, hasPendingPrac ? 9 : 0);
  doc.text(hasDescriptiveOnly ? 'PART B: DESCRIPTIVE' : 'PART B: PRACTICAL', card3X + 3.5, y + 5.5);

  if (pracSummary.totalChallenges === 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text('Not Applicable', card3X + 3.5, y + 13.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text('No practical tasks included', card3X + 3.5, y + 19.8);
  } else if (hasPendingPrac) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(180, 83, 9);
    doc.text('Pending Review', card3X + 3.5, y + 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(146, 64, 14);
    doc.text(
      `${pracSummary.submittedCount} / ${pracSummary.totalChallenges} ${hasDescriptiveOnly ? 'report submitted' : 'tasks submitted'}`,
      card3X + 3.5,
      y + 19.8
    );
    doc.text(`${pracSummary.marksAvailable} marks awaiting review`, card3X + 3.5, y + 24.2);
  } else {
    const pracMain = `${pracSummary.marksObtained} / ${pracSummary.marksAvailable}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pracMain, card3X + 3.5, y + 13.5);

    const pracW = doc.getTextWidth(pracMain);
    doc.setFontSize(8.2);
    doc.setTextColor(204, 70, 0);
    doc.text(`${pracPct}%`, card3X + 3.5 + pracW + 1.8, y + 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `${pracSummary.gradedCount} / ${pracSummary.totalChallenges} ${hasDescriptiveOnly ? 'report graded' : 'tasks graded'}`,
      card3X + 3.5,
      y + 19.8
    );
    doc.text(
      `${pracSummary.fullMarksCount} full • ${pracSummary.partialMarksCount} partial marks`,
      card3X + 3.5,
      y + 24.2
    );
  }

  y += heroHeight + 4;

  // Plain-Language Overall Performance Summary
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const summaryLines = doc.splitTextToSize(diagnostics.overallNarrative, CONTENT_WIDTH - 10);
  const summaryBoxHeight = 7 + summaryLines.length * 3.9 + 2;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, summaryBoxHeight, RADIUS_SUPPORT, RADIUS_SUPPORT, 'FD');

  doc.setFillColor(5, 25, 47);
  doc.roundedRect(MARGIN + 2.0, y + 2.6, 1.1, summaryBoxHeight - 5.2, 0.55, 0.55, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(5, 25, 47);
  doc.text('Overall Performance Summary', MARGIN + 5.5, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  let sumLineY = y + 9.4;
  for (const line of summaryLines) {
    doc.text(line, MARGIN + 5, sumLineY);
    sumLineY += 3.9;
  }

  y += summaryBoxHeight + 5.5;

  if (report.overallFeedback && report.overallFeedback.trim().length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const overallLines = doc.splitTextToSize(report.overallFeedback.trim(), CONTENT_WIDTH - 10);
    const overallBoxHeight = 7 + overallLines.length * 3.9 + 2;

    y = checkPageBreak(doc, y, overallBoxHeight + 5);
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(191, 219, 254);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, overallBoxHeight, RADIUS_SUPPORT, RADIUS_SUPPORT, 'FD');

    doc.setFillColor(0, 80, 117);
    doc.roundedRect(MARGIN + 2.0, y + 2.6, 1.1, overallBoxHeight - 5.2, 0.55, 0.55, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(0, 80, 117);
    doc.text('Overall Instructor Feedback', MARGIN + 5.5, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(30, 58, 138);
    let fbLineY = y + 9.4;
    for (const line of overallLines) {
      doc.text(line, MARGIN + 5, fbLineY);
      fbLineY += 3.9;
    }

    y += overallBoxHeight + 5;
  }

  // Section Lists
  const sections: SectionBreakdownItem[] =
    report.sectionSummaries ||
    (report.sectionBreakdown ? Object.values(report.sectionBreakdown).sort((a, b) => a.order - b.order) : []);

  const objectiveSections = sections.filter((s) => !s.isPractical && !s.isDescriptive);
  const practicalSections = sections.filter((s) => s.isPractical || s.isDescriptive);

  // Part A: Objective Sections Breakdown + Reconciled Subtotal Row
  if (objectiveSections.length > 0) {
    y = checkPageBreak(doc, y, 25);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(5, 25, 47);
    doc.text('Part A: Objective Sections Performance', MARGIN, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Objective Tally:  ${objSummary.correctCount} Correct  •  ${objSummary.incorrectCount} Incorrect  •  ${objSummary.unansweredCount} Skipped  (${objSummary.totalQuestions} Qs)`,
      PAGE_WIDTH - MARGIN,
      y,
      { align: 'right' }
    );
    y += 3.5;

    // Table Header
    doc.setFillColor(5, 25, 47);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 6.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('Objective Section', MARGIN + 3, y + 4.7);
    doc.text('Qs', MARGIN + 84, y + 4.7, { align: 'center' });
    doc.text('Attempted', MARGIN + 101, y + 4.7, { align: 'center' });
    doc.text('Correct', MARGIN + 119, y + 4.7, { align: 'center' });
    doc.text('Incorrect', MARGIN + 137, y + 4.7, { align: 'center' });
    doc.text('Marks', MARGIN + 159, y + 4.7, { align: 'right' });
    doc.text('Score', MARGIN + 177, y + 4.7, { align: 'right' });
    y += 6.8;

    for (let i = 0; i < objectiveSections.length; i++) {
      const sec = objectiveSections[i];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      const secTitleLines = doc.splitTextToSize(sec.title, 73);
      const rowHeight = secTitleLines.length > 1 ? secTitleLines.length * 3.7 + 3.2 : 6.8;

      y = checkPageBreak(doc, y, rowHeight + 1);

      if (i % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(MARGIN, y, CONTENT_WIDTH, rowHeight, 'F');
      }

      doc.setTextColor(15, 23, 42);
      let titleY = y + 4.6;
      for (const line of secTitleLines) {
        doc.text(line, MARGIN + 3, titleY);
        titleY += 3.7;
      }

      const midY = y + rowHeight / 2 + 1.2;
      const totalQs = sec.totalQuestions || sec.questionsCount;
      const attemptedQs = sec.attemptedCount ?? totalQs - (sec.unansweredCount || 0);

      doc.text(String(totalQs), MARGIN + 84, midY, { align: 'center' });
      doc.text(String(attemptedQs), MARGIN + 101, midY, { align: 'center' });

      doc.setTextColor(22, 101, 52);
      doc.text(String(sec.correctCount ?? 0), MARGIN + 119, midY, { align: 'center' });

      const incVal = sec.incorrectCount ?? 0;
      doc.setTextColor(incVal > 0 ? 185 : 100, incVal > 0 ? 28 : 116, incVal > 0 ? 28 : 139);
      doc.text(String(incVal), MARGIN + 137, midY, { align: 'center' });

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(`${sec.marksObtained} / ${sec.marksAvailable}`, MARGIN + 159, midY, { align: 'right' });

      const pctColor = sec.percentage >= 80 ? [5, 150, 105] : sec.percentage >= 65 ? [0, 80, 117] : [185, 28, 28];
      doc.setTextColor(pctColor[0], pctColor[1], pctColor[2]);
      doc.text(`${sec.percentage}%`, MARGIN + 177, midY, { align: 'right' });

      doc.setDrawColor(241, 245, 249);
      doc.setLineWidth(0.2);
      doc.line(MARGIN, y + rowHeight, PAGE_WIDTH - MARGIN, y + rowHeight);
      y += rowHeight;
    }

    // Reconciled Objective Subtotal Row
    y = checkPageBreak(doc, y, 8);
    doc.setFillColor(238, 242, 246);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 7.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(5, 25, 47);
    doc.text('Part A Subtotal (All Objective Sections)', MARGIN + 3, y + 4.9);
    doc.text(String(objSummary.totalQuestions), MARGIN + 84, y + 4.9, { align: 'center' });
    doc.text(String(objSummary.attemptedCount), MARGIN + 101, y + 4.9, { align: 'center' });
    doc.setTextColor(22, 101, 52);
    doc.text(String(objSummary.correctCount), MARGIN + 119, y + 4.9, { align: 'center' });
    doc.setTextColor(
      objSummary.incorrectCount > 0 ? 185 : 100,
      objSummary.incorrectCount > 0 ? 28 : 116,
      objSummary.incorrectCount > 0 ? 28 : 139
    );
    doc.text(String(objSummary.incorrectCount), MARGIN + 137, y + 4.9, { align: 'center' });
    doc.setTextColor(5, 25, 47);
    doc.text(`${objSummary.marksObtained} / ${objSummary.marksAvailable}`, MARGIN + 159, y + 4.9, { align: 'right' });
    doc.setTextColor(0, 80, 117);
    doc.text(`${objPct}%`, MARGIN + 177, y + 4.9, { align: 'right' });

    y += 12.2;
  }

  // Part B: Practical or Descriptive Summary Box
  if (practicalSections.length > 0 || pracSummary.totalChallenges > 0) {
    y = checkPageBreak(doc, y, 25);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(5, 25, 47);
    doc.text(
      hasDescriptiveOnly ? 'Part B: Descriptive Written Section' : 'Part B: Practical Coding Section',
      MARGIN,
      y
    );
    y += 3.5;

    doc.setFillColor(0, 80, 117);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text(hasDescriptiveOnly ? 'Descriptive Component' : 'Practical Component', MARGIN + 3, y + 4.5);
    doc.text('Tasks', MARGIN + 78, y + 4.5, { align: 'center' });
    doc.text('Submitted', MARGIN + 98, y + 4.5, { align: 'center' });
    doc.text('Evaluation Summary', MARGIN + 112, y + 4.5);
    doc.text('Marks', MARGIN + 159, y + 4.5, { align: 'right' });
    doc.text('Score', MARGIN + 177, y + 4.5, { align: 'right' });
    y += 6.5;

    const pracLabel =
      practicalSections[0]?.title ||
      (hasDescriptiveOnly ? 'Descriptive Learning Report' : 'Section 7: Practical Coding Challenges');
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 7.2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(15, 23, 42);
    doc.text(doc.splitTextToSize(pracLabel, 68)[0] || pracLabel, MARGIN + 3, y + 4.9);
    doc.text(String(pracSummary.totalChallenges), MARGIN + 78, y + 4.9, { align: 'center' });
    doc.text(String(pracSummary.submittedCount), MARGIN + 98, y + 4.9, { align: 'center' });

    if (pracSummary.pendingCount > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(180, 83, 9);
      doc.text(`${pracSummary.pendingCount} Awaiting Grading`, MARGIN + 112, y + 4.9);
      doc.text('Pending', MARGIN + 159, y + 4.9, { align: 'right' });
      doc.text('Pending', MARGIN + 177, y + 4.9, { align: 'right' });
    } else {
      const statusPieces: string[] = [];
      if (pracSummary.fullMarksCount > 0) statusPieces.push(`${pracSummary.fullMarksCount} Full`);
      if (pracSummary.partialMarksCount > 0) statusPieces.push(`${pracSummary.partialMarksCount} Partial`);
      if (pracSummary.zeroMarksCount > 0) statusPieces.push(`${pracSummary.zeroMarksCount} Unscored`);
      const statusSummary = statusPieces.join(', ') || `${pracSummary.gradedCount} Graded`;

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(statusSummary, MARGIN + 112, y + 4.9);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`${pracSummary.marksObtained} / ${pracSummary.marksAvailable}`, MARGIN + 159, y + 4.9, { align: 'right' });
      const pColor = pracPct >= 80 ? [5, 150, 105] : pracPct >= 65 ? [0, 80, 117] : [185, 28, 28];
      doc.setTextColor(pColor[0], pColor[1], pColor[2]);
      doc.text(`${pracPct}%`, MARGIN + 177, y + 4.9, { align: 'right' });
    }
    y += 7.2;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 6, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    const pracFooterNote =
      pracSummary.pendingCount > 0
        ? hasDescriptiveOnly
          ? 'Descriptive responses are graded by an instructor using criteria rubrics. Detailed rubric status appears on Page 3.'
          : 'Practical coding challenges are graded by an instructor using criteria rubrics. Detailed task status appears on Page 3.'
        : hasDescriptiveOnly
        ? 'Detailed criterion-by-criterion scoring and written instructor feedback for the descriptive report appear on Page 3.'
        : 'Detailed criterion-by-criterion scoring and written instructor feedback for all practical tasks appear on Page 3.';
    doc.text(pracFooterNote, MARGIN + 3, y + 4.1);
    y += 6;
  }

  // =========================================================================
  // PAGE 2 — YOUR LEARNING FEEDBACK
  // =========================================================================
  doc.addPage();
  y = 17;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(5, 25, 47);
  doc.text('Your Learning Feedback & Curriculum Mastery', MARGIN, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text('Plain-language summary of key strengths, improvement areas, and syllabus topic performance', MARGIN, y + 4.3);

  doc.setFillColor(255, 88, 0);
  doc.rect(MARGIN, y + 5.9, 26, 0.7, 'F');
  y += 9;

  // (A) Key Strengths Card
  {
    const strengthItems = diagnostics.strengths;
    const measuredStrengths = strengthItems.map((item) => ({
      item,
      expLines: doc.splitTextToSize(item.explanation, CONTENT_WIDTH - 12),
    }));

    const boxHeight =
      strengthItems.length === 0
        ? 11.5
        : 6.2 +
          measuredStrengths.reduce((sum, m) => sum + 3.4 + m.expLines.length * 3.1 + 0.9, 0) +
          0.9;

    y = checkPageBreak(doc, y, boxHeight + 2);
    doc.setFillColor(240, 253, 244); // emerald-50
    doc.setDrawColor(187, 247, 208); // emerald-200
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, boxHeight, RADIUS_MAJOR, RADIUS_MAJOR, 'FD');

    doc.setFillColor(22, 163, 74);
    doc.roundedRect(MARGIN + 2.0, y + 2.6, 1.1, boxHeight - 5.2, 0.55, 0.55, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(22, 101, 52);
    doc.text('Key Strengths (Topics Scored >= 80%)', MARGIN + 5, y + 4.3);

    if (measuredStrengths.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(51, 65, 85);
      doc.text(
        'No topic reached 80% or higher yet. Focus on the revision steps below to build core accuracy.',
        MARGIN + 5,
        y + 8.8
      );
    } else {
      let itemY = y + 8.3;
      for (const m of measuredStrengths) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(20, 83, 45);
        doc.text(`• ${m.item.displayTitle}`, MARGIN + 5, itemY);

        doc.setFontSize(7.1);
        doc.setTextColor(21, 128, 61);
        doc.text(m.item.scoreSummary, PAGE_WIDTH - MARGIN - 4, itemY, { align: 'right' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.1);
        doc.setTextColor(51, 65, 85);
        let expY = itemY + 3.2;
        for (const line of m.expLines) {
          doc.text(line, MARGIN + 7.5, expY);
          expY += 3.1;
        }
        itemY = expY + 1.1;
      }
    }
    y += boxHeight + 2.5;
  }

  // (B) Areas to Improve Card (disjoint from Strengths)
  {
    const improveItems = diagnostics.areasToImprove;
    const measuredImprove = improveItems.map((item) => ({
      item,
      expLines: doc.splitTextToSize(item.explanation, CONTENT_WIDTH - 12),
    }));

    const boxHeight =
      improveItems.length === 0
        ? 11.5
        : 6.2 +
          measuredImprove.reduce((sum, m) => sum + 3.4 + m.expLines.length * 3.1 + 0.9, 0) +
          0.9;

    y = checkPageBreak(doc, y, boxHeight + 2);
    if (improveItems.length > 0) {
      doc.setFillColor(254, 242, 242); // rose-50
      doc.setDrawColor(254, 202, 202); // rose-200
    } else {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
    }
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, boxHeight, RADIUS_MAJOR, RADIUS_MAJOR, 'FD');

    doc.setFillColor(
      improveItems.length > 0 ? 220 : 0,
      improveItems.length > 0 ? 38 : 80,
      improveItems.length > 0 ? 38 : 117
    );
    doc.roundedRect(MARGIN + 2.0, y + 2.6, 1.1, boxHeight - 5.2, 0.55, 0.55, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(
      improveItems.length > 0 ? 185 : 5,
      improveItems.length > 0 ? 28 : 25,
      improveItems.length > 0 ? 28 : 47
    );
    doc.text(
      improveItems.length > 0 ? 'Areas to Improve (Topics Below 65%)' : 'Areas to Improve',
      MARGIN + 5,
      y + 4.3
    );

    if (measuredImprove.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(51, 65, 85);
      doc.text(
        'Great consistency: no evaluated syllabus topic fell below the 65% threshold.',
        MARGIN + 5,
        y + 8.8
      );
    } else {
      let itemY = y + 8.3;
      for (const m of measuredImprove) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(127, 29, 29);
        doc.text(`• ${m.item.displayTitle}`, MARGIN + 5, itemY);

        doc.setFontSize(7.1);
        doc.setTextColor(185, 28, 28);
        doc.text(m.item.scoreSummary, PAGE_WIDTH - MARGIN - 4, itemY, { align: 'right' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.1);
        doc.setTextColor(51, 65, 85);
        let expY = itemY + 3.2;
        for (const line of m.expLines) {
          doc.text(line, MARGIN + 7.5, expY);
          expY += 3.1;
        }
        itemY = expY + 1.1;
      }
    }
    y += boxHeight + 3.2;
  }

  // (C) Grouped Topic-Wise Performance Breakdown (crisp rectangular table)
  if (diagnostics.groupedTopics.length > 0) {
    y = checkPageBreak(doc, y, 22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(5, 25, 47);
    doc.text('Topic-Wise Performance (Grouped by Curriculum Module)', MARGIN, y);
    y += 3;

    doc.setFillColor(5, 25, 47);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 5.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(255, 255, 255);
    doc.text('Curriculum Topic & Focus', MARGIN + 3, y + 3.8);
    doc.text('Lesson', MARGIN + 106, y + 3.8);
    doc.text('Qs', MARGIN + 134, y + 3.8, { align: 'center' });
    doc.text('Marks', MARGIN + 157, y + 3.8, { align: 'right' });
    doc.text('Score', MARGIN + 177, y + 3.8, { align: 'right' });
    y += 5.5;

    const moduleGroups: CurriculumTopicGroup[] = [
      'HTML Foundations',
      'Core CSS & Layout',
      'Interactive & Responsive CSS',
      'C Programming',
      'AI Foundations & Prompting',
      'AI in Business & Decision-Making',
      'Office Productivity, Planning & Reporting',
    ];

    const TOPIC_COL_WIDTH = 99;
    const TITLE_DESC_GAP = 2.6; // ~7.4pt (~7-8px) consistent horizontal spacing between bold title and description
    const LESSON_COL_WIDTH = 24;

    for (const groupName of moduleGroups) {
      const rows = diagnostics.groupedTopics.filter((t) => t.group === groupName);
      if (rows.length === 0) continue;

      y = checkPageBreak(doc, y, 10);
      doc.setFillColor(226, 232, 240);
      doc.rect(MARGIN, y, CONTENT_WIDTH, 4.3, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.9);
      doc.setTextColor(5, 25, 47);
      doc.text(groupName.toUpperCase(), MARGIN + 3, y + 3.1);
      y += 4.3;

      for (let idx = 0; idx < rows.length; idx++) {
        const topic = rows[idx];

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        const titleLines: string[] = doc.splitTextToSize(topic.displayTitle, TOPIC_COL_WIDTH);
        const titleWidth = doc.getTextWidth(topic.displayTitle);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.7);
        const descText = `— ${topic.parentDescription}`;
        const descWidth = doc.getTextWidth(descText);
        const fitsInline =
          titleLines.length === 1 && titleWidth + TITLE_DESC_GAP + descWidth <= TOPIC_COL_WIDTH;
        const wrappedDesc: string[] = fitsInline
          ? []
          : doc.splitTextToSize(topic.parentDescription, TOPIC_COL_WIDTH - 2);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        const lessonLines: string[] = doc.splitTextToSize(topic.lessonRef, LESSON_COL_WIDTH);

        const topicHeight = fitsInline
          ? 4.9
          : 3.4 + titleLines.length * 3.2 + Math.max(0, wrappedDesc.length - 1) * 3.0 + 1.8;
        const lessonHeight =
          lessonLines.length > 1 ? 3.4 + (lessonLines.length - 1) * 3.0 + 1.8 : 4.9;
        const rowHeight = Math.max(topicHeight, lessonHeight);

        y = checkPageBreak(doc, y, rowHeight + 0.8);

        if (idx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(MARGIN, y, CONTENT_WIDTH, rowHeight, 'F');
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(15, 23, 42);
        let titleY = y + 3.4;
        for (const tLine of titleLines) {
          doc.text(tLine, MARGIN + 3, titleY);
          titleY += 3.2;
        }

        if (fitsInline) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.7);
          doc.setTextColor(100, 116, 139);
          doc.text(descText, MARGIN + 3 + titleWidth + TITLE_DESC_GAP, y + 3.4);
        } else {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.6);
          doc.setTextColor(100, 116, 139);
          let descY = y + 3.4 + titleLines.length * 3.2;
          for (const dLine of wrappedDesc) {
            doc.text(dLine, MARGIN + 5, descY);
            descY += 3.0;
          }
        }

        const midY = y + 3.4;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(71, 85, 105);
        let lessonY = midY;
        for (const lLine of lessonLines) {
          doc.text(lLine, MARGIN + 106, lessonY);
          lessonY += 3.0;
        }
        doc.text(String(topic.questionsCount), MARGIN + 134, midY, { align: 'center' });

        if (topic.hasPendingPractical) {
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(180, 83, 9);
          doc.text('Pending', MARGIN + 157, midY, { align: 'right' });
          doc.text('Pending', MARGIN + 177, midY, { align: 'right' });
        } else {
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 23, 42);
          doc.text(`${topic.marksObtained} / ${topic.marksAvailable}`, MARGIN + 157, midY, { align: 'right' });

          const tColor = topic.percentage >= 80 ? [5, 150, 105] : topic.percentage >= 65 ? [0, 80, 117] : [185, 28, 28];
          doc.setTextColor(tColor[0], tColor[1], tColor[2]);
          doc.text(`${topic.percentage}%`, MARGIN + 177, midY, { align: 'right' });
        }

        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.2);
        doc.line(MARGIN, y + rowHeight, PAGE_WIDTH - MARGIN, y + rowHeight);
        y += rowHeight;
      }
    }
    y += 3.5;
  }

  // (D) Recommended Next Steps — keep short recommendation lists together atomically to avoid orphaned items
  if (diagnostics.recommendations.length > 0) {
    const measuredRecs = diagnostics.recommendations.map((rec) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      const actionLines = doc.splitTextToSize(rec.actionText, CONTENT_WIDTH - 10);
      const cardHeight = 5.4 + actionLines.length * 3.2 + 1.5;
      return { rec, actionLines, cardHeight };
    });

    const recHeaderHeight = 4.2;
    const totalRecsHeight =
      recHeaderHeight + measuredRecs.reduce((sum, item) => sum + item.cardHeight + 1.6, 0);

    // Keep short recommendation lists (<= 3 items) intact on the same page
    if (measuredRecs.length <= 3) {
      y = checkPageBreak(doc, y, totalRecsHeight);
    } else {
      const twoCardsHeight =
        recHeaderHeight +
        measuredRecs[0].cardHeight +
        1.6 +
        measuredRecs[1].cardHeight +
        1.6;
      y = checkPageBreak(doc, y, twoCardsHeight);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(5, 25, 47);
    doc.text('Recommended Next Steps', MARGIN, y);
    y += 3;

    for (let idx = 0; idx < measuredRecs.length; idx++) {
      const item = measuredRecs[idx];
      y = checkPageBreak(doc, y, item.cardHeight + 1.6);

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN, y, CONTENT_WIDTH, item.cardHeight, RADIUS_SUPPORT, RADIUS_SUPPORT, 'FD');

      doc.setFillColor(0, 80, 117);
      doc.roundedRect(MARGIN + 2.0, y + 2.0, 1.0, item.cardHeight - 4.0, 0.5, 0.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(0, 80, 117);
      doc.text(`${idx + 1}. ${item.rec.topicTitle}  (${item.rec.lessonRef})`, MARGIN + 5, y + 3.9);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(51, 65, 85);
      let actY = y + 7.4;
      for (const line of item.actionLines) {
        doc.text(line, MARGIN + 5, actY);
        actY += 3.2;
      }
      y += item.cardHeight + 1.6;
    }
  }

  // =========================================================================
  // PAGE 3 — PRACTICAL / DESCRIPTIVE ASSESSMENT & OFFICIAL AUTHORIZATION
  // =========================================================================
  const practicalResults = manualQuestions;
  if (practicalResults.length > 0) {
    doc.addPage();
    y = 18;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(5, 25, 47);
    doc.text(
      hasDescriptiveOnly
        ? 'Descriptive Assessment & Authorization'
        : 'Practical Coding Assessment & Authorization',
      MARGIN,
      y
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    if (pracSummary.pendingCount > 0) {
      doc.setTextColor(180, 83, 9);
      doc.text('Part B Status: Pending Instructor Review', PAGE_WIDTH - MARGIN, y, { align: 'right' });
    } else {
      doc.setTextColor(0, 80, 117);
      doc.text(
        `Part B Total: ${pracSummary.marksObtained} / ${pracSummary.marksAvailable} Marks (${pracPct}%)`,
        PAGE_WIDTH - MARGIN,
        y,
        { align: 'right' }
      );
    }

    doc.setFillColor(255, 88, 0);
    doc.rect(MARGIN, y + 2.6, 26, 0.8, 'F');
    y += 7;

    for (let idx = 0; idx < practicalResults.length; idx++) {
      const q = practicalResults[idx];

      // Measure every dynamic element upfront so card border encloses all text without clipping
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      const cardHeadingPrefix = q.type === 'descriptive' ? `Report ${idx + 1}` : `Challenge ${idx + 1}`;
      const challengeTitleLines = doc.splitTextToSize(`${cardHeadingPrefix}: ${q.topic} — ${q.concept}`, 140);
      const headerHeight = Math.max(6.2, challengeTitleLines.length * 3.5 + 2.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.9);
      const criteriaMeasured = (q.criterionResults || []).map((crit) => ({
        crit,
        lines: doc.splitTextToSize(
          crit.title ? `• ${crit.title}: ${crit.description}` : `• ${crit.description}`,
          136
        ),
      }));
      const criteriaHeight = criteriaMeasured.reduce((sum, item) => sum + item.lines.length * 3.2 + 0.6, 0);

      let fbLines: string[] = [];
      let fbBoxHeight = 0;
      if (q.instructorFeedback) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.1);
        fbLines = doc.splitTextToSize(q.instructorFeedback, CONTENT_WIDTH - 12);
        fbBoxHeight = 4.4 + fbLines.length * 3.3 + 1.2;
      } else if (q.isPendingReview) {
        fbBoxHeight = 5.4;
      }

      const cardHeight =
        headerHeight +
        1.6 +
        criteriaHeight +
        (fbBoxHeight > 0 ? fbBoxHeight + 1.6 : 1.0);

      y = checkPageBreak(doc, y, cardHeight + 2);

      // Outer Challenge Card background (rounded 1.6mm ~ 4.5pt)
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(MARGIN, y, CONTENT_WIDTH, cardHeight, 1.6, 1.6, 'F');

      // Card Header Strip (rounded top corners matching outer radius + crisp flat bottom edge)
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(MARGIN, y, CONTENT_WIDTH, headerHeight, 1.6, 1.6, 'F');
      doc.rect(MARGIN, y + headerHeight - 1.8, CONTENT_WIDTH, 1.8, 'F');

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(MARGIN, y + headerHeight, PAGE_WIDTH - MARGIN, y + headerHeight);

      // Continuous rounded outer border around the complete card
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN, y, CONTENT_WIDTH, cardHeight, 1.6, 1.6, 'D');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      let chTitleY = y + 4.3;
      for (const line of challengeTitleLines) {
        doc.text(line, MARGIN + 3.5, chTitleY);
        chTitleY += 3.5;
      }

      const pScoreText = q.isPendingReview
        ? 'Pending Review'
        : `${q.marksAwarded} / ${q.marksAvailable} Marks`;
      const scoreColor = q.isPendingReview
        ? [180, 83, 9]
        : q.marksAwarded === q.marksAvailable
        ? [5, 150, 105]
        : q.marksAwarded > 0
        ? [0, 80, 117]
        : [185, 28, 28];
      doc.setTextColor(scoreColor[0], scoreColor[1], scoreColor[2]);
      doc.text(pScoreText, PAGE_WIDTH - MARGIN - 3.5, y + 4.3, { align: 'right' });

      // Rubric Criteria Rows
      let critY = y + headerHeight + 3.6;
      for (const item of criteriaMeasured) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.9);
        doc.setTextColor(51, 65, 85);
        let rowY = critY;
        for (const cLine of item.lines) {
          doc.text(cLine, MARGIN + 4, rowY);
          rowY += 3.2;
        }

        const unit = item.crit.maxMarks === 1 ? 'pt' : 'pts';
        const markLabel = q.isPendingReview
          ? `Pending (${item.crit.maxMarks} ${unit})`
          : `${item.crit.marksAwarded} / ${item.crit.maxMarks} ${unit}`;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9);
        doc.setTextColor(q.isPendingReview ? 180 : 30, q.isPendingReview ? 83 : 41, q.isPendingReview ? 9 : 59);
        doc.text(markLabel, PAGE_WIDTH - MARGIN - 4, critY, { align: 'right' });

        critY += item.lines.length * 3.2 + 0.6;
      }

      // Full Wrapped Instructor Feedback or Pending Notice inside card (rounded supporting strip)
      if (q.instructorFeedback) {
        const fbY = y + cardHeight - fbBoxHeight - 1.2;
        doc.setFillColor(255, 247, 242);
        doc.setDrawColor(255, 216, 194);
        doc.setLineWidth(0.25);
        doc.roundedRect(MARGIN + 3, fbY, CONTENT_WIDTH - 6, fbBoxHeight, RADIUS_SUPPORT, RADIUS_SUPPORT, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.1);
        doc.setTextColor(204, 70, 0);
        doc.text('Instructor Feedback:', MARGIN + 5.2, fbY + 3.6);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.1);
        doc.setTextColor(30, 41, 59);
        let fLineY = fbY + 6.9;
        for (const fLine of fbLines) {
          doc.text(fLine, MARGIN + 5.2, fLineY);
          fLineY += 3.3;
        }
      } else if (q.isPendingReview) {
        const fbY = y + cardHeight - fbBoxHeight - 1.2;
        doc.setFillColor(255, 251, 235);
        doc.setDrawColor(252, 211, 77);
        doc.setLineWidth(0.25);
        doc.roundedRect(MARGIN + 3, fbY, CONTENT_WIDTH - 6, fbBoxHeight, RADIUS_SUPPORT, RADIUS_SUPPORT, 'FD');

        doc.setFont('helvetica', 'italic');
        doc.setFontSize(6.9);
        doc.setTextColor(146, 64, 14);
        doc.text(
          'Instructor Feedback: Rubric marks and written comments will appear once grading is completed.',
          MARGIN + 5.2,
          fbY + 3.7
        );
      }

      y += cardHeight + 2.3;
    }
  }

  // Final Authorization Block (placed cleanly beneath practical challenges on Page 3)
  addAuthorizationSection(doc, y, {
    studentReference: report.studentReference || report.studentId,
    issuedDate: issuedDateStr,
    instructor: options?.instructor,
  });

  // Add Footers across all generated pages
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
  submission: ExamSubmission,
  options?: InstructorReportRenderOptions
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

  const hasAuditDesc = report.questionResults.some((q) => q.type === 'descriptive');
  const hasAuditPrac = report.questionResults.some((q) => q.type === 'practical');
  const manualAuditLabel = hasAuditDesc && !hasAuditPrac ? 'Descriptive' : 'Practical';

  // Marks Breakdown Box
  doc.setFillColor(5, 25, 47); // #05192F
  doc.rect(MARGIN, y, CONTENT_WIDTH, 12, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text(
    `Total Score: ${report.marksObtained} / ${report.totalMarks} (${report.percentage}%)   |   Auto-Scored: ${report.autoMarksObtained} pts   |   ${manualAuditLabel}: ${report.manualMarksObtained} pts`,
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

  if (report.overallFeedback && report.overallFeedback.trim().length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const auditFbLines = doc.splitTextToSize(report.overallFeedback.trim(), CONTENT_WIDTH - 10);
    const auditFbHeight = 7 + auditFbLines.length * 3.9 + 2;
    y = checkPageBreak(doc, y, auditFbHeight + 6);

    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(191, 219, 254);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, auditFbHeight, RADIUS_SUPPORT, RADIUS_SUPPORT, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(0, 80, 117);
    doc.text('Overall Instructor Feedback', MARGIN + 4, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(30, 58, 138);
    let auditFbY = y + 9.4;
    for (const line of auditFbLines) {
      doc.text(line, MARGIN + 4, auditFbY);
      auditFbY += 3.9;
    }
    y += auditFbHeight + 5;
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

    if (q.type === 'practical' || q.type === 'descriptive') {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(71, 85, 105);
      const critText =
        q.criterionResults
          ?.map((c) => `${c.title || c.description}: ${c.marksAwarded}/${c.maxMarks}`)
          .join(' | ') || 'Pending grading';
      doc.text(doc.splitTextToSize(`Rubric Criteria: ${critText}`, CONTENT_WIDTH - 6)[0] || '', MARGIN + 3, y + 21);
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
    instructor: options?.instructor,
  });

  // Add Footers to all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    addFooter(doc, p, totalPages, submission.studentReference || submission.studentId);
  }

  return new Uint8Array(doc.output('arraybuffer'));
}
