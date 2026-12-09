/**
 * Question Data Types and Schemas for Code Impact Exam
 * 
 * Governs all 7 supported question formats, source traceability metadata,
 * validation, and state machine transitions.
 */

export type QuestionDomain = 'html' | 'css' | 'c' | 'ai' | 'cpp' | 'java' | 'python' | 'business';

export type QuestionType =
  | 'single-choice'     // Single-choice MCQ
  | 'multi-select'      // Multiple-select MCQ (all-or-nothing by default)
  | 'predict-output'    // Predict render behavior or computed value
  | 'find-error'        // Identify error in code
  | 'code-completion'   // Fill in missing snippet
  | 'matching'          // Match left and right items
  | 'practical'         // Small practical coding challenge
  | 'ordering'          // Sequence ordering challenge (all-or-nothing)
  | 'descriptive';      // Long-text written response graded by instructor rubric

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';

export type QuestionStatus = 'draft' | 'approved' | 'rejected' | 'archived';

export type QuestionCreator = 'ai' | 'manual';

export interface QuestionOption {
  id: string;          // e.g., 'A', 'B', 'C', 'D'
  text: string;        // Markdown/HTML text of option
  isCorrect: boolean;  // True for correct option(s)
}

export interface MatchingPair {
  id: string;          // e.g. "pair-1"
  left: string;        // Concept or label
  right: string;       // Matching definition or behavior
}

export interface PracticalCriterion {
  id: string;          // e.g. "crit-1"
  title?: string;      // Optional concise criterion heading
  description: string; // e.g. "Container element uses display: flex"
  marks: number;       // Mark allocation for this criterion
}

export interface OrderingItem {
  id: string;          // e.g. "item-1"
  text: string;        // Item text/markdown/code label
}

export interface QuestionSourceReference {
  file: string;                 // Must match exact filename in "notes copy/", e.g., "day-01.md"
  section: string;              // Exact section heading, e.g., "8. Headings"
  additionalSources?: string[]; // Optional additional notes if cross-cutting
}

export interface Question {
  id: string;                   // Format: {DOMAIN}-D{DAY}-S{SECTION}-{SEQUENCE}, e.g., "HTML-D01-S08-001"
  version: number;
  
  // Traceability & Curriculum Classification
  domain: QuestionDomain;
  topic: string;                // e.g., "HTML Basics"
  concept: string;              // e.g., "Headings h1-h6"
  learningObjective: string;    // Actionable learning objective
  source: QuestionSourceReference;
  
  // Assessment Specifications
  type: QuestionType;
  difficulty: QuestionDifficulty;
  marks: number;                // Positive integer
  timeEstimateSeconds?: number;
  
  // Prompt & Content
  statement: string;            // Question prompt (Markdown supported)
  shortTitle?: string;          // Optional concise sidebar/card label (used by focused descriptive items)
  instructions?: string[];      // Optional candidate guidelines (used by descriptive questions)
  responsePlaceholder?: string; // Optional placeholder text for descriptive/text inputs
  suggestedWords?: string;      // Advisory word-count range displayed statically to candidates
  maxCharacters?: number;       // Hard maximum character cap enforced on client and server
  codeSnippet?: string;         // Code block under inspection
  codeLanguage?: 'html' | 'css' | 'html-css' | 'c';
  
  // Type-specific answer payloads
  options?: QuestionOption[];                // For single-choice, multi-select, predict-output (if MCQ), find-error (if MCQ)
  matchingPairs?: MatchingPair[];            // For matching questions
  orderingItems?: OrderingItem[];            // For ordering questions (displayed scrambled to student)
  starterCode?: string;                      // For code-completion and legacy practical challenges
  starterHtml?: string;                      // Pre-populated HTML tab for practical challenges
  starterCss?: string;                       // Pre-populated CSS tab for practical challenges
  acceptedAnswers?: string[];                // For code-completion and text predict-output (normalized string comparison)
  practicalCriteria?: PracticalCriterion[];  // For practical coding challenges
  
  // Canonical answer keys (used for server-side evaluation)
  // For single-choice: option ID (e.g., "B")
  // For multi-select: array of option IDs (e.g., ["A", "C"])
  // For predict-output: string answer or option ID
  // For find-error: string or option ID
  // For code-completion: string or primary accepted answer
  // For matching: map of left -> right or array of pair IDs
  // For ordering: ordered array of item IDs (e.g., ["item-2", "item-1", "item-3"])
  correctAnswer: string | string[] | Record<string, string>;
  
  // Educational Feedback
  explanation: string;          // Detailed explanation referencing notes
  
  // Workflow Management
  status: QuestionStatus;
  createdBy: QuestionCreator;
  createdAt: string;            // ISO timestamp
  updatedAt: string;            // ISO timestamp
  approvedAt?: string;          // ISO timestamp
  rejectionReason?: string;     // Reason if rejected
}

/**
 * Student Answer payload submitted during an exam
 */
export interface StudentAnswer {
  questionId: string;
  // single-choice: "A"
  // multi-select: ["A", "C"]
  // predict-output: "red" or "B"
  // find-error: "Line 2: Missing closing tag" or "A"
  // code-completion: "justify-content: center;"
  // matching: Record<string, string> (e.g. { "main-axis": "justify-content", "cross-axis": "align-items" })
  // practical: { html: string; css: string }
  // descriptive: string
  value: string | string[] | Record<string, string> | { html: string; css: string };
  timeSpentSeconds?: number;
  markedForReview?: boolean;
}

/**
 * Result of evaluating a student's answer to a single question
 */
export interface QuestionEvaluationResult {
  questionId: string;
  type: QuestionType;
  domain: QuestionDomain;
  topic: string;
  concept: string;
  statement?: string;
  gradingType: 'auto' | 'manual';
  marksAvailable: number;
  marksAwarded: number;
  autoMarksAwarded: number;
  manualMarksAwarded: number;
  isCorrect: boolean;
  isPartiallyCorrect: boolean;
  isPendingReview: boolean;
  studentAnswer: StudentAnswer['value'] | null;
  correctAnswer: Question['correctAnswer'];
  explanation: string;
  evaluationNotes?: string;
  instructorFeedback?: string;
  criterionResults?: Array<{
    criterionId: string;
    title?: string;
    description: string;
    marksAwarded: number;
    maxMarks: number;
  }>;
}

export interface SectionBreakdownItem {
  sectionId: string;
  title: string;
  order: number;
  totalQuestions: number;
  questionsCount: number; // backward-compatibility alias
  attemptedCount: number;
  unansweredCount: number;
  correctCount: number;
  incorrectCount: number;
  partiallyCorrectCount: number;
  pendingCount: number;
  marksAvailable: number;
  marksObtained: number;
  marksAwarded: number;   // backward-compatibility alias
  percentage: number;
  isPractical: boolean;
  isDescriptive?: boolean;
}

/**
 * Overall Evaluation Report for an entire submission
 */
export interface SubmissionEvaluationReport {
  submissionId: string;
  examId: string;
  studentName: string;
  studentEmail?: string;
  studentId?: string;
  studentReference?: string;
  totalMarks: number;
  marksObtained: number;
  autoMarksObtained: number;
  manualMarksObtained: number;
  percentage: number;
  passed?: boolean;
  evaluationStatus: 'in_progress' | 'auto_graded' | 'needs_manual_review' | 'finalized';
  isPendingReview: boolean; // True if any practical question requires instructor marking
  overallFeedback?: string;
  questionResults: QuestionEvaluationResult[];
  summary: {
    totalQuestions: number;
    correctCount: number;
    partiallyCorrectCount?: number;
    incorrectCount: number;
    unansweredCount: number;
    pendingCount: number;
    objective?: {
      totalQuestions: number;
      attemptedCount: number;
      correctCount: number;
      partiallyCorrectCount: number;
      incorrectCount: number;
      unansweredCount: number;
      marksObtained: number;
      marksAvailable: number;
    };
    practical?: {
      totalChallenges: number;
      submittedCount: number;
      unattemptedCount: number;
      gradedCount: number;
      pendingCount: number;
      fullMarksCount: number;
      partialMarksCount: number;
      zeroMarksCount: number;
      marksObtained: number;
      marksAvailable: number;
    };
    descriptive?: {
      totalQuestions: number;
      submittedCount: number;
      unattemptedCount: number;
      gradedCount: number;
      pendingCount: number;
      fullMarksCount: number;
      partialMarksCount: number;
      zeroMarksCount: number;
      marksObtained: number;
      marksAvailable: number;
    };
  };
  topicBreakdown: Record<string, {
    domain: QuestionDomain;
    questionsCount: number;
    marksAvailable: number;
    marksObtained: number;
    percentage: number;
  }>;
  sectionBreakdown?: Record<string, SectionBreakdownItem>;
  sectionSummaries?: SectionBreakdownItem[];
  strengths: string[];      // Topics with >= 80%
  weakAreas: string[];      // Topics with < 50%
  recommendations: Array<{
    topic: string;
    sourceFile: string;
    recommendation: string;
  }>;
}
