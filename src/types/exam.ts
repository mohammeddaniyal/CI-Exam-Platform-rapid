import {
  Question,
  QuestionDomain,
  QuestionEvaluationResult,
  QuestionType,
  SectionBreakdownItem,
  StudentAnswer,
} from './question';

export type ExamStatus = 'draft' | 'published' | 'closed';

export type SessionStatus =
  | 'waiting'
  | 'active'
  | 'paused'
  | 'disconnected'
  | 'suspended'
  | 'submitted'
  | 'force_submitted'
  | 'expired'
  | 'disqualified';

export type ConnectionStatus = 'connected' | 'disconnected';
export type PausePolicy = 'freeze_timer' | 'keep_running';
export type ViolationPolicy = 'warn_and_flag' | 'auto_submit_on_second';

export interface ExamFocusModeConfig {
  enabled: boolean;
  requireFullscreen: boolean;
  violationPolicy: ViolationPolicy;
  allowReentry: boolean;
  maxWarningsBeforeFlag: number;
}

export interface SessionIntervention {
  id: string;
  type:
    | 'extend_time'
    | 'global_extend_time'
    | 'pause_exam'
    | 'resume_exam'
    | 'suspend'
    | 'resume_session'
    | 'force_submit'
    | 'disqualify';
  actor: 'instructor' | 'system';
  instructorId?: string;
  reason: string;
  additionalMinutes?: number;
  previousDeadline?: string;
  newDeadline?: string;
  timestamp: string;
}

export interface InstructorSessionNote {
  id: string;
  text: string;
  createdAt: string;
  instructorId?: string;
}

export type SessionEventType =
  | 'student_entered'
  | 'exam_started'
  | 'rules_acknowledged'
  | 'heartbeat_received'
  | 'tab_hidden'
  | 'tab_visible'
  | 'fullscreen_exited'
  | 'fullscreen_entered'
  | 'navigation_attempt'
  | 'duplicate_tab_detected'
  | 'connection_lost'
  | 'connection_restored'
  | 'instructor_extended_time'
  | 'instructor_paused_exam'
  | 'instructor_resumed_exam'
  | 'instructor_suspended_session'
  | 'instructor_resumed_session'
  | 'instructor_force_submitted'
  | 'instructor_disqualified'
  | 'instructor_updated_exam_config'
  | 'instructor_added_note'
  | 'student_submitted'
  | 'auto_submitted_violation'
  | 'exam_expired';

export interface SessionEvent {
  id: string;
  examId: string;
  submissionId?: string;
  sessionId?: string;
  studentReference?: string;
  type: SessionEventType;
  timestamp: string;
  actor: 'student' | 'instructor' | 'system';
  metadata?: Record<string, unknown>;
  countedAsViolation?: boolean;
}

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
  accessEnabled?: boolean;
  startsAt?: string;
  endsAt?: string;
  isPaused?: boolean;
  pausedAt?: string;
  totalPausedMs?: number;
  pausePolicy?: PausePolicy;
  globalExtensionMinutes?: number;
  heartbeatIntervalSeconds?: number;
  staleThresholdSeconds?: number;
  focusMode?: ExamFocusModeConfig;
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
  shortTitle?: string;
  instructions?: string[];
  responsePlaceholder?: string;
  suggestedWords?: string;
  maxCharacters?: number;
  codeSnippet?: string;
  codeLanguage?: 'html' | 'css' | 'html-css' | 'c';
  options?: Array<{ id: string; text: string }>; // isCorrect stripped!
  matchingPairs?: Array<{ id: string; left: string; right: string }>;
  orderingItems?: Array<{ id: string; text: string }>; // Scrambled order, canonical sequence stripped!
  starterCode?: string;
  starterHtml?: string;
  starterCss?: string;
  practicalCriteria?: Array<{ id: string; title?: string; description: string; marks: number }>;
}

export interface ExamAvailability {
  available: boolean;
  code?: 'unpublished' | 'disabled' | 'not_started' | 'window_ended';
  reason?: string;
}

export interface StudentExamSectionSummary {
  id: string;
  title: string;
  description?: string;
  order: number;
  questionCount: number;
  marks?: number;
}

export interface StudentExamSummary {
  examId: string;
  title: string;
  description: string;
  instructions: string;
  durationMinutes: number;
  totalMarks: number;
  questionCount: number;
  sections: StudentExamSectionSummary[];
  accessEnabled?: boolean;
  startsAt?: string;
  endsAt?: string;
  isPaused?: boolean;
  pausePolicy?: PausePolicy;
  focusMode?: ExamFocusModeConfig;
  availability?: ExamAvailability;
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
  accessEnabled?: boolean;
  startsAt?: string;
  endsAt?: string;
  isPaused?: boolean;
  pausePolicy?: PausePolicy;
  heartbeatIntervalSeconds?: number;
  staleThresholdSeconds?: number;
  focusMode?: ExamFocusModeConfig;
  availability?: ExamAvailability;
}

export type StudentVerificationStatus = 'pending' | 'verified';

export interface StudentProfile {
  id: string;
  fullName: string;
  enrollmentNumber: string;
  normalizedEnrollmentNumber: string;
  verificationStatus: StudentVerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubmissionListSummary {
  id: string;
  examId: string;
  isDemo?: boolean;
  examSessionId?: string;
  studentProfileId?: string;
  studentVerificationStatus?: StudentVerificationStatus;
  enrollmentNumber?: string;
  studentReference: string;
  studentName: string;
  studentEmail?: string;
  studentId?: string;
  startedAt: string;
  submittedAt?: string;
  status: ExamSubmission['status'];
  evaluationStatus?: ExamSubmission['evaluationStatus'];
  isPendingReview?: boolean;
  sessionStatus?: SessionStatus;
  flaggedForReview?: boolean;
  violationCount?: number;
  recoveryAuthorizedAt?: string;
  marksObtained?: number;
  autoMarksObtained?: number;
  manualMarksObtained?: number;
  totalMarks: number;
  percentage?: number;
  passed?: boolean;
  resultVersion?: number;
  publishedAt?: string;
}

export interface InstructorSubmissionExamMeta {
  id: string;
  title: string;
  sections: ExamSection[];
  passingPercentage?: number;
  status: ExamStatus;
}

export interface InstructorSubmissionAuditSummary {
  sectionSummaries: SectionBreakdownItem[];
  practicalQuestions: QuestionEvaluationResult[];
  descriptiveQuestions?: QuestionEvaluationResult[];
  objectiveQuestionCount: number;
}

export interface ExamBuilderQuestionSummary {
  id: string;
  domain: QuestionDomain;
  type: QuestionType;
  topic: string;
  marks: number;
  sourceFile: string;
  statementPreview: string;
}

export interface StudentDetails {
  studentName: string;
  studentEmail?: string;
  clientAttemptKey?: string;
  studentId?: string; // Optional alias maintained for report backward-compatibility
  enrollmentNumber?: string; // Student institutional roll/enrollment number on session entry
  examSessionId?: string; // Associated instructor-managed examination session ID
  authorizedAttemptSubmissionId?: string; // Internal server check when caller already holds valid attempt cookie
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
  isDemo?: boolean;
  examSessionId?: string;          // Instructor-managed session ID when registered via invitation
  studentProfileId?: string;       // Permanent canonical student identity UUID (public.students.id)
  studentVerificationStatus?: StudentVerificationStatus; // Joined verification badge from public.students
  enrollmentNumber?: string;       // Student enrollment/roll number when registered via invitation
  questionOrder?: Record<string, string[]>; // Per-attempt persisted shuffled question IDs per sectionId
  optionOrder?: Record<string, string[]>;   // Per-attempt persisted shuffled option IDs per MCQ questionId
  recoveryAuthorizedAt?: string;   // Timestamp when instructor approved cross-device attempt recovery
  recoveryAuthorizedBy?: string;   // Instructor ID who approved attempt recovery
  studentReference: string;        // Authoritative Student Reference Number (e.g. CI-2026-7KM9P)
  studentName: string;
  studentEmail?: string;
  studentId?: string;              // Mirrored to studentReference for report backward-compatibility
  clientAttemptKey?: string;       // Client-generated idempotency key to prevent duplicate attempts
  accessCodeHash?: string;         // Server-only scrypt hash of Private Access Code
  accessCodeSalt?: string;         // Server-only unique cryptographic salt
  attemptSecretHash?: string;      // Server-only SHA-256 hash binding HttpOnly ci_attempt_auth cookie
  startedAt: string;
  submittedAt?: string;
  deadlineAt: string;              // Server-authoritative submission deadline (equals effectiveDeadlineAt)
  sessionId?: string;              // Unique persistent session ID linked to this attempt
  sessionStatus?: SessionStatus;   // Authoritative live examination session lifecycle state
  originalDeadlineAt?: string;     // Initial deadline computed when attempt started
  effectiveDeadlineAt?: string;    // Current deadline after global/individual extensions and pause freezes
  lastHeartbeatAt?: string;
  lastActivityAt?: string;
  pausedAt?: string;
  pausedAccumulatedMs?: number;
  violationCount?: number;
  lastViolationAt?: string;
  lastViolationIncidentKey?: string;
  flaggedForReview?: boolean;
  rulesAcknowledgedAt?: string;
  fullscreenActive?: boolean;
  connectionStatus?: ConnectionStatus;
  activeTabToken?: string;
  suspensionReason?: string;
  disqualifiedReason?: string;
  disqualifiedAt?: string;
  disqualifiedBy?: string;
  forceSubmittedReason?: string;
  forceSubmittedAt?: string;
  forceSubmittedBy?: string;
  autoSubmittedReason?: string;
  interventions?: SessionIntervention[];
  instructorNotes?: InstructorSessionNote[];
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
  overallFeedback?: string;
  overallFeedbackUpdatedAt?: string;
  overallFeedbackBy?: string;
}

/**
 * Result returned exclusively upon initial registration.
 * Plaintext accessCode is returned ONLY ONCE for immediate candidate display.
 */
export interface RegistrationResult {
  submission: ExamSubmission;
  studentReference: string;
  accessCode: string;
  attemptSecret?: string;
  isExistingAttempt?: boolean;
}

export interface InstructorProfile {
  id: string;
  authUserId: string;
  displayName: string;
  email?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ExamSessionStatus = 'draft' | 'active' | 'closed';

export interface ExamSession {
  id: string;
  examId: string;
  instructorId: string;
  isDemo?: boolean;
  title?: string;
  accessTokenHash?: string;
  accessCodeHash?: string;
  durationMinutes: number;
  status: ExamSessionStatus;
  focusMode?: ExamFocusModeConfig;
  allowReentry?: boolean;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  closedAt?: string;
}

/**
 * Sanitized session projection exposed in the instructor workspace list.
 * NEVER includes accessTokenHash or accessCodeHash.
 */
export interface ExamSessionListItem {
  id: string;
  examId: string;
  isDemo?: boolean;
  examTitle: string;
  instructorId: string;
  instructorName: string;
  title?: string;
  durationMinutes: number;
  status: ExamSessionStatus;
  allowReentry: boolean;
  focusMode?: ExamFocusModeConfig;
  submissionCount: number;
  submittedCount: number;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  closedAt?: string;
}

export interface PublicSessionSummary {
  sessionId: string;
  examId: string;
  isDemo?: boolean;
  examTitle: string;
  examDescription: string;
  sessionTitle?: string;
  durationMinutes: number;
  instructorName: string;
  status: ExamSessionStatus;
  totalMarks: number;
  questionCount: number;
  focusMode?: ExamFocusModeConfig;
}

export interface CreateExamSessionInput {
  examId: string;
  title?: string;
  durationMinutes: number;
  allowReentry?: boolean;
  focusMode?: ExamFocusModeConfig;
}

export interface StartSessionCredentialsResult {
  session: ExamSessionListItem;
  invitationToken: string;
  invitationPath: string;
  accessCode: string;
}

export interface SessionJoinInput {
  fullName: string;
  enrollmentNumber: string;
  accessCode: string;
  clientAttemptKey?: string;
  authorizedAttemptSubmissionId?: string;
  authorizedAttemptSubmissionIds?: string[];
}

export interface SessionJoinResult {
  session: PublicSessionSummary;
  submission: ExamSubmission;
  studentReference: string;
  resultAccessCode: string;
  attemptSecret?: string;
  isExistingAttempt?: boolean;
  studentProfile?: StudentProfile;
}
