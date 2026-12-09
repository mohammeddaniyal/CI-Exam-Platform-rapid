import path from 'path';
import {
  getActivePersistenceDriver,
  isDevelopmentDemoModeAllowed,
  type PersistenceDriver,
} from '@/utils/supabase/admin';
import { LocalFileExamAdapter } from './adapters/local-file-adapter';
import { SupabasePostgresAdapter } from './adapters/supabase-postgres-adapter';
import { BBA_EXAM_ID } from '@/data/bba-exam-blueprint';
import { computeMonitorOverview } from './repository-helpers';
import {
  ExamRepositoryError,
  type CreateExamInput,
  type ExamRepositoryAdapter,
  type UpdateExamConfigInput,
} from './repository-types';
import type { ExamSubmission, StartSessionCredentialsResult } from '@/types/exam';

export {
  ExamRepositoryError,
  type CreateExamInput,
  type ExamMonitorData,
  type ExamMonitorSessionRow,
  type ExamRepositoryAdapter,
  type ExamSettingsSummaryData,
  type InstructorSubmissionDetailData,
  type SubmissionSessionSnapshot,
  type UpdateExamConfigInput,
} from './repository-types';

let overrideAdapterForTests: ExamRepositoryAdapter | null = null;
const cachedAdapters = new Map<PersistenceDriver, ExamRepositoryAdapter>();
let cachedDemoAdapter: LocalFileExamAdapter | null = null;

const DEMO_STORAGE_DIR = path.resolve(process.cwd(), '.data-demo');

export function isDemoSessionId(sessionId: string | undefined | null): boolean {
  return Boolean(
    isDevelopmentDemoModeAllowed() &&
      typeof sessionId === 'string' &&
      sessionId.startsWith('demo-esess-')
  );
}

export function isDemoSubmissionId(submissionId: string | undefined | null): boolean {
  return Boolean(
    isDevelopmentDemoModeAllowed() &&
      typeof submissionId === 'string' &&
      submissionId.startsWith('demo-sub-')
  );
}

export function isDemoInvitationToken(token: string | undefined | null): boolean {
  return Boolean(
    isDevelopmentDemoModeAllowed() &&
      typeof token === 'string' &&
      token.trim().startsWith('demo_')
  );
}

export function setExamRepositoryAdapterForTests(adapter: ExamRepositoryAdapter | null): void {
  if (process.env.NODE_ENV === 'production' && adapter !== null) {
    throw new Error('Cannot override ExamRepository adapter in production.');
  }
  overrideAdapterForTests = adapter;
}

export function getExamRepositoryAdapter(): ExamRepositoryAdapter {
  if (overrideAdapterForTests) {
    return overrideAdapterForTests;
  }

  const driver = getActivePersistenceDriver();
  const existing = cachedAdapters.get(driver);
  if (existing) {
    return existing;
  }

  let adapter: ExamRepositoryAdapter;
  if (driver === 'supabase') {
    adapter = new SupabasePostgresAdapter();
  } else if (driver === 'memory') {
    adapter = new LocalFileExamAdapter({ persistToDisk: false });
  } else {
    adapter = new LocalFileExamAdapter({ persistToDisk: true });
  }

  cachedAdapters.set(driver, adapter);
  return adapter;
}

/**
 * Isolated development-only repository targeting `.data-demo/` (or in-memory in Vitest).
 * Strictly unavailable whenever NODE_ENV=production or VERCEL=1.
 */
export function getDemoExamRepositoryAdapter(): LocalFileExamAdapter {
  if (!isDevelopmentDemoModeAllowed()) {
    throw new ExamRepositoryError('Development demo mode is disabled in production.', 403);
  }

  if (!cachedDemoAdapter) {
    cachedDemoAdapter = new LocalFileExamAdapter({
      persistToDisk: true,
      storageDir: DEMO_STORAGE_DIR,
      globalStoreKey: '__codeImpactDemoExamStores',
      isDemoStore: true,
    });
  }
  return cachedDemoAdapter;
}

function getDemoAdapterIfActive(): LocalFileExamAdapter | null {
  if (!isDevelopmentDemoModeAllowed()) return null;
  const demo = getDemoExamRepositoryAdapter();
  return demo.hasAnyRecords() ? demo : null;
}

function adapterForSubmission(submissionId: string): ExamRepositoryAdapter {
  if (isDemoSubmissionId(submissionId)) {
    return getDemoExamRepositoryAdapter();
  }
  return getExamRepositoryAdapter();
}

function adapterForSession(sessionId: string): ExamRepositoryAdapter {
  if (isDemoSessionId(sessionId)) {
    return getDemoExamRepositoryAdapter();
  }
  return getExamRepositoryAdapter();
}

export async function createAndStartDemoSession(options: {
  examId?: string;
  durationMinutes?: number;
  title?: string;
  instructorId?: string;
} = {}): Promise<StartSessionCredentialsResult> {
  if (!isDevelopmentDemoModeAllowed()) {
    throw new ExamRepositoryError('Development demo mode is disabled in production.', 403);
  }

  const demo = getDemoExamRepositoryAdapter();
  const exams = await demo.listExams();
  const published = exams.filter((e) => e.status === 'published');
  const chosenExam =
    (options.examId ? published.find((e) => e.id === options.examId) : undefined) ||
    published.find((e) => e.id === BBA_EXAM_ID) ||
    published[0];

  if (!chosenExam) {
    throw new ExamRepositoryError('No published examination available for demo session.', 400);
  }

  const resolvedInstructorId =
    options.instructorId && (await demo.getInstructorById(options.instructorId))
      ? options.instructorId
      : 'demo-inst-dev';

  const duration =
    typeof options.durationMinutes === 'number' &&
    Number.isFinite(options.durationMinutes) &&
    options.durationMinutes > 0
      ? Math.round(options.durationMinutes)
      : chosenExam.durationMinutes;

  const created = await demo.createExamSession(
    {
      examId: chosenExam.id,
      title: options.title?.trim() || `[DEMO] ${chosenExam.title}`,
      durationMinutes: duration,
    },
    resolvedInstructorId
  );

  return demo.startExamSession(created.id, resolvedInstructorId);
}

export async function resetDemoSessionsData(): Promise<void> {
  if (!isDevelopmentDemoModeAllowed()) {
    throw new ExamRepositoryError('Development demo mode is disabled in production.', 403);
  }
  await getDemoExamRepositoryAdapter().resetDemoData();
}

export const ExamRepository: ExamRepositoryAdapter = {
  getAllQuestions: () => getExamRepositoryAdapter().getAllQuestions(),
  getApprovedQuestions: () => getExamRepositoryAdapter().getApprovedQuestions(),
  getActiveExamQuestions: () => getExamRepositoryAdapter().getActiveExamQuestions(),
  getUnusedBankQuestions: () => getExamRepositoryAdapter().getUnusedBankQuestions(),
  getQuestionSelectionSummary: () => getExamRepositoryAdapter().getQuestionSelectionSummary(),
  getQuestionById: (id) => getExamRepositoryAdapter().getQuestionById(id),

  listExams: () => getExamRepositoryAdapter().listExams(),
  getExamById: (id) => getExamRepositoryAdapter().getExamById(id),
  getExam: (id) => getExamRepositoryAdapter().getExam(id),
  createExam: (data: CreateExamInput) => getExamRepositoryAdapter().createExam(data),
  publishExam: (id) => getExamRepositoryAdapter().publishExam(id),
  updateExamConfig: (id, updates: UpdateExamConfigInput) =>
    getExamRepositoryAdapter().updateExamConfig(id, updates),
  pauseExam: (id, reason) => getExamRepositoryAdapter().pauseExam(id, reason),
  resumeExam: (id, reason) => getExamRepositoryAdapter().resumeExam(id, reason),
  extendExamGlobalTime: (id, additionalMinutes, reason) =>
    getExamRepositoryAdapter().extendExamGlobalTime(id, additionalMinutes, reason),
  closeExam: (id, reason) => getExamRepositoryAdapter().closeExam(id, reason),

  getStudentExamPayload: (examId, submission) =>
    getExamRepositoryAdapter().getStudentExamPayload(examId, submission),
  getStudentExamSummary: (examId) => getExamRepositoryAdapter().getStudentExamSummary(examId),

  startSubmission: (examId, details) => getExamRepositoryAdapter().startSubmission(examId, details),
  getSubmissionByReference: async (ref): Promise<ExamSubmission | undefined> => {
    const primary = await getExamRepositoryAdapter().getSubmissionByReference(ref);
    if (primary) return primary;
    const demo = getDemoAdapterIfActive();
    return demo ? demo.getSubmissionByReference(ref) : undefined;
  },
  getSubmission: (submissionId) => adapterForSubmission(submissionId).getSubmission(submissionId),
  expireSessionIfElapsed: (submissionId, nowMs) =>
    adapterForSubmission(submissionId).expireSessionIfElapsed(submissionId, nowMs),
  getSubmissionSessionSnapshot: (submissionId, tabId, nowMs) =>
    adapterForSubmission(submissionId).getSubmissionSessionSnapshot(submissionId, tabId, nowMs),

  enterSession: (submissionId, options) =>
    adapterForSubmission(submissionId).enterSession(submissionId, options),
  recordHeartbeat: (submissionId, options) =>
    adapterForSubmission(submissionId).recordHeartbeat(submissionId, options),
  claimSessionTab: (submissionId, tabId) =>
    adapterForSubmission(submissionId).claimSessionTab(submissionId, tabId),
  recordFocusEvent: (submissionId, input) =>
    adapterForSubmission(submissionId).recordFocusEvent(submissionId, input),

  saveAnswer: (submissionId, answer, options) =>
    adapterForSubmission(submissionId).saveAnswer(submissionId, answer, options),
  finalizeSubmission: (submissionId, options) =>
    adapterForSubmission(submissionId).finalizeSubmission(submissionId, options),
  finalizeSubmissionIdempotent: (submissionId, options) =>
    adapterForSubmission(submissionId).finalizeSubmissionIdempotent(submissionId, options),

  extendSessionTime: (submissionId, additionalMinutes, reason) =>
    adapterForSubmission(submissionId).extendSessionTime(submissionId, additionalMinutes, reason),
  suspendSession: (submissionId, reason) =>
    adapterForSubmission(submissionId).suspendSession(submissionId, reason),
  resumeSession: (submissionId, reason) =>
    adapterForSubmission(submissionId).resumeSession(submissionId, reason),
  forceSubmitSession: (submissionId, reason) =>
    adapterForSubmission(submissionId).forceSubmitSession(submissionId, reason),
  disqualifySubmission: (submissionId, reason) =>
    adapterForSubmission(submissionId).disqualifySubmission(submissionId, reason),
  addSessionNote: (submissionId, noteText) =>
    adapterForSubmission(submissionId).addSessionNote(submissionId, noteText),

  listSessionEvents: (filter) =>
    filter.submissionId && isDemoSubmissionId(filter.submissionId)
      ? getDemoExamRepositoryAdapter().listSessionEvents(filter)
      : getExamRepositoryAdapter().listSessionEvents(filter),
  getExamMonitorData: async (examId, nowMs, options) => {
    if (options?.sessionId && isDemoSessionId(options.sessionId)) {
      return getDemoExamRepositoryAdapter().getExamMonitorData(examId, nowMs, options);
    }

    const primary = await getExamRepositoryAdapter().getExamMonitorData(examId, nowMs, options);
    if (options?.sessionId) {
      return primary;
    }

    const demo = getDemoAdapterIfActive();
    if (!demo) return primary;

    try {
      const demoData = await demo.getExamMonitorData(examId, nowMs);
      if (demoData.sessions.length === 0 && (!demoData.examSessions || demoData.examSessions.length === 0)) {
        return primary;
      }

      const mergedSessions = [...demoData.sessions, ...primary.sessions].sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );
      const mergedEvents = [...demoData.recentEvents, ...primary.recentEvents]
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 50);
      const mergedBatches = [...(demoData.examSessions || []), ...(primary.examSessions || [])];

      return {
        ...primary,
        overview: computeMonitorOverview(mergedSessions),
        sessions: mergedSessions,
        recentEvents: mergedEvents,
        examSessions: mergedBatches,
      };
    } catch {
      return primary;
    }
  },
  getExamSettingsSummary: (examId, nowMs) =>
    getExamRepositoryAdapter().getExamSettingsSummary(examId, nowMs),

  gradePracticalQuestion: (submissionId, questionId, criteriaMarks, feedback) =>
    adapterForSubmission(submissionId).gradePracticalQuestion(
      submissionId,
      questionId,
      criteriaMarks,
      feedback
    ),
  saveOverallFeedback: (submissionId, overallFeedback, instructorId) =>
    adapterForSubmission(submissionId).saveOverallFeedback(
      submissionId,
      overallFeedback,
      instructorId
    ),
  finalizeGrading: (submissionId) =>
    adapterForSubmission(submissionId).finalizeGrading(submissionId),
  publishResult: (submissionId) => adapterForSubmission(submissionId).publishResult(submissionId),
  reopenResult: (submissionId, reason) =>
    adapterForSubmission(submissionId).reopenResult(submissionId, reason),
  regenerateAccessCode: (submissionId) =>
    adapterForSubmission(submissionId).regenerateAccessCode(submissionId),

  getEvaluationReport: (submissionId) =>
    adapterForSubmission(submissionId).getEvaluationReport(submissionId),
  listAllSubmissions: async () => {
    const primary = await getExamRepositoryAdapter().listAllSubmissions();
    const demo = getDemoAdapterIfActive();
    if (!demo) return primary;
    const demoSubs = await demo.listAllSubmissions();
    return [...demoSubs, ...primary].sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  },
  listSubmissionsForExam: async (examId) => {
    const primary = await getExamRepositoryAdapter().listSubmissionsForExam(examId);
    const demo = getDemoAdapterIfActive();
    if (!demo) return primary;
    const demoSubs = await demo.listSubmissionsForExam(examId);
    return [...demoSubs, ...primary];
  },
  listSubmissionSummaries: async (examId) => {
    const primary = await getExamRepositoryAdapter().listSubmissionSummaries(examId);
    const demo = getDemoAdapterIfActive();
    if (!demo) return primary;
    const demoSummaries = await demo.listSubmissionSummaries(examId);
    return [...demoSummaries, ...primary].sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  },
  getInstructorSubmissionDetailData: (submissionId) =>
    adapterForSubmission(submissionId).getInstructorSubmissionDetailData(submissionId),
  listApprovedQuestionBankSummaries: () =>
    getExamRepositoryAdapter().listApprovedQuestionBankSummaries(),

  listInstructors: () => getExamRepositoryAdapter().listInstructors(),
  getInstructorById: (id) => getExamRepositoryAdapter().getInstructorById(id),
  createExamSession: (input, instructorId) =>
    getExamRepositoryAdapter().createExamSession(input, instructorId),
  listExamSessions: async (filter) => {
    const primary = await getExamRepositoryAdapter().listExamSessions(filter);
    const demo = getDemoAdapterIfActive();
    if (!demo) return primary;
    const demoSessions = await demo.listExamSessions(filter);
    return [...demoSessions, ...primary].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },
  getExamSession: (sessionId) => adapterForSession(sessionId).getExamSession(sessionId),
  getExamSessionDetailForInstructor: (sessionId, instructorId) =>
    adapterForSession(sessionId).getExamSessionDetailForInstructor(sessionId, instructorId),
  startExamSession: (sessionId, instructorId) =>
    adapterForSession(sessionId).startExamSession(sessionId, instructorId),
  regenerateExamSessionCredentials: (sessionId, instructorId) =>
    adapterForSession(sessionId).regenerateExamSessionCredentials(sessionId, instructorId),
  closeExamSession: (sessionId, instructorId) =>
    adapterForSession(sessionId).closeExamSession(sessionId, instructorId),
  getPublicSessionByToken: (invitationToken) =>
    (isDemoInvitationToken(invitationToken)
      ? getDemoExamRepositoryAdapter()
      : getExamRepositoryAdapter()
    ).getPublicSessionByToken(invitationToken),
  joinExamSessionWithCode: (invitationToken, input) =>
    (isDemoInvitationToken(invitationToken)
      ? getDemoExamRepositoryAdapter()
      : getExamRepositoryAdapter()
    ).joinExamSessionWithCode(invitationToken, input),

  listStudentProfiles: async (filter) => {
    const primary = await getExamRepositoryAdapter().listStudentProfiles(filter);
    const demo = getDemoAdapterIfActive();
    if (!demo) return primary;
    const demoStudents = await demo.listStudentProfiles(filter);
    return [...demoStudents, ...primary];
  },
  getStudentProfileById: async (studentId) => {
    const primary = await getExamRepositoryAdapter().getStudentProfileById(studentId);
    if (primary) return primary;
    const demo = getDemoAdapterIfActive();
    return demo ? demo.getStudentProfileById(studentId) : undefined;
  },
  getStudentProfileByEnrollment: async (enrollmentNumber) => {
    const primary = await getExamRepositoryAdapter().getStudentProfileByEnrollment(enrollmentNumber);
    if (primary) return primary;
    const demo = getDemoAdapterIfActive();
    return demo ? demo.getStudentProfileByEnrollment(enrollmentNumber) : undefined;
  },
  verifyStudentIdentity: async (studentId, instructorId, status, sessionId?: string) => {
    if (sessionId && isDemoSessionId(sessionId)) {
      return getDemoExamRepositoryAdapter().verifyStudentIdentity(studentId, instructorId, status);
    }
    const demo = getDemoAdapterIfActive();
    if (demo) {
      const demoFound = await demo.getStudentProfileById(studentId);
      if (demoFound) {
        return demo.verifyStudentIdentity(studentId, 'demo-inst-dev', status);
      }
    }
    return getExamRepositoryAdapter().verifyStudentIdentity(studentId, instructorId, status);
  },
  authorizeAttemptRecovery: (submissionId, instructorId) =>
    adapterForSubmission(submissionId).authorizeAttemptRecovery(submissionId, instructorId),

  resetSubmissions: async () => {
    await getExamRepositoryAdapter().resetSubmissions();
    const demo = getDemoAdapterIfActive();
    if (demo) await demo.resetDemoData();
  },
  resetExamsToDefault: () => getExamRepositoryAdapter().resetExamsToDefault(),
};
