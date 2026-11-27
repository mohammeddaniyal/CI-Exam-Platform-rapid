import { Question, QuestionDomain, QuestionType, StudentAnswer } from './question';

export type ExamStatus = 'draft' | 'published' | 'closed';

/**
 * Represents a dynamically configured section within an examination.
 * Sections are dynamic entities, never hardcoded into UI or scoring logic.
 */
export interface ExamSection {
  /** Unique section identifier, e.g., "sec-html-basics" */
  id: string;

  /** Display title, e.g., "Section 1: HTML Fundamentals" */
  title: string;

  /** Optional pedagogical scope description */
  description?: string;

  /** Optional section-specific instructions displayed to students */
  instructions?: string;

  /** Ordered array of question IDs assigned to this section */
  questionIds: string[];

  /** Display sequence order (1-based index) */
  order: number;

  /** Total marks allocated to this section */
  marks?: number;
}

export interface Exam {
  id: string;                      // UUID or slug, e.g., "exam-html-css-01"
  title: string;                   // Examination title
  description: string;             // Short summary
  instructions: string;            // Candidate instructions
  durationMinutes: number;         // Duration in minutes (e.g. 110)
  passingPercentage?: number;      // Optional passing threshold (e.g., 60%)
  allowPartialCredit?: boolean;    // False for MVP (all-or-nothing multi-select & ordering)
  status: ExamStatus;
  
  /** Dynamic list of sections belonging to this examination */
  sections: ExamSection[];

  /** Backward-compatibility flattened list of question IDs across all sections */
  questionIds?: string[];
  
  totalMarks: number;              // Calculated sum of question marks (e.g. 100)
  createdAt: string;               // ISO timestamp
  updatedAt: string;
  publishedAt?: string;
  closedAt?: string;
}

/**
 * Backward compatibility helper: extracts flattened question IDs across all sections.
 */
export function getAllQuestionIds(exam: Exam): string[] {
  if (exam.sections && Array.isArray(exam.sections) && exam.sections.length > 0) {
    return exam.sections.flatMap(s => s.questionIds);
  }
  return exam.questionIds || [];
}

/**
 * Sanitized Question payload sent to students during an active examination.
 * STRICT SECURITY: Never contains correctAnswer, explanation, or options[].isCorrect.
 */
export interface SanitizedQuestion {
  id: string;
  domain: QuestionDomain;
  topic: string;
  concept: string;
  type: QuestionType;
  difficulty: 'easy' | 'medium' | 'hard';
  marks: number;
  statement: string;
  codeSnippet?: string;
  codeLanguage?: 'html' | 'css' | 'html-css';
  options?: Array<{ id: string; text: string }>; // isCorrect stripped!
  matchingPairs?: Array<{ id: string; left: string; right: string }>;
  orderingItems?: Array<{ id: string; text: string }>; // Scrambled order, canonical sequence stripped!
  starterCode?: string;
  starterHtml?: string;
  starterCss?: string;
  practicalCriteria?: Array<{ id: string; description: string; marks: number }>;
}

export interface StudentExamSession {
  examId: string;
  title: string;
  description: string;
  instructions: string;
  durationMinutes: number;
  totalMarks: number;
  sections?: ExamSection[];
  questions: SanitizedQuestion[];
}

export interface StudentDetails {
  studentName: string;
  studentEmail?: string;
  clientAttemptKey?: string;
  studentId?: string; // Optional alias maintained for report backward-compatibility
}

export interface PracticalGradeRecord {
  questionId: string;
  criteriaMarks: Record<string, number>;
  marksAwarded: number;
  maxMarks: number;
  feedback?: string;
  gradedAt: string;
}

export interface ExamSubmission {
  id: string;
  examId: string;
  studentReference: string;        // Authoritative Student Reference Number (e.g. CI-2026-7KM9P)
  studentName: string;
  studentEmail?: string;
  studentId?: string;              // Mirrored to studentReference for report backward-compatibility
  clientAttemptKey?: string;       // Client-generated idempotency key to prevent duplicate attempts
  accessCodeHash?: string;         // Server-only scrypt hash of Private Access Code
  accessCodeSalt?: string;         // Server-only unique cryptographic salt
  startedAt: string;
  submittedAt?: string;
  deadlineAt: string;              // Server-authoritative submission deadline
  answers: Record<string, StudentAnswer>;
  practicalGrades?: Record<string, PracticalGradeRecord>; // questionId -> grade record
  status: 'in_progress' | 'submitted' | 'evaluated';
  evaluationStatus?:
    | 'in_progress'
    | 'pending_review'
    | 'under_review'
    | 'ready_to_publish'
    | 'published'
    | 'auto_graded'
    | 'needs_manual_review'
    | 'finalized';
  isPendingReview?: boolean;
  timeUsedSeconds?: number;
  totalMarks: number;
  marksObtained?: number;
  autoMarksObtained?: number;
  manualMarksObtained?: number;
  percentage?: number;
  passed?: boolean;
  finalizedAt?: string;
  publishedAt?: string;
  resultVersion?: number;
}

/**
 * Result returned exclusively upon initial registration.
 * Plaintext accessCode is returned ONLY ONCE for immediate candidate display.
 */
export interface RegistrationResult {
  submission: ExamSubmission;
  studentReference: string;
  accessCode: string;
  isExistingAttempt?: boolean;
}
