import fs from 'fs';
import path from 'path';
import { Question, StudentAnswer } from '@/types/question';
import {
  Exam,
  ExamBuilderQuestionSummary,
  ExamSection,
  ExamSubmission,
  SessionEvent,
  SessionEventType,
  SessionStatus,
  StudentDetails,
  StudentExamSession,
  StudentExamSummary,
  SubmissionListSummary,
  getAllQuestionIds,
} from '@/types/exam';
import {
  DEFAULT_FOCUS_MODE_CONFIG,
  DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
  DEFAULT_STALE_THRESHOLD_SECONDS,
  SAVE_GRACE_PERIOD_MS,
  VIOLATION_DEDUP_WINDOW_MS,
  assertValidSessionTransition,
  checkExamAvailability,
  computeDerivedSessionState,
  isTerminalSessionStatus,
  normalizeExamSessionConfig,
  resolveStoredSessionStatus,
} from '@/lib/session/session-engine';
import { ACTIVE_EXAM_DURATION_MINUTES } from '@/data/exam-blueprint';
import { SAMPLE_QUESTIONS } from '@/data/sample-questions';
import {
  generatePrivateAccessCode,
  generateStudentReference,
  hashAccessCode,
  normalizeStudentReference,
} from '@/lib/security/credentials';
import { generateAttemptSecret } from '@/lib/security/student-attempt-auth';
import {
  CreateExamInput,
  ExamMonitorData,
  ExamMonitorSessionRow,
  ExamRepositoryAdapter,
  ExamRepositoryError,
  ExamSettingsSummaryData,
  InstructorSubmissionDetailData,
  SubmissionSessionSnapshot,
  UpdateExamConfigInput,
} from '../repository-types';
import {
  assertActiveTabOwnership,
  buildApprovedQuestionBankSummaries,
  buildDefaultExamDefinition,
  buildInstructorSubmissionDetailPayload,
  buildQuestionSelectionSummaryPayload,
  buildSessionSnapshotFromState,
  buildStudentExamPayloadFromExam,
  buildStudentExamSummaryFromExam,
  buildSubmissionListSummary,
  computeMonitorOverview,
  evaluateSubmissionAgainstExam,
  filterActiveExamQuestions,
  filterUnusedBankQuestions,
  generateRepositoryId,
  getMissingPracticalGradeIds,
  hasDefaultExamBlueprintMismatch,
  resolveFocusConfig,
  validateAndSanitizeStudentAnswer,
  DEFAULT_EXAM_ID,
} from '../repository-helpers';

interface LocalGlobalStores {
  questionsStore: Map<string, Question>;
  examsStore: Map<string, Exam>;
  submissionsStore: Map<string, ExamSubmission>;
  sessionEventsStore: SessionEvent[];
  initialized: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var __codeImpactExamStores: LocalGlobalStores | undefined;
}

function getLocalStores(): LocalGlobalStores {
  if (!global.__codeImpactExamStores) {
    global.__codeImpactExamStores = {
      questionsStore: new Map(),
      examsStore: new Map(),
      submissionsStore: new Map(),
      sessionEventsStore: [],
      initialized: false,
    };
  }
  return global.__codeImpactExamStores;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');
const EXAMS_FILE = path.join(DATA_DIR, 'exams.json');
const SESSION_EVENTS_FILE = path.join(DATA_DIR, 'session-events.json');

export class LocalFileExamAdapter implements ExamRepositoryAdapter {
  private readonly persistToDisk: boolean;

  constructor(options: { persistToDisk: boolean }) {
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
      throw new Error(
        'SECURITY ERROR: Local file/memory repository adapter cannot run in production.'
      );
    }
    this.persistToDisk = options.persistToDisk && !process.env.VITEST;
  }

  private get stores(): LocalGlobalStores {
    return getLocalStores();
  }

  private ensureDataDir(): boolean {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      return true;
    } catch {
      return false;
    }
  }

  private writeJsonAtomic(filePath: string, payload: unknown): void {
    if (!this.persistToDisk) return;
    if (this.ensureDataDir()) {
      const tmpPath = `${filePath}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload), 'utf-8');
      fs.renameSync(tmpPath, filePath);
    }
  }

  private persistSubmissions(): void {
    if (!this.persistToDisk) return;
    try {
      this.writeJsonAtomic(SUBMISSIONS_FILE, Array.from(this.stores.submissionsStore.entries()));
    } catch {
      // Development fallback
    }
  }

  private persistExams(): void {
    if (!this.persistToDisk) return;
    try {
      this.writeJsonAtomic(EXAMS_FILE, Array.from(this.stores.examsStore.entries()));
    } catch {
      // Development fallback
    }
  }

  private persistSessionEvents(): void {
    if (!this.persistToDisk) return;
    try {
      this.writeJsonAtomic(SESSION_EVENTS_FILE, this.stores.sessionEventsStore);
    } catch {
      // Development fallback
    }
  }

  private loadPersistedData(): void {
    if (!this.persistToDisk) return;

    try {
      if (fs.existsSync(SUBMISSIONS_FILE)) {
        const data = fs.readFileSync(SUBMISSIONS_FILE, 'utf-8');
        const entries: [string, ExamSubmission][] = JSON.parse(data);
        for (const [k, v] of entries) {
          if (!v.studentReference) {
            v.studentReference = v.studentId || generateStudentReference();
          }
          if (!v.sessionId) {
            v.sessionId = `sess-${v.id}`;
          }
          if (!v.originalDeadlineAt) {
            v.originalDeadlineAt = v.deadlineAt;
          }
          if (!v.effectiveDeadlineAt) {
            v.effectiveDeadlineAt = v.deadlineAt;
          }
          this.stores.submissionsStore.set(k, v);
        }
      }
    } catch {
      // Ignore empty/corrupt local cache
    }

    try {
      if (fs.existsSync(EXAMS_FILE)) {
        const data = fs.readFileSync(EXAMS_FILE, 'utf-8');
        const entries: [string, Exam][] = JSON.parse(data);
        for (const [k, v] of entries) {
          this.stores.examsStore.set(k, v);
        }
      }
    } catch {
      // Ignore empty/corrupt local cache
    }

    try {
      if (fs.existsSync(SESSION_EVENTS_FILE)) {
        const data = fs.readFileSync(SESSION_EVENTS_FILE, 'utf-8');
        const loaded: SessionEvent[] = JSON.parse(data);
        if (Array.isArray(loaded)) {
          this.stores.sessionEventsStore.length = 0;
          this.stores.sessionEventsStore.push(...loaded);
        }
      }
    } catch {
      // Ignore empty/corrupt local cache
    }
  }

  private seedData(): void {
    const s = this.stores;
    if (s.questionsStore.size === 0) {
      for (const q of SAMPLE_QUESTIONS) {
        s.questionsStore.set(q.id, { ...q });
      }
    }

    if (!s.initialized) {
      this.loadPersistedData();
      s.initialized = true;
    }

    const existingDefault = s.examsStore.get(DEFAULT_EXAM_ID);
    if (hasDefaultExamBlueprintMismatch(existingDefault)) {
      const defaultExam = buildDefaultExamDefinition(s.questionsStore, existingDefault);
      s.examsStore.set(DEFAULT_EXAM_ID, defaultExam);
      this.persistExams();
    }
  }

  private appendSessionEvent(params: {
    examId: string;
    submissionId?: string;
    sessionId?: string;
    studentReference?: string;
    type: SessionEventType;
    actor: 'student' | 'instructor' | 'system';
    metadata?: Record<string, unknown>;
    countedAsViolation?: boolean;
  }): SessionEvent {
    const evt: SessionEvent = {
      id: `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      examId: params.examId,
      submissionId: params.submissionId,
      sessionId: params.sessionId,
      studentReference: params.studentReference,
      type: params.type,
      timestamp: new Date().toISOString(),
      actor: params.actor,
      metadata: params.metadata,
      countedAsViolation: params.countedAsViolation,
    };
    this.stores.sessionEventsStore.push(evt);
    this.persistSessionEvents();
    return evt;
  }

  private finalizeAttemptInternal(
    sub: ExamSubmission,
    exam: Exam,
    targetSessionStatus: 'submitted' | 'force_submitted' | 'expired' | 'disqualified',
    eventType: SessionEventType,
    actor: 'student' | 'instructor' | 'system',
    options?: {
      submittedAtIso?: string;
      eventMetadata?: Record<string, unknown>;
    }
  ) {
    const now = new Date();
    const started = new Date(sub.startedAt);
    const timeUsedSeconds = Math.max(1, Math.round((now.getTime() - started.getTime()) / 1000));
    const report = evaluateSubmissionAgainstExam(sub, exam, this.stores.questionsStore);

    const resolvedSubmittedAt = options?.submittedAtIso || now.toISOString();
    sub.submittedAt = sub.submittedAt || resolvedSubmittedAt;
    sub.status = 'evaluated';
    sub.sessionStatus = targetSessionStatus;
    sub.connectionStatus = 'disconnected';
    sub.lastActivityAt = resolvedSubmittedAt;
    sub.evaluationStatus = report.evaluationStatus;
    sub.isPendingReview = report.isPendingReview;
    sub.timeUsedSeconds = timeUsedSeconds;
    sub.marksObtained = report.marksObtained;
    sub.autoMarksObtained = report.autoMarksObtained;
    sub.manualMarksObtained = report.manualMarksObtained;
    sub.percentage = report.percentage;
    sub.passed = targetSessionStatus === 'disqualified' ? false : report.passed;

    this.stores.submissionsStore.set(sub.id, sub);
    this.persistSubmissions();

    this.appendSessionEvent({
      examId: exam.id,
      submissionId: sub.id,
      sessionId: sub.sessionId || `sess-${sub.id}`,
      studentReference: sub.studentReference,
      type: eventType,
      actor,
      metadata: options?.eventMetadata,
    });

    return { submission: sub, report };
  }

  async getAllQuestions(): Promise<Question[]> {
    this.seedData();
    return Array.from(this.stores.questionsStore.values());
  }

  async getApprovedQuestions(): Promise<Question[]> {
    this.seedData();
    return Array.from(this.stores.questionsStore.values()).filter((q) => q.status === 'approved');
  }

  async getActiveExamQuestions(): Promise<Question[]> {
    this.seedData();
    return filterActiveExamQuestions(Array.from(this.stores.questionsStore.values()));
  }

  async getUnusedBankQuestions(): Promise<Question[]> {
    this.seedData();
    return filterUnusedBankQuestions(Array.from(this.stores.questionsStore.values()));
  }

  async getQuestionSelectionSummary() {
    this.seedData();
    return buildQuestionSelectionSummaryPayload(Array.from(this.stores.questionsStore.values()));
  }

  async getQuestionById(id: string): Promise<Question | undefined> {
    this.seedData();
    return this.stores.questionsStore.get(id);
  }

  async listExams(): Promise<Exam[]> {
    this.seedData();
    return Array.from(this.stores.examsStore.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async getExamById(id: string): Promise<Exam | undefined> {
    this.seedData();
    return this.stores.examsStore.get(id);
  }

  async getExam(id: string): Promise<Exam | undefined> {
    return this.getExamById(id);
  }

  async createExam(data: CreateExamInput): Promise<Exam> {
    this.seedData();
    const id = `exam-${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    let sections: ExamSection[];
    let allQuestionIds: string[];

    if (data.sections && Array.isArray(data.sections) && data.sections.length > 0) {
      sections = data.sections;
      allQuestionIds = sections.flatMap((s) => s.questionIds);
    } else if (data.questionIds && Array.isArray(data.questionIds)) {
      allQuestionIds = data.questionIds;
      sections = [
        {
          id: 'sec-general',
          title: 'General Assessment',
          order: 1,
          questionIds: data.questionIds,
        },
      ];
    } else {
      throw new Error('Examination must contain at least one section or question list.');
    }

    for (const qId of allQuestionIds) {
      const q = this.stores.questionsStore.get(qId);
      if (!q) throw new Error(`Question ${qId} does not exist.`);
      if (q.status !== 'approved') {
        throw new Error(`Question ${qId} is not approved and cannot be added to an exam.`);
      }
    }

    const totalMarks = allQuestionIds.reduce(
      (sum, qId) => sum + (this.stores.questionsStore.get(qId)?.marks || 0),
      0
    );

    const populatedSections: ExamSection[] = sections.map((s, idx) => ({
      ...s,
      order: s.order ?? idx + 1,
      marks:
        s.marks !== undefined
          ? s.marks
          : s.questionIds.reduce(
              (sum, qId) => sum + (this.stores.questionsStore.get(qId)?.marks || 0),
              0
            ),
    }));

    const exam: Exam = {
      id,
      title: data.title,
      description: data.description,
      instructions: data.instructions,
      durationMinutes: data.durationMinutes,
      passingPercentage: data.passingPercentage,
      allowPartialCredit: data.allowPartialCredit ?? false,
      status: data.status,
      sections: populatedSections,
      questionIds: allQuestionIds,
      totalMarks,
      createdAt: now,
      updatedAt: now,
      publishedAt: data.status === 'published' ? now : undefined,
      accessEnabled: data.accessEnabled ?? true,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      isPaused: false,
      totalPausedMs: 0,
      pausePolicy: data.pausePolicy ?? 'freeze_timer',
      globalExtensionMinutes: 0,
      heartbeatIntervalSeconds: data.heartbeatIntervalSeconds ?? DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
      staleThresholdSeconds: data.staleThresholdSeconds ?? DEFAULT_STALE_THRESHOLD_SECONDS,
      focusMode: resolveFocusConfig(data.focusMode),
    };

    this.stores.examsStore.set(id, exam);
    this.persistExams();
    return exam;
  }

  async publishExam(id: string): Promise<Exam> {
    this.seedData();
    const exam = this.stores.examsStore.get(id);
    if (!exam) throw new Error(`Examination ${id} not found.`);
    if (getAllQuestionIds(exam).length === 0) {
      throw new Error('Cannot publish an examination with no questions.');
    }

    const updated: Exam = {
      ...exam,
      status: 'published',
      accessEnabled: exam.accessEnabled ?? true,
      publishedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.stores.examsStore.set(id, updated);
    this.persistExams();
    return updated;
  }

  async updateExamConfig(id: string, updates: UpdateExamConfigInput): Promise<Exam> {
    this.seedData();
    const exam = this.stores.examsStore.get(id);
    if (!exam) throw new Error(`Examination ${id} not found.`);

    const existingSubmissions = Array.from(this.stores.submissionsStore.values()).filter(
      (s) => s.examId === id
    );
    const hasStartedAttempts = existingSubmissions.length > 0;
    const isStructuralAttempt = updates.sections !== undefined || updates.questionIds !== undefined;

    if (hasStartedAttempts && isStructuralAttempt) {
      if (
        !exam.isPaused ||
        !updates.confirmStructuralChange ||
        !updates.structuralChangeReason?.trim()
      ) {
        throw new Error(
          'Structural edits (questions, options, marks, sections) are locked after students start. Pause the examination globally and provide explicit confirmation and reason.'
        );
      }
    }

    const nextConfig = normalizeExamSessionConfig(exam);
    const updatedFocus = resolveFocusConfig(updates.focusMode, nextConfig.focusMode);

    if (
      updates.durationMinutes !== undefined &&
      (!Number.isFinite(updates.durationMinutes) || updates.durationMinutes < 1)
    ) {
      throw new Error('Duration must be at least 1 minute.');
    }

    if (
      updates.startsAt &&
      updates.endsAt &&
      new Date(updates.startsAt).getTime() >= new Date(updates.endsAt).getTime()
    ) {
      throw new Error('Availability start time must be earlier than end time.');
    }

    let nextSections = exam.sections;
    let nextQuestionIds = exam.questionIds;
    let nextTotalMarks = exam.totalMarks;

    if (isStructuralAttempt) {
      const candidateQIds = updates.sections
        ? updates.sections.flatMap((s) => s.questionIds)
        : updates.questionIds || [];
      if (candidateQIds.length === 0) {
        throw new Error('Examination must retain at least one question.');
      }
      for (const qId of candidateQIds) {
        const q = this.stores.questionsStore.get(qId);
        if (!q || q.status !== 'approved') {
          throw new Error(`Question ${qId} is missing or not approved.`);
        }
      }
      nextQuestionIds = candidateQIds;
      nextSections = updates.sections
        ? updates.sections.map((s, idx) => ({
            ...s,
            order: s.order ?? idx + 1,
            marks: s.questionIds.reduce(
              (sum, qId) => sum + (this.stores.questionsStore.get(qId)?.marks || 0),
              0
            ),
          }))
        : [
            {
              id: 'sec-general',
              title: 'General Assessment',
              order: 1,
              questionIds: candidateQIds,
              marks: candidateQIds.reduce(
                (sum, qId) => sum + (this.stores.questionsStore.get(qId)?.marks || 0),
                0
              ),
            },
          ];
      nextTotalMarks = candidateQIds.reduce(
        (sum, qId) => sum + (this.stores.questionsStore.get(qId)?.marks || 0),
        0
      );
    }

    const updated: Exam = {
      ...exam,
      title: updates.title !== undefined && updates.title.trim() ? updates.title.trim() : exam.title,
      description: updates.description !== undefined ? updates.description : exam.description,
      instructions: updates.instructions !== undefined ? updates.instructions : exam.instructions,
      durationMinutes:
        updates.durationMinutes !== undefined
          ? Math.round(updates.durationMinutes)
          : exam.durationMinutes,
      passingPercentage:
        updates.passingPercentage !== undefined ? updates.passingPercentage : exam.passingPercentage,
      accessEnabled:
        updates.accessEnabled !== undefined ? updates.accessEnabled : nextConfig.accessEnabled,
      startsAt: updates.startsAt === null ? undefined : (updates.startsAt ?? exam.startsAt),
      endsAt: updates.endsAt === null ? undefined : (updates.endsAt ?? exam.endsAt),
      pausePolicy: updates.pausePolicy ?? nextConfig.pausePolicy,
      heartbeatIntervalSeconds:
        updates.heartbeatIntervalSeconds !== undefined
          ? Math.max(10, Math.round(updates.heartbeatIntervalSeconds))
          : nextConfig.heartbeatIntervalSeconds,
      staleThresholdSeconds:
        updates.staleThresholdSeconds !== undefined
          ? Math.max(20, Math.round(updates.staleThresholdSeconds))
          : nextConfig.staleThresholdSeconds,
      focusMode: updatedFocus,
      sections: nextSections,
      questionIds: nextQuestionIds,
      totalMarks: nextTotalMarks,
      updatedAt: new Date().toISOString(),
    };

    this.stores.examsStore.set(id, updated);
    this.persistExams();

    this.appendSessionEvent({
      examId: id,
      type: 'instructor_updated_exam_config',
      actor: 'instructor',
      metadata: {
        durationMinutes: updated.durationMinutes,
        accessEnabled: updated.accessEnabled,
        startsAt: updated.startsAt,
        endsAt: updated.endsAt,
        pausePolicy: updated.pausePolicy,
        focusMode: updated.focusMode,
        structuralChange: isStructuralAttempt,
        reason: updates.structuralChangeReason?.trim() || 'Updated examination configuration',
      },
    });

    return updated;
  }

  async pauseExam(id: string, reason = 'Instructor paused examination') {
    this.seedData();
    const exam = this.stores.examsStore.get(id);
    if (!exam) throw new Error(`Examination ${id} not found.`);
    if (exam.isPaused) return { exam, affectedCount: 0 };

    const nowIso = new Date().toISOString();
    const updatedExam: Exam = { ...exam, isPaused: true, pausedAt: nowIso, updatedAt: nowIso };
    this.stores.examsStore.set(id, updatedExam);
    this.persistExams();

    let affectedCount = 0;
    for (const sub of this.stores.submissionsStore.values()) {
      if (sub.examId !== id) continue;
      const cur = resolveStoredSessionStatus(sub);
      if (cur === 'waiting' || cur === 'active' || cur === 'disconnected') {
        assertValidSessionTransition(cur, 'paused', 'pause examination');
        sub.sessionStatus = 'paused';
        sub.pausedAt = sub.pausedAt || nowIso;
        sub.interventions = sub.interventions || [];
        sub.interventions.push({
          id: `int-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'pause_exam',
          actor: 'instructor',
          reason: reason.trim() || 'Global examination pause',
          timestamp: nowIso,
        });
        this.stores.submissionsStore.set(sub.id, sub);
        affectedCount++;
      }
    }
    if (affectedCount > 0) this.persistSubmissions();

    this.appendSessionEvent({
      examId: id,
      type: 'instructor_paused_exam',
      actor: 'instructor',
      metadata: { reason: reason.trim() || 'Global examination pause', affectedCount },
    });

    return { exam: updatedExam, affectedCount };
  }

  async resumeExam(id: string, reason = 'Instructor resumed examination') {
    this.seedData();
    const exam = this.stores.examsStore.get(id);
    if (!exam) throw new Error(`Examination ${id} not found.`);
    if (!exam.isPaused) return { exam, affectedCount: 0 };

    const now = new Date();
    const nowIso = now.toISOString();
    const config = normalizeExamSessionConfig(exam);
    const pauseDeltaMs = exam.pausedAt
      ? Math.max(0, now.getTime() - new Date(exam.pausedAt).getTime())
      : 0;

    const updatedExam: Exam = {
      ...exam,
      isPaused: false,
      pausedAt: undefined,
      totalPausedMs:
        (exam.totalPausedMs ?? 0) + (config.pausePolicy === 'freeze_timer' ? pauseDeltaMs : 0),
      updatedAt: nowIso,
    };
    this.stores.examsStore.set(id, updatedExam);
    this.persistExams();

    let affectedCount = 0;
    for (const sub of this.stores.submissionsStore.values()) {
      if (sub.examId !== id) continue;
      const cur = resolveStoredSessionStatus(sub);
      if (cur === 'paused') {
        const nextStatus: SessionStatus =
          sub.lastHeartbeatAt || Object.keys(sub.answers || {}).length > 0 ? 'active' : 'waiting';
        assertValidSessionTransition('paused', nextStatus, 'resume examination');
        const prevDeadline = sub.effectiveDeadlineAt || sub.deadlineAt;
        let nextDeadline = prevDeadline;
        if (config.pausePolicy === 'freeze_timer' && pauseDeltaMs > 0) {
          const baseMs = new Date(prevDeadline).getTime();
          nextDeadline = new Date(baseMs + pauseDeltaMs).toISOString();
          sub.effectiveDeadlineAt = nextDeadline;
          sub.deadlineAt = nextDeadline;
          sub.pausedAccumulatedMs = (sub.pausedAccumulatedMs ?? 0) + pauseDeltaMs;
        }
        sub.pausedAt = undefined;
        sub.sessionStatus = nextStatus;
        sub.lastHeartbeatAt = sub.lastHeartbeatAt ? nowIso : undefined;
        sub.interventions = sub.interventions || [];
        sub.interventions.push({
          id: `int-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'resume_exam',
          actor: 'instructor',
          reason: reason.trim() || 'Global examination resume',
          previousDeadline: prevDeadline,
          newDeadline: nextDeadline,
          timestamp: nowIso,
        });
        this.stores.submissionsStore.set(sub.id, sub);
        affectedCount++;
      }
    }
    if (affectedCount > 0) this.persistSubmissions();

    this.appendSessionEvent({
      examId: id,
      type: 'instructor_resumed_exam',
      actor: 'instructor',
      metadata: {
        reason: reason.trim() || 'Global examination resume',
        pausePolicy: config.pausePolicy,
        pauseDeltaSeconds: Math.round(pauseDeltaMs / 1000),
        affectedCount,
      },
    });

    return { exam: updatedExam, affectedCount };
  }

  async extendExamGlobalTime(
    id: string,
    additionalMinutes: number,
    reason = 'Global time extension granted by instructor'
  ) {
    this.seedData();
    const exam = this.stores.examsStore.get(id);
    if (!exam) throw new Error(`Examination ${id} not found.`);
    if (!Number.isFinite(additionalMinutes) || additionalMinutes <= 0 || additionalMinutes > 240) {
      throw new Error('Additional time must be between 1 and 240 minutes.');
    }
    if (!reason || reason.trim().length === 0) {
      throw new Error('A reason is required when extending examination time.');
    }

    const deltaMs = Math.round(additionalMinutes * 60 * 1000);
    const nowIso = new Date().toISOString();
    const trimmedReason = reason.trim();

    const updatedExam: Exam = {
      ...exam,
      durationMinutes: exam.durationMinutes + Math.round(additionalMinutes),
      globalExtensionMinutes: (exam.globalExtensionMinutes ?? 0) + Math.round(additionalMinutes),
      updatedAt: nowIso,
    };
    this.stores.examsStore.set(id, updatedExam);
    this.persistExams();

    let affectedCount = 0;
    for (const sub of this.stores.submissionsStore.values()) {
      if (sub.examId !== id) continue;
      const cur = resolveStoredSessionStatus(sub);
      if (isTerminalSessionStatus(cur)) continue;

      const previousDeadline = sub.effectiveDeadlineAt || sub.deadlineAt;
      const newDeadline = new Date(new Date(previousDeadline).getTime() + deltaMs).toISOString();
      sub.effectiveDeadlineAt = newDeadline;
      sub.deadlineAt = newDeadline;
      sub.interventions = sub.interventions || [];
      sub.interventions.push({
        id: `int-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'global_extend_time',
        actor: 'instructor',
        additionalMinutes: Math.round(additionalMinutes),
        previousDeadline,
        newDeadline,
        reason: trimmedReason,
        timestamp: nowIso,
      });
      this.stores.submissionsStore.set(sub.id, sub);
      affectedCount++;
    }
    if (affectedCount > 0) this.persistSubmissions();

    this.appendSessionEvent({
      examId: id,
      type: 'instructor_extended_time',
      actor: 'instructor',
      metadata: {
        scope: 'global',
        additionalMinutes: Math.round(additionalMinutes),
        reason: trimmedReason,
        affectedCount,
      },
    });

    return { exam: updatedExam, affectedCount };
  }

  async closeExam(id: string, reason = 'Examination closed by instructor'): Promise<Exam> {
    this.seedData();
    const exam = this.stores.examsStore.get(id);
    if (!exam) throw new Error(`Examination ${id} not found.`);
    const nowIso = new Date().toISOString();
    const updated: Exam = {
      ...exam,
      status: 'closed',
      accessEnabled: false,
      closedAt: nowIso,
      updatedAt: nowIso,
    };
    this.stores.examsStore.set(id, updated);
    this.persistExams();
    this.appendSessionEvent({
      examId: id,
      type: 'instructor_updated_exam_config',
      actor: 'instructor',
      metadata: { status: 'closed', accessEnabled: false, reason },
    });
    return updated;
  }

  async getStudentExamPayload(examId: string): Promise<StudentExamSession | null> {
    this.seedData();
    const exam = this.stores.examsStore.get(examId);
    if (!exam) return null;
    return buildStudentExamPayloadFromExam(exam, this.stores.questionsStore);
  }

  async getStudentExamSummary(examId: string): Promise<StudentExamSummary | null> {
    this.seedData();
    const exam = this.stores.examsStore.get(examId);
    if (!exam) return null;
    return buildStudentExamSummaryFromExam(exam);
  }

  async startSubmission(examId: string, details: StudentDetails) {
    this.seedData();
    const exam = this.stores.examsStore.get(examId);
    if (!exam || exam.status !== 'published') {
      throw new Error('Examination is not available for submission.');
    }

    if (!details.studentName || details.studentName.trim().length === 0) {
      throw new Error('Student name is required to begin the examination.');
    }

    if (details.clientAttemptKey) {
      for (const existing of this.stores.submissionsStore.values()) {
        if (
          existing.examId === examId &&
          existing.clientAttemptKey === details.clientAttemptKey &&
          existing.status === 'in_progress' &&
          !isTerminalSessionStatus(resolveStoredSessionStatus(existing))
        ) {
          if (details.authorizedAttemptSubmissionId === existing.id) {
            return { ...existing, accessCode: '', isExistingAttempt: true };
          }

          const isUnenteredWaitingAttempt =
            resolveStoredSessionStatus(existing) === 'waiting' &&
            !existing.activeTabToken &&
            !existing.rulesAcknowledgedAt &&
            details.clientAttemptKey.trim().length >= 12;

          if (isUnenteredWaitingAttempt) {
            const { attemptSecret, attemptSecretHash } = generateAttemptSecret();
            existing.attemptSecretHash = attemptSecretHash;
            this.stores.submissionsStore.set(existing.id, existing);
            this.persistSubmissions();
            return { ...existing, accessCode: '', attemptSecret, isExistingAttempt: true };
          }

          throw new ExamRepositoryError(
            'An active examination session already exists for this attempt. Please resume from your original browser session.',
            409
          );
        }
      }
    }

    const availability = checkExamAvailability(exam);
    if (!availability.available) {
      throw new Error(availability.reason || 'Examination access is currently unavailable.');
    }

    let studentReference = '';
    for (let i = 0; i < 15; i++) {
      const candidate = generateStudentReference();
      let collision = false;
      for (const s of this.stores.submissionsStore.values()) {
        if (s.studentReference === candidate) {
          collision = true;
          break;
        }
      }
      if (!collision) {
        studentReference = candidate;
        break;
      }
    }

    if (!studentReference) {
      throw new Error('Failed to generate unique Student Reference Number. Please retry.');
    }

    const accessCode = generatePrivateAccessCode();
    const [{ hash: accessCodeHash, salt: accessCodeSalt }, { attemptSecret, attemptSecretHash }] =
      await Promise.all([hashAccessCode(accessCode), Promise.resolve(generateAttemptSecret())]);

    const submissionId = generateRepositoryId('sub');
    const sessionId = `sess-${submissionId}`;
    const now = new Date();
    const nowIso = now.toISOString();
    const deadlineIso = new Date(now.getTime() + exam.durationMinutes * 60 * 1000).toISOString();

    const submission: ExamSubmission = {
      id: submissionId,
      examId,
      studentReference,
      studentName: details.studentName.trim(),
      studentEmail: details.studentEmail?.trim(),
      studentId: studentReference,
      clientAttemptKey: details.clientAttemptKey,
      accessCodeHash,
      accessCodeSalt,
      attemptSecretHash,
      startedAt: nowIso,
      deadlineAt: deadlineIso,
      originalDeadlineAt: deadlineIso,
      effectiveDeadlineAt: deadlineIso,
      sessionId,
      sessionStatus: exam.isPaused ? 'paused' : 'waiting',
      connectionStatus: 'connected',
      pausedAccumulatedMs: 0,
      violationCount: 0,
      flaggedForReview: false,
      interventions: [],
      instructorNotes: [],
      answers: {},
      status: 'in_progress',
      totalMarks: exam.totalMarks,
    };

    this.stores.submissionsStore.set(submissionId, submission);
    this.persistSubmissions();

    this.appendSessionEvent({
      examId,
      submissionId,
      sessionId,
      studentReference,
      type: 'student_entered',
      actor: 'student',
      metadata: { studentName: submission.studentName },
    });

    return { ...submission, accessCode, attemptSecret };
  }

  async getSubmissionByReference(studentReference: string): Promise<ExamSubmission | undefined> {
    this.seedData();
    const normalized = normalizeStudentReference(studentReference);
    for (const sub of this.stores.submissionsStore.values()) {
      if (normalizeStudentReference(sub.studentReference || sub.studentId || '') === normalized) {
        return sub;
      }
    }
    return undefined;
  }

  async getSubmission(submissionId: string): Promise<ExamSubmission | undefined> {
    this.seedData();
    let sub = this.stores.submissionsStore.get(submissionId);
    if (!sub) {
      this.loadPersistedData();
      sub = this.stores.submissionsStore.get(submissionId);
    }
    return sub;
  }

  async expireSessionIfElapsed(
    submissionId: string,
    nowMs = Date.now()
  ): Promise<ExamSubmission | undefined> {
    const sub = await this.getSubmission(submissionId);
    if (!sub) return undefined;
    const exam = this.stores.examsStore.get(sub.examId);
    if (!exam) return sub;

    const storedStatus = resolveStoredSessionStatus(sub);
    if (isTerminalSessionStatus(storedStatus) || exam.isPaused || storedStatus === 'suspended') {
      return sub;
    }

    const effectiveDeadlineIso = sub.effectiveDeadlineAt || sub.deadlineAt;
    const deadlineMs = new Date(effectiveDeadlineIso).getTime();
    if (nowMs > deadlineMs + SAVE_GRACE_PERIOD_MS) {
      assertValidSessionTransition(storedStatus, 'expired', 'expire timed-out session');
      const result = this.finalizeAttemptInternal(sub, exam, 'expired', 'exam_expired', 'system', {
        submittedAtIso: effectiveDeadlineIso,
        eventMetadata: { deadlineAt: effectiveDeadlineIso },
      });
      return result.submission;
    }
    return sub;
  }

  async getSubmissionSessionSnapshot(
    submissionId: string,
    tabId?: string,
    nowMs = Date.now()
  ): Promise<SubmissionSessionSnapshot> {
    this.seedData();
    const sub = await this.expireSessionIfElapsed(submissionId, nowMs);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const exam = this.stores.examsStore.get(sub.examId);
    return buildSessionSnapshotFromState(sub, exam, tabId, nowMs);
  }

  async enterSession(
    submissionId: string,
    options: { tabId?: string; rulesAcknowledged?: boolean; fullscreenActive?: boolean } = {}
  ): Promise<SubmissionSessionSnapshot> {
    this.seedData();
    const sub = await this.expireSessionIfElapsed(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const exam = this.stores.examsStore.get(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const nowMs = Date.now();
    const curStatus = resolveStoredSessionStatus(sub);
    if (isTerminalSessionStatus(curStatus)) {
      throw new Error(
        curStatus === 'disqualified'
          ? 'This examination attempt has been disqualified by the instructor.'
          : 'This examination session has already ended.'
      );
    }

    const expectedStatus: SessionStatus =
      curStatus === 'suspended' ? 'suspended' : exam.isPaused ? 'paused' : 'active';
    const lastHbMs = sub.lastHeartbeatAt ? new Date(sub.lastHeartbeatAt).getTime() : 0;
    const isSameTab =
      (!options.tabId && !sub.activeTabToken) ||
      Boolean(options.tabId && sub.activeTabToken === options.tabId);
    const fullscreenMatches =
      options.fullscreenActive === undefined ||
      Boolean(sub.fullscreenActive) === options.fullscreenActive;
    const rulesAlreadySatisfied = !options.rulesAcknowledged || Boolean(sub.rulesAcknowledgedAt);

    if (
      curStatus === expectedStatus &&
      sub.connectionStatus === 'connected' &&
      isSameTab &&
      fullscreenMatches &&
      rulesAlreadySatisfied &&
      lastHbMs > 0 &&
      nowMs - lastHbMs < 5_000
    ) {
      return this.getSubmissionSessionSnapshot(submissionId, options.tabId, nowMs);
    }

    const nowIso = new Date(nowMs).toISOString();
    const wasWaiting = curStatus === 'waiting';
    const wasDisconnected = curStatus === 'disconnected';

    if (options.rulesAcknowledged && !sub.rulesAcknowledgedAt) {
      sub.rulesAcknowledgedAt = nowIso;
      this.appendSessionEvent({
        examId: exam.id,
        submissionId: sub.id,
        sessionId: sub.sessionId || `sess-${sub.id}`,
        studentReference: sub.studentReference,
        type: 'rules_acknowledged',
        actor: 'student',
      });
    }

    if (sub.activeTabToken) {
      if (!options.tabId) {
        throw new ExamRepositoryError(
          'Active tab token is required to enter an active examination session.',
          403
        );
      }
      if (sub.activeTabToken !== options.tabId) {
        this.appendSessionEvent({
          examId: exam.id,
          submissionId: sub.id,
          sessionId: sub.sessionId || `sess-${sub.id}`,
          studentReference: sub.studentReference,
          type: 'duplicate_tab_detected',
          actor: 'student',
          countedAsViolation: false,
          metadata: { reason: 'enter_blocked_active_tab_owned' },
        });
        throw new ExamRepositoryError(
          'Session is active in another tab. Reclaim session explicitly to continue here.',
          409
        );
      }
    } else if (options.tabId) {
      sub.activeTabToken = options.tabId;
    }

    if (options.fullscreenActive !== undefined) {
      sub.fullscreenActive = options.fullscreenActive;
    }

    if (curStatus !== 'suspended') {
      const targetStatus: SessionStatus = exam.isPaused ? 'paused' : 'active';
      assertValidSessionTransition(curStatus, targetStatus, 'enter examination session');
      sub.sessionStatus = targetStatus;
    }
    sub.connectionStatus = 'connected';
    sub.lastHeartbeatAt = nowIso;
    sub.lastActivityAt = nowIso;

    this.stores.submissionsStore.set(sub.id, sub);
    this.persistSubmissions();

    if (wasWaiting) {
      this.appendSessionEvent({
        examId: exam.id,
        submissionId: sub.id,
        sessionId: sub.sessionId || `sess-${sub.id}`,
        studentReference: sub.studentReference,
        type: 'exam_started',
        actor: 'student',
        metadata: { fullscreenActive: Boolean(sub.fullscreenActive) },
      });
    } else if (wasDisconnected) {
      this.appendSessionEvent({
        examId: exam.id,
        submissionId: sub.id,
        sessionId: sub.sessionId || `sess-${sub.id}`,
        studentReference: sub.studentReference,
        type: 'connection_restored',
        actor: 'student',
      });
    }

    return this.getSubmissionSessionSnapshot(submissionId, options.tabId);
  }

  async recordHeartbeat(
    submissionId: string,
    options: { tabId?: string; nowMs?: number } = {}
  ): Promise<SubmissionSessionSnapshot> {
    this.seedData();
    const nowMs = options.nowMs ?? Date.now();
    const sub = await this.expireSessionIfElapsed(submissionId, nowMs);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const exam = this.stores.examsStore.get(sub.examId);
    const curStatus = resolveStoredSessionStatus(sub);
    const derivedBefore = computeDerivedSessionState(sub, exam, nowMs);

    if (isTerminalSessionStatus(curStatus) || curStatus === 'suspended' || exam?.isPaused) {
      return this.getSubmissionSessionSnapshot(submissionId, options.tabId, nowMs);
    }

    assertActiveTabOwnership(sub, options.tabId, 'send a session heartbeat');

    const nowIso = new Date(nowMs).toISOString();
    const isInitialHeartbeat = !sub.lastHeartbeatAt;
    const wasDisconnected =
      curStatus === 'disconnected' || derivedBefore.connectionStatus === 'disconnected';

    if (curStatus === 'waiting' || curStatus === 'disconnected') {
      assertValidSessionTransition(curStatus, 'active', 'process student heartbeat');
      sub.sessionStatus = 'active';
    }
    sub.connectionStatus = 'connected';
    sub.lastHeartbeatAt = nowIso;
    if (!sub.activeTabToken && options.tabId) {
      sub.activeTabToken = options.tabId;
    }

    this.stores.submissionsStore.set(sub.id, sub);
    this.persistSubmissions();

    if (wasDisconnected) {
      this.appendSessionEvent({
        examId: sub.examId,
        submissionId: sub.id,
        sessionId: sub.sessionId || `sess-${sub.id}`,
        studentReference: sub.studentReference,
        type: 'connection_restored',
        actor: 'student',
      });
    } else if (isInitialHeartbeat) {
      this.appendSessionEvent({
        examId: sub.examId,
        submissionId: sub.id,
        sessionId: sub.sessionId || `sess-${sub.id}`,
        studentReference: sub.studentReference,
        type: 'heartbeat_received',
        actor: 'student',
      });
    }

    return this.getSubmissionSessionSnapshot(submissionId, options.tabId, nowMs);
  }

  async claimSessionTab(submissionId: string, tabId: string): Promise<SubmissionSessionSnapshot> {
    this.seedData();
    const sub = await this.expireSessionIfElapsed(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const curStatus = resolveStoredSessionStatus(sub);
    if (isTerminalSessionStatus(curStatus)) {
      throw new Error('Cannot reclaim a session that has already ended.');
    }
    const previousTab = sub.activeTabToken;
    sub.activeTabToken = tabId;
    sub.lastHeartbeatAt = new Date().toISOString();
    sub.connectionStatus = 'connected';
    this.stores.submissionsStore.set(sub.id, sub);
    this.persistSubmissions();

    if (previousTab && previousTab !== tabId) {
      this.appendSessionEvent({
        examId: sub.examId,
        submissionId: sub.id,
        sessionId: sub.sessionId || `sess-${sub.id}`,
        studentReference: sub.studentReference,
        type: 'duplicate_tab_detected',
        actor: 'student',
        countedAsViolation: false,
        metadata: { reason: 'student_claimed_active_tab', previousTab, newTab: tabId },
      });
    }

    return this.getSubmissionSessionSnapshot(submissionId, tabId);
  }

  async recordFocusEvent(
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
  ) {
    this.seedData();
    const nowMs = input.nowMs ?? Date.now();
    const sub = await this.expireSessionIfElapsed(submissionId, nowMs);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const exam = this.stores.examsStore.get(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const curStatus = resolveStoredSessionStatus(sub);
    if (isTerminalSessionStatus(curStatus) || curStatus === 'suspended' || exam.isPaused) {
      return {
        snapshot: await this.getSubmissionSessionSnapshot(submissionId, input.tabId, nowMs),
        countedViolation: false,
        autoSubmitted: false,
      };
    }

    assertActiveTabOwnership(sub, input.tabId, 'record session focus events');

    const nowIso = new Date(nowMs).toISOString();
    if (
      input.type === 'fullscreen_entered' ||
      input.type === 'tab_visible' ||
      input.type === 'navigation_attempt'
    ) {
      if (input.type === 'fullscreen_entered') sub.fullscreenActive = true;
      sub.lastActivityAt = nowIso;
      this.stores.submissionsStore.set(sub.id, sub);
      this.persistSubmissions();

      this.appendSessionEvent({
        examId: exam.id,
        submissionId: sub.id,
        sessionId: sub.sessionId || `sess-${sub.id}`,
        studentReference: sub.studentReference,
        type: input.type,
        actor: 'student',
        countedAsViolation: false,
        metadata:
          input.type === 'navigation_attempt'
            ? {
                trigger: input.trigger || 'browser_navigation',
                incidentId: input.incidentId,
              }
            : undefined,
      });

      return {
        snapshot: await this.getSubmissionSessionSnapshot(submissionId, input.tabId, nowMs),
        countedViolation: false,
        autoSubmitted: false,
      };
    }

    if (input.type === 'fullscreen_exited') sub.fullscreenActive = false;

    const lastViolMs = sub.lastViolationAt ? new Date(sub.lastViolationAt).getTime() : 0;
    const isSameIncidentId = Boolean(
      input.incidentId && sub.lastViolationIncidentKey === input.incidentId
    );
    const withinDedupWindow = lastViolMs > 0 && nowMs - lastViolMs < VIOLATION_DEDUP_WINDOW_MS;
    const countedViolation = !isSameIncidentId && !withinDedupWindow;

    const config = normalizeExamSessionConfig(exam);
    if (countedViolation) {
      sub.violationCount = (sub.violationCount ?? 0) + 1;
      sub.lastViolationAt = nowIso;
      if (input.incidentId) sub.lastViolationIncidentKey = input.incidentId;
      if (sub.violationCount >= config.focusMode.maxWarningsBeforeFlag) {
        sub.flaggedForReview = true;
      }
    }

    this.stores.submissionsStore.set(sub.id, sub);
    this.persistSubmissions();

    this.appendSessionEvent({
      examId: exam.id,
      submissionId: sub.id,
      sessionId: sub.sessionId || `sess-${sub.id}`,
      studentReference: sub.studentReference,
      type: input.type,
      actor: 'student',
      countedAsViolation: countedViolation,
      metadata: {
        violationNumber: sub.violationCount ?? 0,
        deduplicated: !countedViolation,
        incidentId: input.incidentId,
      },
    });

    let autoSubmitted = false;
    if (
      countedViolation &&
      config.focusMode.enabled &&
      config.focusMode.violationPolicy === 'auto_submit_on_second' &&
      (sub.violationCount ?? 0) >= 2
    ) {
      sub.autoSubmittedReason = 'violation_policy';
      this.finalizeAttemptInternal(sub, exam, 'submitted', 'auto_submitted_violation', 'system', {
        eventMetadata: {
          triggerEvent: input.type,
          violationCount: sub.violationCount,
          policy: config.focusMode.violationPolicy,
        },
      });
      autoSubmitted = true;
    }

    return {
      snapshot: await this.getSubmissionSessionSnapshot(submissionId, input.tabId, nowMs),
      countedViolation,
      autoSubmitted,
    };
  }

  async saveAnswer(
    submissionId: string,
    answer: { questionId: string; value: any; markedForReview?: boolean },
    options?: { tabId?: string }
  ): Promise<ExamSubmission> {
    const sub = await this.expireSessionIfElapsed(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);

    const exam = this.stores.examsStore.get(sub.examId);
    const storedStatus = resolveStoredSessionStatus(sub);

    if (storedStatus === 'disqualified') {
      throw new ExamRepositoryError('Your examination attempt has been disqualified.', 403);
    }
    if (storedStatus === 'suspended') {
      throw new ExamRepositoryError(
        'Your examination session is currently suspended by the instructor.',
        409
      );
    }
    if (storedStatus === 'paused' || exam?.isPaused) {
      throw new ExamRepositoryError('Examination is currently paused by the instructor.', 409);
    }
    if (sub.status !== 'in_progress' || isTerminalSessionStatus(storedStatus)) {
      throw new ExamRepositoryError(
        'Cannot update answers for an already submitted examination.',
        409
      );
    }
    assertActiveTabOwnership(sub, options?.tabId, 'save answers');

    const now = new Date();
    const nowIso = now.toISOString();
    const deadline = new Date(sub.effectiveDeadlineAt || sub.deadlineAt);
    if (now.getTime() > deadline.getTime() + 60 * 1000) {
      throw new Error('Examination submission deadline has elapsed.');
    }

    if (!exam) {
      throw new ExamRepositoryError(`Examination ${sub.examId} not found.`, 404);
    }
    const sanitized = validateAndSanitizeStudentAnswer(exam, this.stores.questionsStore, answer);

    sub.answers[sanitized.questionId] = {
      questionId: sanitized.questionId,
      value: sanitized.value as StudentAnswer['value'],
      markedForReview: sanitized.markedForReview,
    };
    sub.lastActivityAt = nowIso;
    sub.lastHeartbeatAt = nowIso;
    if (storedStatus === 'waiting' || storedStatus === 'disconnected') {
      sub.sessionStatus = 'active';
    }
    sub.connectionStatus = 'connected';

    this.stores.submissionsStore.set(submissionId, sub);
    this.persistSubmissions();
    return sub;
  }

  async finalizeSubmission(submissionId: string, options?: { tabId?: string }) {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new ExamRepositoryError(`Submission ${submissionId} not found.`, 404);

    const storedStatus = resolveStoredSessionStatus(sub);
    if (storedStatus === 'disqualified') {
      throw new ExamRepositoryError('This examination attempt has been disqualified.', 403);
    }
    assertActiveTabOwnership(sub, options?.tabId, 'submit this examination');
    if (
      sub.status === 'submitted' ||
      sub.status === 'evaluated' ||
      isTerminalSessionStatus(storedStatus)
    ) {
      throw new ExamRepositoryError('This examination has already been submitted.', 409);
    }

    const exam = this.stores.examsStore.get(sub.examId);
    if (!exam) throw new ExamRepositoryError(`Examination ${sub.examId} not found.`, 404);

    if (storedStatus === 'paused' || exam.isPaused) {
      throw new ExamRepositoryError(
        'Cannot submit while the examination is paused by the instructor.',
        409
      );
    }
    if (storedStatus === 'suspended') {
      throw new ExamRepositoryError(
        'Cannot submit while your session is suspended by the instructor.',
        409
      );
    }

    return this.finalizeAttemptInternal(sub, exam, 'submitted', 'student_submitted', 'student');
  }

  async finalizeSubmissionIdempotent(submissionId: string, options?: { tabId?: string }) {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new ExamRepositoryError(`Submission ${submissionId} not found.`, 404);

    const storedStatus = resolveStoredSessionStatus(sub);
    if (storedStatus === 'disqualified') {
      throw new ExamRepositoryError('This examination attempt has been disqualified.', 403);
    }

    assertActiveTabOwnership(sub, options?.tabId, 'submit this examination');

    if (
      sub.status === 'submitted' ||
      sub.status === 'evaluated' ||
      isTerminalSessionStatus(storedStatus)
    ) {
      return {
        submission: sub,
        report: await this.getEvaluationReport(submissionId),
        alreadySubmitted: true,
      };
    }

    const res = await this.finalizeSubmission(submissionId, options);
    return { ...res, alreadySubmitted: false };
  }

  async extendSessionTime(
    submissionId: string,
    additionalMinutes: number,
    reason: string
  ): Promise<ExamSubmission> {
    this.seedData();
    const sub = await this.expireSessionIfElapsed(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const storedStatus = resolveStoredSessionStatus(sub);
    if (isTerminalSessionStatus(storedStatus)) {
      throw new Error(`Cannot extend time for a ${storedStatus} attempt.`);
    }
    if (!Number.isFinite(additionalMinutes) || additionalMinutes <= 0 || additionalMinutes > 240) {
      throw new Error('Additional time must be between 1 and 240 minutes.');
    }
    if (!reason || reason.trim().length === 0) {
      throw new Error('A reason is required to extend individual time.');
    }

    const nowIso = new Date().toISOString();
    const previousDeadline = sub.effectiveDeadlineAt || sub.deadlineAt;
    const newDeadline = new Date(
      new Date(previousDeadline).getTime() + Math.round(additionalMinutes) * 60 * 1000
    ).toISOString();

    sub.effectiveDeadlineAt = newDeadline;
    sub.deadlineAt = newDeadline;
    sub.interventions = sub.interventions || [];
    sub.interventions.push({
      id: `int-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'extend_time',
      actor: 'instructor',
      additionalMinutes: Math.round(additionalMinutes),
      previousDeadline,
      newDeadline,
      reason: reason.trim(),
      timestamp: nowIso,
    });

    this.stores.submissionsStore.set(sub.id, sub);
    this.persistSubmissions();

    this.appendSessionEvent({
      examId: sub.examId,
      submissionId: sub.id,
      sessionId: sub.sessionId || `sess-${sub.id}`,
      studentReference: sub.studentReference,
      type: 'instructor_extended_time',
      actor: 'instructor',
      metadata: {
        scope: 'individual',
        additionalMinutes: Math.round(additionalMinutes),
        previousDeadline,
        newDeadline,
        reason: reason.trim(),
      },
    });

    return sub;
  }

  async suspendSession(submissionId: string, reason: string): Promise<ExamSubmission> {
    this.seedData();
    const sub = await this.expireSessionIfElapsed(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const curStatus = resolveStoredSessionStatus(sub);
    assertValidSessionTransition(curStatus, 'suspended', 'suspend student session');
    if (!reason || reason.trim().length === 0) {
      throw new Error('A reason is required when suspending a student session.');
    }

    const nowIso = new Date().toISOString();
    sub.sessionStatus = 'suspended';
    sub.suspensionReason = reason.trim();
    sub.pausedAt = sub.pausedAt || nowIso;
    sub.interventions = sub.interventions || [];
    sub.interventions.push({
      id: `int-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'suspend',
      actor: 'instructor',
      reason: reason.trim(),
      timestamp: nowIso,
    });

    this.stores.submissionsStore.set(sub.id, sub);
    this.persistSubmissions();

    this.appendSessionEvent({
      examId: sub.examId,
      submissionId: sub.id,
      sessionId: sub.sessionId || `sess-${sub.id}`,
      studentReference: sub.studentReference,
      type: 'instructor_suspended_session',
      actor: 'instructor',
      metadata: { reason: reason.trim() },
    });

    return sub;
  }

  async resumeSession(
    submissionId: string,
    reason = 'Instructor authorized session resume'
  ): Promise<ExamSubmission> {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const curStatus = resolveStoredSessionStatus(sub);
    if (isTerminalSessionStatus(curStatus)) {
      throw new Error(`Cannot resume an attempt with status "${curStatus}".`);
    }
    if (curStatus !== 'suspended' && curStatus !== 'paused' && curStatus !== 'disconnected') {
      throw new Error(
        `Session is already ${curStatus} and cannot be resumed from that state.`
      );
    }

    const exam = this.stores.examsStore.get(sub.examId);
    if (exam?.isPaused) {
      throw new Error(
        'Cannot resume an individual session while the examination is paused globally.'
      );
    }

    assertValidSessionTransition(curStatus, 'active', 'resume student session');

    const now = new Date();
    const nowIso = now.toISOString();
    const previousDeadline = sub.effectiveDeadlineAt || sub.deadlineAt;
    let newDeadline = previousDeadline;

    if (curStatus === 'suspended' && sub.pausedAt) {
      const pauseDeltaMs = Math.max(0, now.getTime() - new Date(sub.pausedAt).getTime());
      newDeadline = new Date(new Date(previousDeadline).getTime() + pauseDeltaMs).toISOString();
      sub.effectiveDeadlineAt = newDeadline;
      sub.deadlineAt = newDeadline;
      sub.pausedAccumulatedMs = (sub.pausedAccumulatedMs ?? 0) + pauseDeltaMs;
    }

    sub.sessionStatus = 'active';
    sub.pausedAt = undefined;
    sub.suspensionReason = undefined;
    sub.connectionStatus = 'connected';
    sub.lastHeartbeatAt = nowIso;
    sub.interventions = sub.interventions || [];
    sub.interventions.push({
      id: `int-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'resume_session',
      actor: 'instructor',
      previousDeadline,
      newDeadline,
      reason: reason.trim() || 'Resumed by instructor',
      timestamp: nowIso,
    });

    this.stores.submissionsStore.set(sub.id, sub);
    this.persistSubmissions();

    this.appendSessionEvent({
      examId: sub.examId,
      submissionId: sub.id,
      sessionId: sub.sessionId || `sess-${sub.id}`,
      studentReference: sub.studentReference,
      type: 'instructor_resumed_session',
      actor: 'instructor',
      metadata: {
        reason: reason.trim() || 'Resumed by instructor',
        previousDeadline,
        newDeadline,
      },
    });

    return sub;
  }

  async forceSubmitSession(submissionId: string, reason = 'Force-submitted by instructor') {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const curStatus = resolveStoredSessionStatus(sub);
    if (curStatus === 'disqualified') {
      throw new Error('Cannot force-submit a disqualified attempt.');
    }
    if (curStatus === 'submitted' || curStatus === 'force_submitted' || curStatus === 'expired') {
      return {
        submission: sub,
        report: await this.getEvaluationReport(submissionId),
        alreadyFinalized: true,
      };
    }

    assertValidSessionTransition(curStatus, 'force_submitted', 'force-submit examination');
    const exam = this.stores.examsStore.get(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const nowIso = new Date().toISOString();
    const trimmedReason = reason.trim() || 'Force-submitted by instructor';
    sub.forceSubmittedReason = trimmedReason;
    sub.forceSubmittedAt = nowIso;
    sub.forceSubmittedBy = 'instructor';
    sub.pausedAt = undefined;
    sub.interventions = sub.interventions || [];
    sub.interventions.push({
      id: `int-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'force_submit',
      actor: 'instructor',
      reason: trimmedReason,
      timestamp: nowIso,
    });

    const result = this.finalizeAttemptInternal(
      sub,
      exam,
      'force_submitted',
      'instructor_force_submitted',
      'instructor',
      { submittedAtIso: nowIso, eventMetadata: { reason: trimmedReason } }
    );

    return { ...result, alreadyFinalized: false };
  }

  async disqualifySubmission(submissionId: string, reason: string): Promise<ExamSubmission> {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    if (!reason || reason.trim().length === 0) {
      throw new Error('An administrative reason is required to disqualify an attempt.');
    }

    const curStatus = resolveStoredSessionStatus(sub);
    if (curStatus === 'disqualified') return sub;
    assertValidSessionTransition(curStatus, 'disqualified', 'disqualify attempt');

    const exam = this.stores.examsStore.get(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const nowIso = new Date().toISOString();
    const trimmedReason = reason.trim();
    sub.disqualifiedReason = trimmedReason;
    sub.disqualifiedAt = nowIso;
    sub.disqualifiedBy = 'instructor';
    sub.pausedAt = undefined;
    sub.interventions = sub.interventions || [];
    sub.interventions.push({
      id: `int-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'disqualify',
      actor: 'instructor',
      reason: trimmedReason,
      timestamp: nowIso,
    });

    const { submission } = this.finalizeAttemptInternal(
      sub,
      exam,
      'disqualified',
      'instructor_disqualified',
      'instructor',
      { submittedAtIso: nowIso, eventMetadata: { reason: trimmedReason } }
    );

    return submission;
  }

  async addSessionNote(submissionId: string, noteText: string): Promise<ExamSubmission> {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const trimmed = noteText.trim();
    if (!trimmed) throw new Error('Note text cannot be empty.');

    const nowIso = new Date().toISOString();
    sub.instructorNotes = sub.instructorNotes || [];
    const note = {
      id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      text: trimmed,
      createdAt: nowIso,
      instructorId: 'instructor',
    };
    sub.instructorNotes.push(note);

    this.stores.submissionsStore.set(sub.id, sub);
    this.persistSubmissions();

    this.appendSessionEvent({
      examId: sub.examId,
      submissionId: sub.id,
      sessionId: sub.sessionId || `sess-${sub.id}`,
      studentReference: sub.studentReference,
      type: 'instructor_added_note',
      actor: 'instructor',
      metadata: { noteId: note.id },
    });

    return sub;
  }

  async listSessionEvents(filter: {
    examId?: string;
    submissionId?: string;
    limit?: number;
    sortOrder?: 'asc' | 'desc';
  }): Promise<SessionEvent[]> {
    this.seedData();
    let list = this.stores.sessionEventsStore.filter((e) => {
      if (filter.examId && e.examId !== filter.examId) return false;
      if (filter.submissionId && e.submissionId !== filter.submissionId) return false;
      return true;
    });

    const order = filter.sortOrder ?? 'desc';
    list = [...list].sort((a, b) => {
      const diff = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      return order === 'asc' ? diff : -diff;
    });

    if (filter.limit && filter.limit > 0) return list.slice(0, filter.limit);
    return list;
  }

  async getExamMonitorData(examId: string, nowMs = Date.now()): Promise<ExamMonitorData> {
    this.seedData();
    const exam = this.stores.examsStore.get(examId);
    if (!exam) throw new Error(`Examination ${examId} not found.`);

    const rawSubs = Array.from(this.stores.submissionsStore.values()).filter(
      (s) => s.examId === examId
    );
    let mutatedSubs = false;
    const sessions: ExamMonitorSessionRow[] = [];

    for (const sub of rawSubs) {
      const updatedSub = (await this.expireSessionIfElapsed(sub.id, nowMs)) || sub;
      const derived = computeDerivedSessionState(updatedSub, exam, nowMs);

      if (derived.isStale && updatedSub.sessionStatus === 'active') {
        updatedSub.sessionStatus = 'disconnected';
        updatedSub.connectionStatus = 'disconnected';
        this.stores.submissionsStore.set(updatedSub.id, updatedSub);
        mutatedSubs = true;
        this.appendSessionEvent({
          examId: exam.id,
          submissionId: updatedSub.id,
          sessionId: derived.sessionId,
          studentReference: updatedSub.studentReference,
          type: 'connection_lost',
          actor: 'system',
          metadata: { lastHeartbeatAt: updatedSub.lastHeartbeatAt },
        });
      }

      const {
        accessCodeHash: _ach,
        accessCodeSalt: _acs,
        attemptSecretHash: _ash,
        answers: _omitAnswers,
        practicalGrades: _omitPracticalGrades,
        interventions: _omitInterventions,
        instructorNotes: _omitNotes,
        ...safeSub
      } = updatedSub;

      sessions.push({
        ...safeSub,
        sessionId: derived.sessionId,
        sessionStatus: derived.sessionStatus,
        connectionStatus: derived.connectionStatus,
        remainingSeconds: derived.remainingSeconds,
        effectiveDeadlineAt: derived.effectiveDeadlineAt,
        originalDeadlineAt: derived.originalDeadlineAt,
        answeredCount: Object.keys(updatedSub.answers || {}).length,
      });
    }

    if (mutatedSubs) this.persistSubmissions();

    sessions.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

    return {
      exam,
      config: normalizeExamSessionConfig(exam),
      availability: checkExamAvailability(exam, nowMs),
      overview: computeMonitorOverview(sessions),
      sessions,
      recentEvents: await this.listSessionEvents({ examId, limit: 50, sortOrder: 'desc' }),
    };
  }

  async getExamSettingsSummary(
    examId: string,
    nowMs = Date.now()
  ): Promise<ExamSettingsSummaryData> {
    this.seedData();
    const exam = this.stores.examsStore.get(examId);
    if (!exam) throw new Error(`Examination ${examId} not found.`);

    let totalRegistered = 0;
    let activeCount = 0;
    let pausedCount = 0;
    let suspendedCount = 0;

    for (const sub of this.stores.submissionsStore.values()) {
      if (sub.examId !== examId) continue;
      totalRegistered++;
      const status = resolveStoredSessionStatus(sub);
      if (status === 'active') activeCount++;
      else if (status === 'paused') pausedCount++;
      else if (status === 'suspended') suspendedCount++;
    }

    return {
      exam,
      config: normalizeExamSessionConfig(exam),
      availability: checkExamAvailability(exam, nowMs),
      overview: { totalRegistered, activeCount, pausedCount, suspendedCount },
    };
  }

  async gradePracticalQuestion(
    submissionId: string,
    questionId: string,
    criteriaMarks: Record<string, number>,
    feedback?: string
  ) {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);

    const q = this.stores.questionsStore.get(questionId);
    if (!q || q.type !== 'practical') {
      throw new Error(`Question ${questionId} is not a practical question.`);
    }

    const criteriaList = q.practicalCriteria || [];
    let totalAwarded = 0;
    for (const c of criteriaList) {
      const awarded = criteriaMarks[c.id] ?? 0;
      if (typeof awarded !== 'number' || isNaN(awarded) || awarded < 0) {
        throw new Error(
          `Invalid mark for criterion "${c.description}". Must be a non-negative number.`
        );
      }
      if (awarded > c.marks) {
        throw new Error(
          `Awarded mark (${awarded}) exceeds maximum criterion marks (${c.marks}) for "${c.description}".`
        );
      }
      totalAwarded += awarded;
    }
    if (totalAwarded > q.marks) {
      throw new Error(`Total awarded marks (${totalAwarded}) exceed question marks (${q.marks}).`);
    }

    if (!sub.practicalGrades) sub.practicalGrades = {};
    sub.practicalGrades[questionId] = {
      questionId,
      criteriaMarks,
      marksAwarded: totalAwarded,
      maxMarks: q.marks,
      feedback: feedback?.trim() || undefined,
      gradedAt: new Date().toISOString(),
    };

    const exam = this.stores.examsStore.get(sub.examId)!;
    const report = evaluateSubmissionAgainstExam(sub, exam, this.stores.questionsStore);

    sub.marksObtained = report.marksObtained;
    sub.autoMarksObtained = report.autoMarksObtained;
    sub.manualMarksObtained = report.manualMarksObtained;
    sub.percentage = report.percentage;
    sub.passed = report.passed;
    sub.evaluationStatus = report.evaluationStatus;
    sub.isPendingReview = report.isPendingReview;

    this.stores.submissionsStore.set(submissionId, sub);
    this.persistSubmissions();
    return { submission: sub, report };
  }

  async finalizeGrading(submissionId: string): Promise<ExamSubmission> {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const exam = this.stores.examsStore.get(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const { missingPracticalIds } = getMissingPracticalGradeIds(
      exam,
      this.stores.questionsStore,
      sub.practicalGrades
    );
    if (missingPracticalIds.length > 0) {
      throw new Error(
        `Cannot finalize evaluation. ${missingPracticalIds.length} practical challenge(s) remain unreviewed.`
      );
    }

    sub.evaluationStatus = 'ready_to_publish';
    sub.isPendingReview = false;
    sub.finalizedAt = new Date().toISOString();
    this.stores.submissionsStore.set(submissionId, sub);
    this.persistSubmissions();
    return sub;
  }

  async publishResult(submissionId: string): Promise<ExamSubmission> {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    if (sub.sessionStatus === 'disqualified') {
      throw new Error('Cannot publish a standard scorecard for a disqualified examination attempt.');
    }
    if (sub.isPendingReview) {
      throw new Error('Cannot publish result while practical questions are pending review.');
    }
    const exam = this.stores.examsStore.get(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const { requiredPracticalIds, missingPracticalIds } = getMissingPracticalGradeIds(
      exam,
      this.stores.questionsStore,
      sub.practicalGrades
    );

    if (missingPracticalIds.length > 0) {
      throw new Error(
        `Cannot publish result: ${missingPracticalIds.length} practical challenge(s) lack instructor grading records.`
      );
    }

    if (
      requiredPracticalIds.length > 0 &&
      sub.evaluationStatus !== 'ready_to_publish' &&
      sub.evaluationStatus !== 'published'
    ) {
      throw new Error('Practical evaluation must be finalized before publishing.');
    }

    sub.evaluationStatus = 'published';
    sub.publishedAt = new Date().toISOString();
    sub.resultVersion = sub.resultVersion || 1;
    this.stores.submissionsStore.set(submissionId, sub);
    this.persistSubmissions();
    return sub;
  }

  async reopenResult(submissionId: string, _reason?: string): Promise<ExamSubmission> {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    sub.evaluationStatus = 'under_review';
    sub.resultVersion = (sub.resultVersion || 1) + 1;
    this.stores.submissionsStore.set(submissionId, sub);
    this.persistSubmissions();
    return sub;
  }

  async regenerateAccessCode(submissionId: string) {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);

    const newAccessCode = generatePrivateAccessCode();
    const { hash, salt } = await hashAccessCode(newAccessCode);
    sub.accessCodeHash = hash;
    sub.accessCodeSalt = salt;

    this.stores.submissionsStore.set(submissionId, sub);
    this.persistSubmissions();
    return { submission: sub, newAccessCode };
  }

  async getEvaluationReport(submissionId: string) {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const exam = this.stores.examsStore.get(sub.examId)!;
    return evaluateSubmissionAgainstExam(sub, exam, this.stores.questionsStore);
  }

  async listAllSubmissions(): Promise<ExamSubmission[]> {
    this.seedData();
    return Array.from(this.stores.submissionsStore.values()).sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  }

  async listSubmissionsForExam(examId: string): Promise<ExamSubmission[]> {
    this.seedData();
    return Array.from(this.stores.submissionsStore.values()).filter((s) => s.examId === examId);
  }

  async listSubmissionSummaries(examId?: string): Promise<SubmissionListSummary[]> {
    const source = examId
      ? (await this.listSubmissionsForExam(examId)).sort(
          (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
        )
      : await this.listAllSubmissions();

    return source.map(buildSubmissionListSummary);
  }

  async getInstructorSubmissionDetailData(
    submissionId: string
  ): Promise<InstructorSubmissionDetailData | null> {
    this.seedData();
    const submission = await this.getSubmission(submissionId);
    if (!submission) return null;

    const rawExam = this.stores.examsStore.get(submission.examId);
    if (!rawExam) return null;

    const snapshot = await this.getSubmissionSessionSnapshot(submissionId);
    const events = await this.listSessionEvents({ submissionId, sortOrder: 'desc' });
    return buildInstructorSubmissionDetailPayload(
      submission,
      rawExam,
      this.stores.questionsStore,
      snapshot,
      events
    );
  }

  async listApprovedQuestionBankSummaries(): Promise<ExamBuilderQuestionSummary[]> {
    this.seedData();
    return buildApprovedQuestionBankSummaries(this.stores.questionsStore.values());
  }

  async resetSubmissions(): Promise<void> {
    this.stores.submissionsStore.clear();
    this.stores.sessionEventsStore.length = 0;
    this.persistSubmissions();
    this.persistSessionEvents();
  }

  async resetExamsToDefault(): Promise<void> {
    this.seedData();
    const defaultExam = this.stores.examsStore.get(DEFAULT_EXAM_ID);
    this.stores.examsStore.clear();
    if (defaultExam) {
      defaultExam.title = 'Code Impact — Frontend Development Assessment (Test)';
      defaultExam.accessEnabled = true;
      defaultExam.isPaused = false;
      defaultExam.pausedAt = undefined;
      defaultExam.startsAt = undefined;
      defaultExam.endsAt = undefined;
      defaultExam.totalPausedMs = 0;
      defaultExam.globalExtensionMinutes = 0;
      defaultExam.durationMinutes = ACTIVE_EXAM_DURATION_MINUTES;
      defaultExam.pausePolicy = 'freeze_timer';
      defaultExam.focusMode = { ...DEFAULT_FOCUS_MODE_CONFIG };
      this.stores.examsStore.set(DEFAULT_EXAM_ID, defaultExam);
    }
    this.persistExams();
  }
}
