import { getActivePersistenceDriver, type PersistenceDriver } from '@/utils/supabase/admin';
import { LocalFileExamAdapter } from './adapters/local-file-adapter';
import { SupabasePostgresAdapter } from './adapters/supabase-postgres-adapter';
import {
  ExamRepositoryError,
  type CreateExamInput,
  type ExamRepositoryAdapter,
  type UpdateExamConfigInput,
} from './repository-types';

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

  getStudentExamPayload: (examId) => getExamRepositoryAdapter().getStudentExamPayload(examId),
  getStudentExamSummary: (examId) => getExamRepositoryAdapter().getStudentExamSummary(examId),

  startSubmission: (examId, details) => getExamRepositoryAdapter().startSubmission(examId, details),
  getSubmissionByReference: (ref) => getExamRepositoryAdapter().getSubmissionByReference(ref),
  getSubmission: (submissionId) => getExamRepositoryAdapter().getSubmission(submissionId),
  expireSessionIfElapsed: (submissionId, nowMs) =>
    getExamRepositoryAdapter().expireSessionIfElapsed(submissionId, nowMs),
  getSubmissionSessionSnapshot: (submissionId, tabId, nowMs) =>
    getExamRepositoryAdapter().getSubmissionSessionSnapshot(submissionId, tabId, nowMs),

  enterSession: (submissionId, options) =>
    getExamRepositoryAdapter().enterSession(submissionId, options),
  recordHeartbeat: (submissionId, options) =>
    getExamRepositoryAdapter().recordHeartbeat(submissionId, options),
  claimSessionTab: (submissionId, tabId) =>
    getExamRepositoryAdapter().claimSessionTab(submissionId, tabId),
  recordFocusEvent: (submissionId, input) =>
    getExamRepositoryAdapter().recordFocusEvent(submissionId, input),

  saveAnswer: (submissionId, answer, options) =>
    getExamRepositoryAdapter().saveAnswer(submissionId, answer, options),
  finalizeSubmission: (submissionId, options) =>
    getExamRepositoryAdapter().finalizeSubmission(submissionId, options),
  finalizeSubmissionIdempotent: (submissionId, options) =>
    getExamRepositoryAdapter().finalizeSubmissionIdempotent(submissionId, options),

  extendSessionTime: (submissionId, additionalMinutes, reason) =>
    getExamRepositoryAdapter().extendSessionTime(submissionId, additionalMinutes, reason),
  suspendSession: (submissionId, reason) =>
    getExamRepositoryAdapter().suspendSession(submissionId, reason),
  resumeSession: (submissionId, reason) =>
    getExamRepositoryAdapter().resumeSession(submissionId, reason),
  forceSubmitSession: (submissionId, reason) =>
    getExamRepositoryAdapter().forceSubmitSession(submissionId, reason),
  disqualifySubmission: (submissionId, reason) =>
    getExamRepositoryAdapter().disqualifySubmission(submissionId, reason),
  addSessionNote: (submissionId, noteText) =>
    getExamRepositoryAdapter().addSessionNote(submissionId, noteText),

  listSessionEvents: (filter) => getExamRepositoryAdapter().listSessionEvents(filter),
  getExamMonitorData: (examId, nowMs) =>
    getExamRepositoryAdapter().getExamMonitorData(examId, nowMs),
  getExamSettingsSummary: (examId, nowMs) =>
    getExamRepositoryAdapter().getExamSettingsSummary(examId, nowMs),

  gradePracticalQuestion: (submissionId, questionId, criteriaMarks, feedback) =>
    getExamRepositoryAdapter().gradePracticalQuestion(
      submissionId,
      questionId,
      criteriaMarks,
      feedback
    ),
  finalizeGrading: (submissionId) => getExamRepositoryAdapter().finalizeGrading(submissionId),
  publishResult: (submissionId) => getExamRepositoryAdapter().publishResult(submissionId),
  reopenResult: (submissionId, reason) =>
    getExamRepositoryAdapter().reopenResult(submissionId, reason),
  regenerateAccessCode: (submissionId) =>
    getExamRepositoryAdapter().regenerateAccessCode(submissionId),

  getEvaluationReport: (submissionId) =>
    getExamRepositoryAdapter().getEvaluationReport(submissionId),
  listAllSubmissions: () => getExamRepositoryAdapter().listAllSubmissions(),
  listSubmissionsForExam: (examId) => getExamRepositoryAdapter().listSubmissionsForExam(examId),
  listSubmissionSummaries: (examId) => getExamRepositoryAdapter().listSubmissionSummaries(examId),
  getInstructorSubmissionDetailData: (submissionId) =>
    getExamRepositoryAdapter().getInstructorSubmissionDetailData(submissionId),
  listApprovedQuestionBankSummaries: () =>
    getExamRepositoryAdapter().listApprovedQuestionBankSummaries(),

  resetSubmissions: () => getExamRepositoryAdapter().resetSubmissions(),
  resetExamsToDefault: () => getExamRepositoryAdapter().resetExamsToDefault(),
};
