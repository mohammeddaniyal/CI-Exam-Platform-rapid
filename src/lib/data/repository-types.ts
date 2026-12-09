import type {
  CreateExamSessionInput,
  Exam,
  ExamBuilderQuestionSummary,
  ExamFocusModeConfig,
  ExamSection,
  ExamSession,
  ExamSessionListItem,
  ExamSessionStatus,
  ExamSubmission,
  InstructorProfile,
  InstructorSubmissionAuditSummary,
  InstructorSubmissionExamMeta,
  PausePolicy,
  PublicSessionSummary,
  SessionEvent,
  SessionEventType,
  SessionJoinInput,
  SessionJoinResult,
  SessionStatus,
  StartSessionCredentialsResult,
  StudentDetails,
  StudentExamSession,
  StudentExamSummary,
  StudentProfile,
  StudentVerificationStatus,
  SubmissionListSummary,
} from '@/types/exam';
import type { Question, SubmissionEvaluationReport } from '@/types/question';

export class ExamRepositoryError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ExamRepositoryError';
    this.status = status;
  }
}

export interface CreateExamInput {
  title: string;
  description: string;
  instructions: string;
  durationMinutes: number;
  passingPercentage?: number;
  allowPartialCredit?: boolean;
  status: Exam['status'];
  sections?: ExamSection[];
  questionIds?: string[];
  accessEnabled?: boolean;
  startsAt?: string;
  endsAt?: string;
  pausePolicy?: PausePolicy;
  heartbeatIntervalSeconds?: number;
  staleThresholdSeconds?: number;
  focusMode?: Partial<ExamFocusModeConfig>;
}

export interface UpdateExamConfigInput {
  title?: string;
  description?: string;
  instructions?: string;
  durationMinutes?: number;
  passingPercentage?: number;
  accessEnabled?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  pausePolicy?: PausePolicy;
  heartbeatIntervalSeconds?: number;
  staleThresholdSeconds?: number;
  focusMode?: Partial<ExamFocusModeConfig>;
  sections?: ExamSection[];
  questionIds?: string[];
  confirmStructuralChange?: boolean;
  structuralChangeReason?: string;
}

export interface SubmissionSessionSnapshot {
  submissionId: string;
  examId: string;
  sessionId: string;
  studentName: string;
  studentReference: string;
  sessionStatus: SessionStatus;
  connectionStatus: 'connected' | 'disconnected';
  startedAt: string;
  originalDeadlineAt: string;
  effectiveDeadlineAt: string;
  remainingSeconds: number;
  lastHeartbeatAt?: string;
  lastActivityAt?: string;
  violationCount: number;
  flaggedForReview: boolean;
  fullscreenActive: boolean;
  rulesAcknowledgedAt?: string;
  examPaused: boolean;
  pausePolicy: PausePolicy;
  heartbeatIntervalSeconds: number;
  focusMode: ExamFocusModeConfig;
  canEditAnswers: boolean;
  canSubmit: boolean;
  hasSubmitted: boolean;
  supersededByNewTab: boolean;
  sameActiveTab: boolean;
  suspensionReason?: string;
  disqualifiedReason?: string;
  forceSubmittedReason?: string;
  autoSubmittedReason?: string;
}

export interface MonitorBatchSessionSummary {
  id: string;
  examId: string;
  title?: string;
  instructorId: string;
  instructorName?: string;
  durationMinutes: number;
  status: ExamSessionStatus;
  startedAt?: string;
  closedAt?: string;
  isDemo?: boolean;
}

export interface ExamMonitorSessionRow {
  id: string;
  examId: string;
  examSessionId?: string;
  enrollmentNumber?: string;
  studentReference: string;
  studentName: string;
  studentEmail?: string;
  studentId?: string;
  clientAttemptKey?: string;
  startedAt: string;
  submittedAt?: string;
  deadlineAt: string;
  sessionId: string;
  sessionStatus: SessionStatus;
  connectionStatus: 'connected' | 'disconnected';
  originalDeadlineAt: string;
  effectiveDeadlineAt: string;
  remainingSeconds: number;
  lastHeartbeatAt?: string;
  lastActivityAt?: string;
  pausedAt?: string;
  pausedAccumulatedMs?: number;
  violationCount?: number;
  flaggedForReview?: boolean;
  rulesAcknowledgedAt?: string;
  fullscreenActive?: boolean;
  activeTabToken?: string;
  suspensionReason?: string;
  disqualifiedReason?: string;
  disqualifiedAt?: string;
  disqualifiedBy?: string;
  forceSubmittedReason?: string;
  forceSubmittedAt?: string;
  forceSubmittedBy?: string;
  autoSubmittedReason?: string;
  status: ExamSubmission['status'];
  evaluationStatus?: ExamSubmission['evaluationStatus'];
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
  answeredCount: number;
}

export interface ExamMonitorData {
  exam: Exam;
  config: ReturnType<typeof import('@/lib/session/session-engine').normalizeExamSessionConfig>;
  availability: ReturnType<typeof import('@/lib/session/session-engine').checkExamAvailability>;
  overview: {
    totalRegistered: number;
    startedCount: number;
    waitingCount: number;
    activeCount: number;
    pausedCount: number;
    disconnectedCount: number;
    suspendedCount: number;
    submittedCount: number;
    expiredCount: number;
    disqualifiedCount: number;
    withViolationsCount: number;
  };
  sessions: ExamMonitorSessionRow[];
  recentEvents: SessionEvent[];
  examSessions?: MonitorBatchSessionSummary[];
  selectedSession?: MonitorBatchSessionSummary | null;
}

export interface ExamSettingsSummaryData {
  exam: Exam;
  config: ReturnType<typeof import('@/lib/session/session-engine').normalizeExamSessionConfig>;
  availability: ReturnType<typeof import('@/lib/session/session-engine').checkExamAvailability>;
  overview: {
    totalRegistered: number;
    activeCount: number;
    pausedCount: number;
    suspendedCount: number;
  };
}

export interface InstructorSubmissionDetailData {
  submission: ExamSubmission;
  exam: InstructorSubmissionExamMeta;
  auditSummary: InstructorSubmissionAuditSummary | null;
  control: {
    submission: ExamSubmission;
    examId: string;
    snapshot: SubmissionSessionSnapshot;
    events: SessionEvent[];
    interventions: NonNullable<ExamSubmission['interventions']>;
    instructorNotes: NonNullable<ExamSubmission['instructorNotes']>;
  };
}

export interface ExamRepositoryAdapter {
  getAllQuestions(): Promise<Question[]>;
  getApprovedQuestions(): Promise<Question[]>;
  getActiveExamQuestions(): Promise<Question[]>;
  getUnusedBankQuestions(): Promise<Question[]>;
  getQuestionSelectionSummary(): Promise<any>;
  getQuestionById(id: string): Promise<Question | undefined>;

  listExams(): Promise<Exam[]>;
  getExamById(id: string): Promise<Exam | undefined>;
  getExam(id: string): Promise<Exam | undefined>;
  createExam(data: CreateExamInput): Promise<Exam>;
  publishExam(id: string): Promise<Exam>;
  updateExamConfig(id: string, updates: UpdateExamConfigInput): Promise<Exam>;
  pauseExam(id: string, reason?: string): Promise<{ exam: Exam; affectedCount: number }>;
  resumeExam(id: string, reason?: string): Promise<{ exam: Exam; affectedCount: number }>;
  extendExamGlobalTime(
    id: string,
    additionalMinutes: number,
    reason?: string
  ): Promise<{ exam: Exam; affectedCount: number }>;
  closeExam(id: string, reason?: string): Promise<Exam>;

  getStudentExamPayload(examId: string, submission?: ExamSubmission): Promise<StudentExamSession | null>;
  getStudentExamSummary(examId: string): Promise<StudentExamSummary | null>;

  startSubmission(
    examId: string,
    details: StudentDetails
  ): Promise<
    ExamSubmission & { accessCode: string; attemptSecret?: string; isExistingAttempt?: boolean }
  >;
  getSubmissionByReference(studentReference: string): Promise<ExamSubmission | undefined>;
  getSubmission(submissionId: string): Promise<ExamSubmission | undefined>;
  expireSessionIfElapsed(submissionId: string, nowMs?: number): Promise<ExamSubmission | undefined>;
  getSubmissionSessionSnapshot(
    submissionId: string,
    tabId?: string,
    nowMs?: number
  ): Promise<SubmissionSessionSnapshot>;

  enterSession(
    submissionId: string,
    options?: { tabId?: string; rulesAcknowledged?: boolean; fullscreenActive?: boolean }
  ): Promise<SubmissionSessionSnapshot>;
  recordHeartbeat(
    submissionId: string,
    options?: { tabId?: string; nowMs?: number }
  ): Promise<SubmissionSessionSnapshot>;
  claimSessionTab(submissionId: string, tabId: string): Promise<SubmissionSessionSnapshot>;
  recordFocusEvent(
    submissionId: string,
    input: {
      type:
        | 'tab_hidden'
        | 'tab_visible'
        | 'fullscreen_exited'
        | 'fullscreen_entered'
        | 'navigation_attempt';
      tabId?: string;
      incidentId?: string;
      trigger?: string;
      nowMs?: number;
    }
  ): Promise<{
    snapshot: SubmissionSessionSnapshot;
    countedViolation: boolean;
    autoSubmitted: boolean;
  }>;

  saveAnswer(
    submissionId: string,
    answer: { questionId: string; value: any; markedForReview?: boolean },
    options?: { tabId?: string }
  ): Promise<ExamSubmission>;
  finalizeSubmission(
    submissionId: string,
    options?: { tabId?: string }
  ): Promise<{ submission: ExamSubmission; report: SubmissionEvaluationReport }>;
  finalizeSubmissionIdempotent(
    submissionId: string,
    options?: { tabId?: string }
  ): Promise<{
    submission: ExamSubmission;
    report: SubmissionEvaluationReport;
    alreadySubmitted: boolean;
  }>;

  extendSessionTime(
    submissionId: string,
    additionalMinutes: number,
    reason: string
  ): Promise<ExamSubmission>;
  suspendSession(submissionId: string, reason: string): Promise<ExamSubmission>;
  resumeSession(submissionId: string, reason?: string): Promise<ExamSubmission>;
  forceSubmitSession(
    submissionId: string,
    reason?: string
  ): Promise<{ submission: ExamSubmission; report: SubmissionEvaluationReport; alreadyFinalized: boolean }>;
  disqualifySubmission(submissionId: string, reason: string): Promise<ExamSubmission>;
  addSessionNote(submissionId: string, noteText: string): Promise<ExamSubmission>;

  listSessionEvents(filter: {
    examId?: string;
    submissionId?: string;
    limit?: number;
    sortOrder?: 'asc' | 'desc';
  }): Promise<SessionEvent[]>;
  getExamMonitorData(
    examId: string,
    nowMs?: number,
    options?: { sessionId?: string }
  ): Promise<ExamMonitorData>;
  getExamSettingsSummary(examId: string, nowMs?: number): Promise<ExamSettingsSummaryData>;

  gradePracticalQuestion(
    submissionId: string,
    questionId: string,
    criteriaMarks: Record<string, number>,
    feedback?: string
  ): Promise<{ submission: ExamSubmission; report: SubmissionEvaluationReport }>;
  saveOverallFeedback(
    submissionId: string,
    overallFeedback: string,
    instructorId?: string
  ): Promise<{ submission: ExamSubmission; report: SubmissionEvaluationReport }>;
  finalizeGrading(submissionId: string): Promise<ExamSubmission>;
  publishResult(submissionId: string): Promise<ExamSubmission>;
  reopenResult(submissionId: string, reason?: string): Promise<ExamSubmission>;
  regenerateAccessCode(
    submissionId: string
  ): Promise<{ submission: ExamSubmission; newAccessCode: string }>;

  getEvaluationReport(submissionId: string): Promise<SubmissionEvaluationReport>;
  listAllSubmissions(): Promise<ExamSubmission[]>;
  listSubmissionsForExam(examId: string): Promise<ExamSubmission[]>;
  listSubmissionSummaries(examId?: string): Promise<SubmissionListSummary[]>;
  getInstructorSubmissionDetailData(
    submissionId: string
  ): Promise<InstructorSubmissionDetailData | null>;
  listApprovedQuestionBankSummaries(): Promise<ExamBuilderQuestionSummary[]>;

  listInstructors(): Promise<InstructorProfile[]>;
  getInstructorById(id: string): Promise<InstructorProfile | undefined>;
  createExamSession(input: CreateExamSessionInput, instructorId: string): Promise<ExamSessionListItem>;
  listExamSessions(filter?: { examId?: string; instructorId?: string }): Promise<ExamSessionListItem[]>;
  getExamSession(sessionId: string): Promise<ExamSession | undefined>;
  getExamSessionDetailForInstructor(
    sessionId: string,
    instructorId: string
  ): Promise<{ session: ExamSessionListItem; submissions: SubmissionListSummary[] } | null>;
  startExamSession(sessionId: string, instructorId: string): Promise<StartSessionCredentialsResult>;
  regenerateExamSessionCredentials(
    sessionId: string,
    instructorId: string
  ): Promise<StartSessionCredentialsResult>;
  closeExamSession(sessionId: string, instructorId: string): Promise<ExamSessionListItem>;
  getPublicSessionByToken(invitationToken: string): Promise<PublicSessionSummary | null>;
  joinExamSessionWithCode(
    invitationToken: string,
    input: SessionJoinInput
  ): Promise<SessionJoinResult>;

  listStudentProfiles(filter?: {
    verificationStatus?: StudentVerificationStatus;
  }): Promise<StudentProfile[]>;
  getStudentProfileById(studentId: string): Promise<StudentProfile | undefined>;
  getStudentProfileByEnrollment(enrollmentNumber: string): Promise<StudentProfile | undefined>;
  verifyStudentIdentity(
    studentId: string,
    instructorId: string,
    status: StudentVerificationStatus
  ): Promise<StudentProfile>;
  authorizeAttemptRecovery(submissionId: string, instructorId: string): Promise<ExamSubmission>;

  resetSubmissions(): Promise<void>;
  resetExamsToDefault(): Promise<void>;
}

export type RepositoryEventType = SessionEventType;
