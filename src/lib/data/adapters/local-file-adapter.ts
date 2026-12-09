import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Question, StudentAnswer } from '@/types/question';
import {
  CreateExamSessionInput,
  Exam,
  ExamBuilderQuestionSummary,
  ExamSection,
  ExamSession,
  ExamSessionListItem,
  ExamSubmission,
  InstructorProfile,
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
import { ALL_BBA_QUESTIONS, BBA_QUESTIONS } from '@/data/bba-questions';
import {
  BBA_EXAM_ID,
  BBA_LEGACY_EXAM_ID,
  buildBbaExamDefinition,
  buildLegacyBbaExamDefinition,
  hasBbaExamBlueprintMismatch,
} from '@/data/bba-exam-blueprint';
import { ALL_BCA_QUESTIONS } from '@/data/bca-questions';
import {
  BCA_EXAM_ID,
  buildBcaExamDefinition,
  buildBcaExamSections,
  hasBcaExamBlueprintMismatch,
} from '@/data/bca-exam-blueprint';
import { areQuestionsContentEqual, type ValidatedBcaQuestionBank } from '@/lib/questions/bca-bank';
import {
  generatePrivateAccessCode,
  generateSessionAccessCode,
  generateSessionInvitationToken,
  generateStudentReference,
  hashAccessCode,
  hashSessionAccessCode,
  hashSessionInvitationToken,
  isValidEnrollmentNumber,
  isValidSessionInvitationTokenFormat,
  normalizeEnrollmentNumber,
  normalizeStudentReference,
  verifySessionAccessCode,
} from '@/lib/security/credentials';
import { PLATFORM_INSTRUCTORS } from '@/lib/security/instructor-auth';
import { generateAttemptSecret } from '@/lib/security/student-attempt-auth';
import {
  CreateExamInput,
  ExamMonitorData,
  ExamMonitorSessionRow,
  ExamRepositoryAdapter,
  ExamRepositoryError,
  ExamSettingsSummaryData,
  InstructorSubmissionDetailData,
  MonitorBatchSessionSummary,
  SubmissionSessionSnapshot,
  UpdateExamConfigInput,
} from '../repository-types';
import {
  applyMonitorSessionFilter,
  assertActiveTabOwnership,
  buildApprovedQuestionBankSummaries,
  buildAttemptShuffleOrders,
  buildDefaultExamDefinition,
  buildExamSessionListItem,
  buildInstructorSubmissionDetailPayload,
  buildPublicSessionSummary,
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
  isManualGradedQuestionType,
  resolveFocusConfig,
  resolveQuestionForSubmission,
  validateAndSanitizeStudentAnswer,
  validatePracticalCriteriaMarks,
  DEFAULT_EXAM_ID,
} from '../repository-helpers';
import {
  TEMPORARY_BBA_EXAM_ID,
  loadBundledTemporaryBbaCatalog,
} from '@/lib/questions/temporary-bank';

interface LocalGlobalStores {
  questionsStore: Map<string, Question>;
  examsStore: Map<string, Exam>;
  submissionsStore: Map<string, ExamSubmission>;
  sessionEventsStore: SessionEvent[];
  instructorsStore: Map<string, InstructorProfile>;
  examSessionsStore: Map<string, ExamSession>;
  studentProfilesStore: Map<string, StudentProfile>;
  initialized: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var __codeImpactExamStores: LocalGlobalStores | undefined;
  // eslint-disable-next-line no-var
  var __codeImpactDemoExamStores: LocalGlobalStores | undefined;
}

export type LocalGlobalStoreKey = '__codeImpactExamStores' | '__codeImpactDemoExamStores';

function getLocalStores(storeKey: LocalGlobalStoreKey = '__codeImpactExamStores'): LocalGlobalStores {
  if (!global[storeKey]) {
    global[storeKey] = {
      questionsStore: new Map(),
      examsStore: new Map(),
      submissionsStore: new Map(),
      sessionEventsStore: [],
      instructorsStore: new Map(),
      examSessionsStore: new Map(),
      studentProfilesStore: new Map(),
      initialized: false,
    };
  }
  const store = global[storeKey]!;
  if (!store.instructorsStore) {
    store.instructorsStore = new Map();
  }
  if (!store.examSessionsStore) {
    store.examSessionsStore = new Map();
  }
  if (!store.studentProfilesStore) {
    store.studentProfilesStore = new Map();
  }
  return store;
}

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), '.data');

export interface LocalFileAdapterOptions {
  persistToDisk: boolean;
  storageDir?: string;
  globalStoreKey?: LocalGlobalStoreKey;
  isDemoStore?: boolean;
}

export class LocalFileExamAdapter implements ExamRepositoryAdapter {
  private readonly persistToDisk: boolean;
  private readonly dataDir: string;
  private readonly globalStoreKey: LocalGlobalStoreKey;
  readonly isDemoStore: boolean;

  private readonly submissionsFile: string;
  private readonly questionsFile: string;
  private readonly examsFile: string;
  private readonly eventsFile: string;
  private readonly sessionsFile: string;
  private readonly instructorsFile: string;
  private readonly studentsFile: string;

  constructor(options: LocalFileAdapterOptions) {
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
      throw new Error(
        'SECURITY ERROR: Local file/memory repository adapter cannot run in production.'
      );
    }
    this.persistToDisk = options.persistToDisk && !process.env.VITEST;
    this.dataDir = options.storageDir ? path.resolve(options.storageDir) : DEFAULT_DATA_DIR;
    this.globalStoreKey = options.globalStoreKey || '__codeImpactExamStores';
    this.isDemoStore = Boolean(options.isDemoStore);

    this.submissionsFile = path.join(this.dataDir, 'submissions.json');
    this.questionsFile = path.join(this.dataDir, 'questions.json');
    this.examsFile = path.join(this.dataDir, 'exams.json');
    this.eventsFile = path.join(this.dataDir, 'session-events.json');
    this.sessionsFile = path.join(this.dataDir, 'exam-sessions.json');
    this.instructorsFile = path.join(this.dataDir, 'instructors.json');
    this.studentsFile = path.join(this.dataDir, 'students.json');
  }

  private get stores(): LocalGlobalStores {
    return getLocalStores(this.globalStoreKey);
  }

  hasAnyRecords(): boolean {
    const s = this.stores;
    if (s.examSessionsStore.size > 0 || s.submissionsStore.size > 0) {
      return true;
    }
    if (!this.persistToDisk) return false;
    return fs.existsSync(this.sessionsFile) || fs.existsSync(this.submissionsFile);
  }

  private ensureDataDir(): boolean {
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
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
      this.writeJsonAtomic(this.submissionsFile, Array.from(this.stores.submissionsStore.entries()));
    } catch {
      // Development fallback
    }
  }

  private persistQuestions(): void {
    if (!this.persistToDisk) return;
    try {
      this.writeJsonAtomic(this.questionsFile, Array.from(this.stores.questionsStore.entries()));
    } catch {
      // Development fallback
    }
  }

  private persistExams(): void {
    if (!this.persistToDisk) return;
    try {
      this.writeJsonAtomic(this.examsFile, Array.from(this.stores.examsStore.entries()));
    } catch {
      // Development fallback
    }
  }

  private persistSessionEvents(): void {
    if (!this.persistToDisk) return;
    try {
      this.writeJsonAtomic(this.eventsFile, this.stores.sessionEventsStore);
    } catch {
      // Development fallback
    }
  }

  private persistExamSessions(): void {
    if (!this.persistToDisk) return;
    try {
      this.writeJsonAtomic(this.sessionsFile, Array.from(this.stores.examSessionsStore.entries()));
    } catch {
      // Development fallback
    }
  }

  private persistInstructors(): void {
    if (!this.persistToDisk) return;
    try {
      this.writeJsonAtomic(this.instructorsFile, Array.from(this.stores.instructorsStore.entries()));
    } catch {
      // Development fallback
    }
  }

  private persistStudents(): void {
    if (!this.persistToDisk) return;
    try {
      this.writeJsonAtomic(this.studentsFile, Array.from(this.stores.studentProfilesStore.entries()));
    } catch {
      // Development fallback
    }
  }

  private loadPersistedData(): void {
    if (!this.persistToDisk) return;

    try {
      if (fs.existsSync(this.submissionsFile)) {
        const data = fs.readFileSync(this.submissionsFile, 'utf-8');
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
      if (fs.existsSync(this.questionsFile)) {
        const data = fs.readFileSync(this.questionsFile, 'utf-8');
        const entries: [string, Question][] = JSON.parse(data);
        for (const [k, v] of entries) {
          this.stores.questionsStore.set(k, v);
        }
      }
    } catch {
      // Ignore empty/corrupt local cache
    }

    try {
      if (fs.existsSync(this.examsFile)) {
        const data = fs.readFileSync(this.examsFile, 'utf-8');
        const entries: [string, Exam][] = JSON.parse(data);
        for (const [k, v] of entries) {
          this.stores.examsStore.set(k, v);
        }
      }
    } catch {
      // Ignore empty/corrupt local cache
    }

    try {
      if (fs.existsSync(this.eventsFile)) {
        const data = fs.readFileSync(this.eventsFile, 'utf-8');
        const loaded: SessionEvent[] = JSON.parse(data);
        if (Array.isArray(loaded)) {
          this.stores.sessionEventsStore.length = 0;
          this.stores.sessionEventsStore.push(...loaded);
        }
      }
    } catch {
      // Ignore empty/corrupt local cache
    }

    try {
      if (fs.existsSync(this.instructorsFile)) {
        const data = fs.readFileSync(this.instructorsFile, 'utf-8');
        const entries: [string, InstructorProfile][] = JSON.parse(data);
        for (const [k, v] of entries) {
          this.stores.instructorsStore.set(k, v);
        }
      }
    } catch {
      // Ignore empty/corrupt local cache
    }

    try {
      if (fs.existsSync(this.sessionsFile)) {
        const data = fs.readFileSync(this.sessionsFile, 'utf-8');
        const entries: [string, ExamSession][] = JSON.parse(data);
        for (const [k, v] of entries) {
          this.stores.examSessionsStore.set(k, v);
        }
      }
    } catch {
      // Ignore empty/corrupt local cache
    }

    try {
      if (fs.existsSync(this.studentsFile)) {
        const data = fs.readFileSync(this.studentsFile, 'utf-8');
        const entries: [string, StudentProfile][] = JSON.parse(data);
        for (const [k, v] of entries) {
          this.stores.studentProfilesStore.set(k, v);
        }
      }
    } catch {
      // Ignore empty/corrupt local cache
    }
  }

  private seedData(): void {
    const s = this.stores;
    if (!s.initialized) {
      this.loadPersistedData();
      s.initialized = true;
    }

    let questionsMutated = false;
    for (const q of SAMPLE_QUESTIONS) {
      if (!s.questionsStore.has(q.id)) {
        s.questionsStore.set(q.id, { ...q });
        questionsMutated = true;
      }
    }
    for (const q of ALL_BBA_QUESTIONS) {
      if (!s.questionsStore.has(q.id)) {
        s.questionsStore.set(q.id, { ...q });
        questionsMutated = true;
      }
    }
    for (const q of ALL_BCA_QUESTIONS) {
      if (!s.questionsStore.has(q.id)) {
        s.questionsStore.set(q.id, { ...q });
        questionsMutated = true;
      }
    }
    if (questionsMutated) {
      this.persistQuestions();
    }

    let instructorsMutated = false;
    const seedNow = new Date().toISOString();
    for (const def of PLATFORM_INSTRUCTORS) {
      if (!s.instructorsStore.has(def.id)) {
        s.instructorsStore.set(def.id, {
          id: def.id,
          authUserId: process.env[def.authUserIdEnvName]?.trim() || def.defaultAuthUserId,
          displayName: def.displayName,
          isActive: true,
          createdAt: seedNow,
          updatedAt: seedNow,
        });
        instructorsMutated = true;
      }
    }
    if (this.isDemoStore && !s.instructorsStore.has('demo-inst-dev')) {
      s.instructorsStore.set('demo-inst-dev', {
        id: 'demo-inst-dev',
        authUserId: 'demo-auth-dev',
        displayName: '[DEMO] Development Instructor',
        isActive: true,
        createdAt: seedNow,
        updatedAt: seedNow,
      });
      instructorsMutated = true;
    }
    if (instructorsMutated) {
      this.persistInstructors();
    }

    const existingDefault = s.examsStore.get(DEFAULT_EXAM_ID);
    if (hasDefaultExamBlueprintMismatch(existingDefault)) {
      const defaultExam = buildDefaultExamDefinition(s.questionsStore, existingDefault);
      s.examsStore.set(DEFAULT_EXAM_ID, defaultExam);
      this.persistExams();
    }

    const existingBba = s.examsStore.get(BBA_EXAM_ID);
    if (hasBbaExamBlueprintMismatch(existingBba)) {
      const bbaExam = buildBbaExamDefinition(s.questionsStore, existingBba);
      s.examsStore.set(BBA_EXAM_ID, bbaExam);
      this.persistExams();
    }

    const existingLegacyBba = s.examsStore.get(BBA_LEGACY_EXAM_ID);
    if (!existingLegacyBba || existingLegacyBba.status === 'published') {
      const legacyBba = buildLegacyBbaExamDefinition(s.questionsStore, existingLegacyBba);
      s.examsStore.set(BBA_LEGACY_EXAM_ID, legacyBba);
      this.persistExams();
    }

    const existingBca = s.examsStore.get(BCA_EXAM_ID);
    if (hasBcaExamBlueprintMismatch(existingBca)) {
      const bcaExam = buildBcaExamDefinition(s.questionsStore, existingBca, {
        allowCustomQuestions: false,
      });
      s.examsStore.set(BCA_EXAM_ID, bcaExam);
      this.persistExams();
    }

    this.ensureTemporaryBbaCatalog();
  }

  /**
   * Synchronizes a validated BCA question bank JSON payload into the local
   * question & exam store without modifying non-BCA questions, non-BCA exams,
   * previously imported unused historical questions, or already-started attempt snapshots.
   */
  async syncBcaQuestionBank(bank: ValidatedBcaQuestionBank): Promise<{
    inserted: string[];
    updated: string[];
    unchanged: string[];
    exam: Exam;
  }> {
    this.seedData();
    const s = this.stores;
    const inserted: string[] = [];
    const updated: string[] = [];
    const unchanged: string[] = [];
    const nowIso = new Date().toISOString();

    for (const incoming of bank.allQuestions) {
      const existing = s.questionsStore.get(incoming.id);
      if (!existing) {
        s.questionsStore.set(incoming.id, {
          ...incoming,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        inserted.push(incoming.id);
      } else if (areQuestionsContentEqual(existing, incoming)) {
        unchanged.push(incoming.id);
      } else {
        s.questionsStore.set(incoming.id, {
          ...incoming,
          createdAt: existing.createdAt || nowIso,
          updatedAt: nowIso,
        });
        updated.push(incoming.id);
      }
    }

    // Preserve previously imported BCA questions that may still be referenced by existing attempts.
    const incomingMcqIds = bank.mcqs.map((q) => q.id);
    const incomingPracticalIds = bank.practicalTasks.map((q) => q.id);
    const existingExam = s.examsStore.get(BCA_EXAM_ID);
    const existingSecAIds = existingExam?.sections?.[0]?.questionIds ?? [];
    const existingSecBIds = existingExam?.sections?.[1]?.questionIds ?? [];

    const mergedMcqIds = Array.from(new Set([...incomingMcqIds, ...existingSecAIds]));
    const mergedPracticalIds = Array.from(new Set([...incomingPracticalIds, ...existingSecBIds]));
    const baseSections = buildBcaExamSections(bank.allQuestions);
    const mergedSections: ExamSection[] = [
      { ...baseSections[0], questionIds: mergedMcqIds },
      { ...baseSections[1], questionIds: mergedPracticalIds },
    ];

    const updatedExam = buildBcaExamDefinition(s.questionsStore, existingExam, {
      sections: mergedSections,
    });
    updatedExam.title = bank.title || updatedExam.title;
    updatedExam.durationMinutes = bank.durationMinutes;
    updatedExam.totalMarks = bank.totalMarks;
    updatedExam.updatedAt = nowIso;

    s.examsStore.set(BCA_EXAM_ID, updatedExam);
    this.persistQuestions();
    this.persistExams();

    return { inserted, updated, unchanged, exam: updatedExam };
  }

  private ensureTemporaryBbaCatalog(): void {
    try {
      const { exam } = loadBundledTemporaryBbaCatalog();
      if (!this.stores.examsStore.has(TEMPORARY_BBA_EXAM_ID)) {
        this.stores.examsStore.set(TEMPORARY_BBA_EXAM_ID, exam);
        this.persistExams();
      }
    } catch {
      // Optional temporary sample bank file may not exist in workspace.
    }
  }

  private getQuestionLookupForExam(examId: string): Map<string, Question> {
    if (examId !== TEMPORARY_BBA_EXAM_ID) {
      return this.stores.questionsStore;
    }
    const merged = new Map(this.stores.questionsStore);
    try {
      for (const question of loadBundledTemporaryBbaCatalog().questions) {
        merged.set(question.id, { ...question });
      }
    } catch {
      // Optional temporary sample bank file may not exist in workspace.
    }
    return merged;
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
    const report = evaluateSubmissionAgainstExam(sub, exam, this.getQuestionLookupForExam(exam.id));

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

  async getStudentExamPayload(
    examId: string,
    submission?: ExamSubmission
  ): Promise<StudentExamSession | null> {
    this.seedData();
    const exam = this.stores.examsStore.get(examId);
    if (!exam) return null;
    return buildStudentExamPayloadFromExam(
      exam,
      this.getQuestionLookupForExam(examId),
      submission
    );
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

    return this.provisionSubmissionAttempt(exam, details);
  }

  private findOrCreateStudentProfile(fullName: string, enrollmentNumber: string): StudentProfile {
    const trimmedName = fullName.trim();
    const trimmedEnrollment = enrollmentNumber.trim().replace(/\s+/g, ' ');
    const normalized = normalizeEnrollmentNumber(trimmedEnrollment);
    const nowIso = new Date().toISOString();

    for (const profile of this.stores.studentProfilesStore.values()) {
      if (profile.normalizedEnrollmentNumber === normalized) {
        if (profile.verificationStatus !== 'verified' && profile.fullName !== trimmedName) {
          const updated: StudentProfile = {
            ...profile,
            fullName: trimmedName,
            updatedAt: nowIso,
          };
          this.stores.studentProfilesStore.set(profile.id, updated);
          this.persistStudents();
          return updated;
        }
        return profile;
      }
    }

    const created: StudentProfile = {
      id: crypto.randomUUID(),
      fullName: trimmedName,
      enrollmentNumber: trimmedEnrollment,
      normalizedEnrollmentNumber: normalized,
      verificationStatus: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.stores.studentProfilesStore.set(created.id, created);
    this.persistStudents();
    return created;
  }

  private enrichSubmissionWithStudent(sub: ExamSubmission): ExamSubmission {
    if (!sub.studentProfileId) {
      return sub;
    }
    const profile = this.stores.studentProfilesStore.get(sub.studentProfileId);
    if (!profile) {
      return sub;
    }
    return {
      ...sub,
      studentVerificationStatus: profile.verificationStatus,
    };
  }

  private async provisionSubmissionAttempt(
    exam: Exam,
    details: StudentDetails,
    durationOverrideMinutes?: number,
    studentProfile?: StudentProfile
  ): Promise<
    ExamSubmission & { accessCode: string; attemptSecret?: string; isExistingAttempt?: boolean }
  > {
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

    const rawSubId = generateRepositoryId('sub');
    const submissionId = this.isDemoStore ? `demo-${rawSubId}` : rawSubId;
    const sessionId = `sess-${submissionId}`;
    const effectiveDurationMinutes = durationOverrideMinutes ?? exam.durationMinutes;
    const now = new Date();
    const nowIso = now.toISOString();
    const deadlineIso = new Date(now.getTime() + effectiveDurationMinutes * 60 * 1000).toISOString();

    const trimmedEnrollment = details.enrollmentNumber?.trim();
    const resolvedProfile =
      studentProfile ??
      (trimmedEnrollment
        ? this.findOrCreateStudentProfile(details.studentName, trimmedEnrollment)
        : undefined);
    const { questionOrder, optionOrder } = buildAttemptShuffleOrders(
      exam,
      this.getQuestionLookupForExam(exam.id)
    );

    const submission: ExamSubmission = {
      id: submissionId,
      examId: exam.id,
      ...(this.isDemoStore ? { isDemo: true } : {}),
      ...(details.examSessionId ? { examSessionId: details.examSessionId } : {}),
      ...(resolvedProfile
        ? {
            studentProfileId: resolvedProfile.id,
            studentVerificationStatus: resolvedProfile.verificationStatus,
          }
        : {}),
      ...(trimmedEnrollment ? { enrollmentNumber: trimmedEnrollment } : {}),
      questionOrder,
      optionOrder,
      studentReference,
      studentName: resolvedProfile?.fullName ?? details.studentName.trim(),
      studentEmail: details.studentEmail?.trim(),
      studentId: trimmedEnrollment || studentReference,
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
      examId: exam.id,
      submissionId,
      sessionId,
      studentReference,
      type: 'student_entered',
      actor: 'student',
      metadata: {
        studentName: submission.studentName,
        ...(resolvedProfile ? { studentProfileId: resolvedProfile.id } : {}),
        ...(details.examSessionId ? { examSessionId: details.examSessionId } : {}),
        ...(trimmedEnrollment ? { enrollmentNumber: trimmedEnrollment } : {}),
      },
    });

    return { ...submission, accessCode, attemptSecret };
  }

  async getSubmissionByReference(studentReference: string): Promise<ExamSubmission | undefined> {
    this.seedData();
    const normalized = normalizeStudentReference(studentReference);
    for (const sub of this.stores.submissionsStore.values()) {
      if (normalizeStudentReference(sub.studentReference || sub.studentId || '') === normalized) {
        return this.enrichSubmissionWithStudent(sub);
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
    return sub ? this.enrichSubmissionWithStudent(sub) : undefined;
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
            : input.trigger
            ? { trigger: input.trigger }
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
        ...(input.trigger ? { trigger: input.trigger } : {}),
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
    const sanitized = validateAndSanitizeStudentAnswer(
      exam,
      this.getQuestionLookupForExam(exam.id),
      answer
    );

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

  async getExamMonitorData(
    examId: string,
    nowMs = Date.now(),
    options?: { sessionId?: string }
  ): Promise<ExamMonitorData> {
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

    const examSessions: MonitorBatchSessionSummary[] = Array.from(
      this.stores.examSessionsStore.values()
    )
      .filter((s) => s.examId === examId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((s) => {
        const inst = this.stores.instructorsStore.get(s.instructorId);
        return {
          id: s.id,
          examId: s.examId,
          title: s.title,
          instructorId: s.instructorId,
          instructorName: inst?.displayName || s.instructorId,
          durationMinutes: s.durationMinutes,
          status: s.status,
          startedAt: s.startedAt,
          closedAt: s.closedAt,
          ...(this.isDemoStore ? { isDemo: true } : {}),
        };
      });

    return applyMonitorSessionFilter(
      {
        exam,
        config: normalizeExamSessionConfig(exam),
        availability: checkExamAvailability(exam, nowMs),
        overview: computeMonitorOverview(sessions),
        sessions,
        recentEvents: await this.listSessionEvents({ examId, limit: 50, sortOrder: 'desc' }),
        examSessions,
      },
      options?.sessionId
    );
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

    const exam = this.stores.examsStore.get(sub.examId)!;
    const qLookup = this.getQuestionLookupForExam(sub.examId);
    const rawQ = qLookup.get(questionId);
    if (!rawQ || !isManualGradedQuestionType(rawQ.type)) {
      throw new Error(`Question ${questionId} does not support manual rubric grading.`);
    }
    const q = resolveQuestionForSubmission(rawQ, sub, exam);

    const totalAwarded = validatePracticalCriteriaMarks(q, criteriaMarks);

    if (!sub.practicalGrades) sub.practicalGrades = {};
    sub.practicalGrades[questionId] = {
      questionId,
      criteriaMarks,
      marksAwarded: totalAwarded,
      maxMarks: q.marks,
      feedback: feedback?.trim() || undefined,
      gradedAt: new Date().toISOString(),
    };

    const report = evaluateSubmissionAgainstExam(sub, exam, qLookup);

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

  async saveOverallFeedback(
    submissionId: string,
    overallFeedback: string,
    instructorId?: string
  ) {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    if (sub.status === 'in_progress') {
      throw new Error('Cannot save overall instructor feedback before the examination is submitted.');
    }

    const trimmed = typeof overallFeedback === 'string' ? overallFeedback.trim() : '';
    if (trimmed.length > 5000) {
      throw new Error('Overall instructor feedback cannot exceed 5,000 characters.');
    }

    const updated: ExamSubmission = {
      ...sub,
      overallFeedback: trimmed.length > 0 ? trimmed : undefined,
      overallFeedbackUpdatedAt: new Date().toISOString(),
      overallFeedbackBy: instructorId || sub.overallFeedbackBy,
    };

    this.stores.submissionsStore.set(submissionId, updated);
    this.persistSubmissions();

    const exam = this.stores.examsStore.get(updated.examId)!;
    const qLookup = this.getQuestionLookupForExam(updated.examId);
    const report = evaluateSubmissionAgainstExam(updated, exam, qLookup);
    return { submission: updated, report };
  }

  async finalizeGrading(submissionId: string): Promise<ExamSubmission> {
    this.seedData();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const exam = this.stores.examsStore.get(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const { missingPracticalIds } = getMissingPracticalGradeIds(
      exam,
      this.getQuestionLookupForExam(exam.id),
      sub.practicalGrades
    );
    if (missingPracticalIds.length > 0) {
      throw new Error(
        `Cannot finalize evaluation. ${missingPracticalIds.length} manual rubric question(s) remain unreviewed.`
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
      throw new Error('Cannot publish result while manual grading questions are pending review.');
    }
    const exam = this.stores.examsStore.get(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const { requiredPracticalIds, missingPracticalIds } = getMissingPracticalGradeIds(
      exam,
      this.getQuestionLookupForExam(exam.id),
      sub.practicalGrades
    );

    if (missingPracticalIds.length > 0) {
      throw new Error(
        `Cannot publish result: ${missingPracticalIds.length} manual grading question(s) lack instructor grading records.`
      );
    }

    if (
      requiredPracticalIds.length > 0 &&
      sub.evaluationStatus !== 'ready_to_publish' &&
      sub.evaluationStatus !== 'published'
    ) {
      throw new Error('Manual evaluation must be finalized before publishing.');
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
    return evaluateSubmissionAgainstExam(sub, exam, this.getQuestionLookupForExam(exam.id));
  }

  async listAllSubmissions(): Promise<ExamSubmission[]> {
    this.seedData();
    return Array.from(this.stores.submissionsStore.values())
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
      .map((s) => this.enrichSubmissionWithStudent(s));
  }

  async listSubmissionsForExam(examId: string): Promise<ExamSubmission[]> {
    this.seedData();
    return Array.from(this.stores.submissionsStore.values())
      .filter((s) => s.examId === examId)
      .map((s) => this.enrichSubmissionWithStudent(s));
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
      this.getQuestionLookupForExam(rawExam.id),
      snapshot,
      events
    );
  }

  async listApprovedQuestionBankSummaries(): Promise<ExamBuilderQuestionSummary[]> {
    this.seedData();
    return buildApprovedQuestionBankSummaries(this.stores.questionsStore.values());
  }

  async listInstructors(): Promise<InstructorProfile[]> {
    this.seedData();
    return Array.from(this.stores.instructorsStore.values()).filter((i) => i.isActive);
  }

  async getInstructorById(id: string): Promise<InstructorProfile | undefined> {
    this.seedData();
    return this.stores.instructorsStore.get(id);
  }

  private toSessionListItem(session: ExamSession): ExamSessionListItem {
    const exam = this.stores.examsStore.get(session.examId);
    const instructor = this.stores.instructorsStore.get(session.instructorId);
    return buildExamSessionListItem(session, {
      examTitle: exam?.title || session.examId,
      instructorName: instructor?.displayName || session.instructorId,
      submissions: Array.from(this.stores.submissionsStore.values()),
    });
  }

  async createExamSession(
    input: CreateExamSessionInput,
    instructorId: string
  ): Promise<ExamSessionListItem> {
    this.seedData();
    const instructor = this.stores.instructorsStore.get(instructorId);
    if (!instructor || !instructor.isActive) {
      throw new ExamRepositoryError('Authenticated instructor profile was not found.', 403);
    }

    const exam = this.stores.examsStore.get(input.examId);
    if (!exam) {
      throw new ExamRepositoryError(`Examination ${input.examId} not found.`, 404);
    }
    if (exam.status !== 'published') {
      throw new ExamRepositoryError(
        'Only published examinations can be used to create a session.',
        400
      );
    }

    const duration = Math.round(input.durationMinutes);
    if (!Number.isFinite(duration) || duration <= 0 || duration > 480) {
      throw new ExamRepositoryError('Session duration must be between 1 and 480 minutes.', 400);
    }

    const nowIso = new Date().toISOString();
    const rawSessionId = generateRepositoryId('esess');
    const sessionId = this.isDemoStore ? `demo-${rawSessionId}` : rawSessionId;
    const rawTitle = input.title?.trim();
    const normalizedTitle = this.isDemoStore
      ? rawTitle && rawTitle.startsWith('[DEMO]')
        ? rawTitle
        : `[DEMO] ${rawTitle || `${exam.title} (Demo Sitting)`}`
      : rawTitle || undefined;

    const session: ExamSession = {
      id: sessionId,
      examId: exam.id,
      instructorId: instructor.id,
      ...(this.isDemoStore ? { isDemo: true } : {}),
      title: normalizedTitle,
      durationMinutes: duration,
      status: 'draft',
      focusMode: input.focusMode
        ? resolveFocusConfig(input.focusMode, resolveFocusConfig(exam.focusMode))
        : resolveFocusConfig(exam.focusMode),
      allowReentry: Boolean(input.allowReentry),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.stores.examSessionsStore.set(session.id, session);
    this.persistExamSessions();
    return this.toSessionListItem(session);
  }

  async listExamSessions(
    filter: { examId?: string; instructorId?: string } = {}
  ): Promise<ExamSessionListItem[]> {
    this.seedData();
    return Array.from(this.stores.examSessionsStore.values())
      .filter((s) => (!filter.examId || s.examId === filter.examId))
      .filter((s) => (!filter.instructorId || s.instructorId === filter.instructorId))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((s) => this.toSessionListItem(s));
  }

  async getExamSession(sessionId: string): Promise<ExamSession | undefined> {
    this.seedData();
    return this.stores.examSessionsStore.get(sessionId);
  }

  async getExamSessionDetailForInstructor(
    sessionId: string,
    instructorId: string
  ): Promise<{ session: ExamSessionListItem; submissions: SubmissionListSummary[] } | null> {
    this.seedData();
    const session = this.stores.examSessionsStore.get(sessionId);
    if (!session) return null;
    if (session.instructorId !== instructorId) {
      throw new ExamRepositoryError(
        'You do not have permission to view another instructor\'s session.',
        403
      );
    }
    const submissions = Array.from(this.stores.submissionsStore.values())
      .filter((s) => s.examSessionId === sessionId)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
      .map((s) => buildSubmissionListSummary(this.enrichSubmissionWithStudent(s)));

    return {
      session: this.toSessionListItem(session),
      submissions,
    };
  }

  async startExamSession(
    sessionId: string,
    instructorId: string
  ): Promise<StartSessionCredentialsResult> {
    this.seedData();
    const session = this.stores.examSessionsStore.get(sessionId);
    if (!session) {
      throw new ExamRepositoryError('Examination session not found.', 404);
    }
    if (session.instructorId !== instructorId) {
      throw new ExamRepositoryError(
        'You do not have permission to start another instructor\'s session.',
        403
      );
    }
    if (session.status !== 'draft') {
      throw new ExamRepositoryError('Only draft examination sessions can be started.', 400);
    }

    const exam = this.stores.examsStore.get(session.examId);
    if (!exam || exam.status !== 'published') {
      throw new ExamRepositoryError(
        'The selected examination must be published before starting a session.',
        400
      );
    }

    const rawInvitationToken = generateSessionInvitationToken();
    const invitationToken = this.isDemoStore ? `demo_${rawInvitationToken}` : rawInvitationToken;
    const accessCode = generateSessionAccessCode();
    const [accessTokenHash, accessCodeHash] = await Promise.all([
      Promise.resolve(hashSessionInvitationToken(invitationToken)),
      hashSessionAccessCode(accessCode),
    ]);

    const nowIso = new Date().toISOString();
    const updated: ExamSession = {
      ...session,
      status: 'active',
      accessTokenHash,
      accessCodeHash,
      startedAt: nowIso,
      updatedAt: nowIso,
    };
    this.stores.examSessionsStore.set(sessionId, updated);
    this.persistExamSessions();

    return {
      session: this.toSessionListItem(updated),
      invitationToken,
      invitationPath: `/join/${invitationToken}`,
      accessCode,
    };
  }

  async regenerateExamSessionCredentials(
    sessionId: string,
    instructorId: string
  ): Promise<StartSessionCredentialsResult> {
    this.seedData();
    const session = this.stores.examSessionsStore.get(sessionId);
    if (!session) {
      throw new ExamRepositoryError('Examination session not found.', 404);
    }
    if (session.instructorId !== instructorId) {
      throw new ExamRepositoryError(
        'You do not have permission to manage another instructor\'s session.',
        403
      );
    }
    if (session.status !== 'active') {
      throw new ExamRepositoryError(
        'Credentials can only be regenerated for active examination sessions.',
        400
      );
    }

    const rawInvitationToken = generateSessionInvitationToken();
    const invitationToken = this.isDemoStore ? `demo_${rawInvitationToken}` : rawInvitationToken;
    const accessCode = generateSessionAccessCode();
    const [accessTokenHash, accessCodeHash] = await Promise.all([
      Promise.resolve(hashSessionInvitationToken(invitationToken)),
      hashSessionAccessCode(accessCode),
    ]);

    const nowIso = new Date().toISOString();
    const updated: ExamSession = {
      ...session,
      accessTokenHash,
      accessCodeHash,
      updatedAt: nowIso,
    };
    this.stores.examSessionsStore.set(sessionId, updated);
    this.persistExamSessions();

    return {
      session: this.toSessionListItem(updated),
      invitationToken,
      invitationPath: `/join/${invitationToken}`,
      accessCode,
    };
  }

  async closeExamSession(sessionId: string, instructorId: string): Promise<ExamSessionListItem> {
    this.seedData();
    const session = this.stores.examSessionsStore.get(sessionId);
    if (!session) {
      throw new ExamRepositoryError('Examination session not found.', 404);
    }
    if (session.instructorId !== instructorId) {
      throw new ExamRepositoryError(
        'You do not have permission to close another instructor\'s session.',
        403
      );
    }
    if (session.status === 'closed') {
      throw new ExamRepositoryError('This examination session is already closed.', 400);
    }

    const nowIso = new Date().toISOString();
    const updated: ExamSession = {
      ...session,
      status: 'closed',
      closedAt: nowIso,
      updatedAt: nowIso,
    };
    this.stores.examSessionsStore.set(sessionId, updated);
    this.persistExamSessions();
    return this.toSessionListItem(updated);
  }

  async getPublicSessionByToken(invitationToken: string): Promise<PublicSessionSummary | null> {
    this.seedData();
    if (!isValidSessionInvitationTokenFormat(invitationToken)) {
      return null;
    }
    const tokenHash = hashSessionInvitationToken(invitationToken);
    let found: ExamSession | undefined;
    for (const s of this.stores.examSessionsStore.values()) {
      if (s.accessTokenHash && s.accessTokenHash === tokenHash) {
        found = s;
        break;
      }
    }
    if (!found || found.status === 'draft') {
      return null;
    }
    const exam = this.stores.examsStore.get(found.examId);
    if (!exam || exam.status !== 'published') {
      return null;
    }
    const instructor = this.stores.instructorsStore.get(found.instructorId);
    return buildPublicSessionSummary(
      found,
      exam,
      instructor?.displayName || found.instructorId
    );
  }

  async joinExamSessionWithCode(
    invitationToken: string,
    input: SessionJoinInput
  ): Promise<SessionJoinResult> {
    this.seedData();
    if (!isValidSessionInvitationTokenFormat(invitationToken)) {
      throw new ExamRepositoryError('Invitation link or access code is invalid.', 403);
    }

    const tokenHash = hashSessionInvitationToken(invitationToken);
    let session: ExamSession | undefined;
    for (const s of this.stores.examSessionsStore.values()) {
      if (s.accessTokenHash && s.accessTokenHash === tokenHash) {
        session = s;
        break;
      }
    }

    if (!session || session.status === 'draft' || !session.accessCodeHash) {
      throw new ExamRepositoryError('Invitation link or access code is invalid.', 403);
    }
    if (session.status === 'closed') {
      throw new ExamRepositoryError(
        'This examination session has been closed and is no longer accepting new entries.',
        403
      );
    }

    const codeOk = await verifySessionAccessCode(input.accessCode, session.accessCodeHash);
    if (!codeOk) {
      throw new ExamRepositoryError('Invitation link or access code is invalid.', 403);
    }

    const fullName = typeof input.fullName === 'string' ? input.fullName.trim() : '';
    if (fullName.length < 2) {
      throw new ExamRepositoryError('Student full name is required.', 400);
    }

    if (!isValidEnrollmentNumber(input.enrollmentNumber)) {
      throw new ExamRepositoryError(
        'Please enter a valid enrollment or roll number (2–64 alphanumeric characters).',
        400
      );
    }

    const exam = this.stores.examsStore.get(session.examId);
    if (!exam || exam.status !== 'published') {
      throw new ExamRepositoryError('Examination is not available for entry.', 400);
    }

    const instructor = this.stores.instructorsStore.get(session.instructorId);
    const summary = buildPublicSessionSummary(
      session,
      exam,
      instructor?.displayName || session.instructorId
    );

    const studentProfile = this.findOrCreateStudentProfile(fullName, input.enrollmentNumber);
    const normEnrollment = studentProfile.normalizedEnrollmentNumber;

    for (const existing of this.stores.submissionsStore.values()) {
      if (
        existing.examSessionId === session.id &&
        existing.enrollmentNumber &&
        normalizeEnrollmentNumber(existing.enrollmentNumber) === normEnrollment
      ) {
        const curStatus = resolveStoredSessionStatus(existing);
        const isAuthorizedSubmission =
          input.authorizedAttemptSubmissionId === existing.id ||
          Boolean(input.authorizedAttemptSubmissionIds?.includes(existing.id));
        const canResumeSameHolder =
          existing.status === 'in_progress' &&
          !isTerminalSessionStatus(curStatus) &&
          isAuthorizedSubmission;

        if (canResumeSameHolder) {
          if (!existing.studentProfileId) {
            existing.studentProfileId = studentProfile.id;
            this.stores.submissionsStore.set(existing.id, existing);
            this.persistSubmissions();
          }
          return {
            session: summary,
            submission: this.enrichSubmissionWithStudent(existing),
            studentReference: existing.studentReference,
            resultAccessCode: '',
            isExistingAttempt: true,
            studentProfile,
          };
        }

        const isUnenteredRetry =
          existing.status === 'in_progress' &&
          curStatus === 'waiting' &&
          !existing.activeTabToken &&
          !existing.rulesAcknowledgedAt &&
          typeof input.clientAttemptKey === 'string' &&
          input.clientAttemptKey.trim().length >= 12 &&
          existing.clientAttemptKey === input.clientAttemptKey.trim();

        if (isUnenteredRetry) {
          const { attemptSecret, attemptSecretHash } = generateAttemptSecret();
          existing.attemptSecretHash = attemptSecretHash;
          existing.studentProfileId = existing.studentProfileId ?? studentProfile.id;
          this.stores.submissionsStore.set(existing.id, existing);
          this.persistSubmissions();
          return {
            session: summary,
            submission: this.enrichSubmissionWithStudent(existing),
            studentReference: existing.studentReference,
            resultAccessCode: '',
            attemptSecret,
            isExistingAttempt: true,
            studentProfile,
          };
        }

        const canRecoverAuthorizedAttempt =
          Boolean(existing.recoveryAuthorizedAt) &&
          existing.status === 'in_progress' &&
          !['submitted', 'force_submitted', 'expired', 'disqualified', 'suspended'].includes(
            curStatus
          );

        if (canRecoverAuthorizedAttempt) {
          const { attemptSecret, attemptSecretHash } = generateAttemptSecret();
          const recoveryAuthBy = existing.recoveryAuthorizedBy;
          existing.attemptSecretHash = attemptSecretHash;
          existing.recoveryAuthorizedAt = undefined;
          existing.connectionStatus = 'connected';
          existing.studentProfileId = existing.studentProfileId ?? studentProfile.id;
          this.stores.submissionsStore.set(existing.id, existing);
          this.persistSubmissions();

          this.appendSessionEvent({
            examId: session.examId,
            submissionId: existing.id,
            sessionId: existing.sessionId,
            studentReference: existing.studentReference,
            type: 'student_entered',
            actor: 'student',
            metadata: {
              recoveredAttempt: true,
              recoveryAuthorizedBy: recoveryAuthBy,
              enrollmentNumber: existing.enrollmentNumber,
            },
          });

          return {
            session: summary,
            submission: this.enrichSubmissionWithStudent(existing),
            studentReference: existing.studentReference,
            resultAccessCode: '',
            attemptSecret,
            isExistingAttempt: true,
            studentProfile,
          };
        }

        throw new ExamRepositoryError(
          'This enrollment number has already registered an attempt in this examination session. If your browser restarted or you switched computers, ask your instructor to authorize recovery.',
          409
        );
      }
    }

    const started = await this.provisionSubmissionAttempt(
      exam,
      {
        studentName: studentProfile.fullName,
        enrollmentNumber: studentProfile.enrollmentNumber,
        examSessionId: session.id,
        clientAttemptKey: input.clientAttemptKey?.trim(),
      },
      session.durationMinutes,
      studentProfile
    );

    const { accessCode: resultAccessCode, attemptSecret, isExistingAttempt, ...submission } = started;
    return {
      session: this.toSessionListItem(session)
        ? buildPublicSessionSummary(
            session,
            exam,
            instructor?.displayName || session.instructorId
          )
        : summary,
      submission,
      studentReference: started.studentReference,
      resultAccessCode,
      attemptSecret,
      isExistingAttempt,
      studentProfile,
    };
  }

  async listStudentProfiles(
    filter: { verificationStatus?: StudentVerificationStatus } = {}
  ): Promise<StudentProfile[]> {
    this.seedData();
    return Array.from(this.stores.studentProfilesStore.values())
      .filter(
        (p) => !filter.verificationStatus || p.verificationStatus === filter.verificationStatus
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getStudentProfileById(studentId: string): Promise<StudentProfile | undefined> {
    this.seedData();
    return this.stores.studentProfilesStore.get(studentId);
  }

  async getStudentProfileByEnrollment(enrollmentNumber: string): Promise<StudentProfile | undefined> {
    this.seedData();
    const norm = normalizeEnrollmentNumber(enrollmentNumber);
    for (const profile of this.stores.studentProfilesStore.values()) {
      if (profile.normalizedEnrollmentNumber === norm) {
        return profile;
      }
    }
    return undefined;
  }

  async verifyStudentIdentity(
    studentId: string,
    instructorId: string,
    status: StudentVerificationStatus
  ): Promise<StudentProfile> {
    this.seedData();
    const instructor = this.stores.instructorsStore.get(instructorId);
    if (!instructor || !instructor.isActive) {
      throw new ExamRepositoryError('Instructor identity not authorized.', 403);
    }

    const profile = this.stores.studentProfilesStore.get(studentId);
    if (!profile) {
      throw new ExamRepositoryError('Student profile not found.', 404);
    }

    const nowIso = new Date().toISOString();
    const updated: StudentProfile = {
      ...profile,
      verificationStatus: status,
      verifiedBy: status === 'verified' ? instructorId : undefined,
      verifiedAt: status === 'verified' ? nowIso : undefined,
      updatedAt: nowIso,
    };

    this.stores.studentProfilesStore.set(studentId, updated);
    this.persistStudents();
    return updated;
  }

  async authorizeAttemptRecovery(
    submissionId: string,
    instructorId: string
  ): Promise<ExamSubmission> {
    this.seedData();
    const instructor = this.stores.instructorsStore.get(instructorId);
    if (!instructor || !instructor.isActive) {
      throw new ExamRepositoryError('Instructor identity not authorized.', 403);
    }

    const sub = this.stores.submissionsStore.get(submissionId);
    if (!sub) {
      throw new ExamRepositoryError('Submission not found.', 404);
    }

    if (sub.examSessionId) {
      const session = this.stores.examSessionsStore.get(sub.examSessionId);
      if (session && session.instructorId !== instructorId) {
        throw new ExamRepositoryError(
          'You cannot authorize recovery for another instructor\'s session.',
          403
        );
      }
    }

    const curStatus = resolveStoredSessionStatus(sub);
    if (
      sub.status !== 'in_progress' ||
      ['submitted', 'force_submitted', 'expired', 'disqualified', 'suspended'].includes(curStatus)
    ) {
      throw new ExamRepositoryError(
        'Recovery can only be authorized for an active in-progress attempt that has not been submitted or suspended.',
        409
      );
    }

    const nowIso = new Date().toISOString();
    const updated: ExamSubmission = {
      ...sub,
      recoveryAuthorizedAt: nowIso,
      recoveryAuthorizedBy: instructorId,
    };
    this.stores.submissionsStore.set(submissionId, updated);
    this.persistSubmissions();

    this.appendSessionEvent({
      examId: sub.examId,
      submissionId: sub.id,
      sessionId: sub.sessionId,
      studentReference: sub.studentReference,
      type: 'instructor_added_note',
      actor: 'instructor',
      metadata: {
        instructorId,
        action: 'instructor_authorized_recovery',
        authorizedAt: nowIso,
        enrollmentNumber: sub.enrollmentNumber,
      },
    });

    return this.enrichSubmissionWithStudent(updated);
  }

  async resetSubmissions(): Promise<void> {
    this.stores.submissionsStore.clear();
    this.stores.sessionEventsStore.length = 0;
    this.persistSubmissions();
    this.persistSessionEvents();
  }

  async resetDemoData(): Promise<void> {
    this.stores.examSessionsStore.clear();
    this.stores.submissionsStore.clear();
    this.stores.studentProfilesStore.clear();
    this.stores.sessionEventsStore.length = 0;
    if (this.persistToDisk) {
      for (const f of [this.sessionsFile, this.submissionsFile, this.eventsFile, this.studentsFile]) {
        try {
          if (fs.existsSync(f)) fs.unlinkSync(f);
        } catch {
          // Ignore file removal failures during reset
        }
      }
    }
  }

  async resetExamsToDefault(): Promise<void> {
    this.seedData();
    const defaultExam = this.stores.examsStore.get(DEFAULT_EXAM_ID);
    const bbaExam = buildBbaExamDefinition(this.stores.questionsStore);
    const legacyBbaExam = buildLegacyBbaExamDefinition(this.stores.questionsStore);
    const bcaExam = buildBcaExamDefinition(this.stores.questionsStore);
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
    this.stores.examsStore.set(BBA_EXAM_ID, bbaExam);
    this.stores.examsStore.set(BBA_LEGACY_EXAM_ID, legacyBbaExam);
    this.stores.examsStore.set(BCA_EXAM_ID, bcaExam);
    this.ensureTemporaryBbaCatalog();
    this.persistExams();
  }
}
