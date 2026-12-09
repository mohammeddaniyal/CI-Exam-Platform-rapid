import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Question,
  QuestionCreator,
  QuestionDifficulty,
  QuestionDomain,
  QuestionSourceReference,
  QuestionStatus,
  QuestionType,
  StudentAnswer,
  SubmissionEvaluationReport,
} from '@/types/question';
import type {
  ConnectionStatus,
  CreateExamSessionInput,
  Exam,
  ExamBuilderQuestionSummary,
  ExamFocusModeConfig,
  ExamSection,
  ExamSession,
  ExamSessionListItem,
  ExamSessionStatus,
  ExamStatus,
  ExamSubmission,
  InstructorProfile,
  InstructorSessionNote,
  PausePolicy,
  PracticalGradeRecord,
  PublicSessionSummary,
  SessionEvent,
  SessionEventType,
  SessionIntervention,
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
import { getAllQuestionIds } from '@/types/exam';
import { createAdminClient } from '@/utils/supabase/admin';
import { ACTIVE_EXAM_DURATION_MINUTES, ACTIVE_EXAM_TOTAL_MARKS } from '@/data/exam-blueprint';
import { SAMPLE_QUESTIONS } from '@/data/sample-questions';
import { ALL_BBA_QUESTIONS, BBA_QUESTIONS } from '@/data/bba-questions';
import {
  BBA_EXAM_ID,
  BBA_EXAM_TOTAL_MARKS,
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
  DEFAULT_FOCUS_MODE_CONFIG,
  DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
  DEFAULT_STALE_THRESHOLD_SECONDS,
  SAVE_GRACE_PERIOD_MS,
  checkExamAvailability,
  computeDerivedSessionState,
  isTerminalSessionStatus,
  normalizeExamSessionConfig,
  resolveStoredSessionStatus,
} from '@/lib/session/session-engine';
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
  DEFAULT_EXAM_ID,
  applyMonitorSessionFilter,
  buildApprovedQuestionBankSummaries,
  buildAttemptShuffleOrders,
  buildDefaultExamDefinition,
  buildExamSessionListItem,
  buildInstructorSubmissionDetailPayload,
  buildPublicSessionSummary,
  buildQuestionSelectionSummaryPayload,
  buildSessionSnapshotFromState,
  buildStaticQuestionMap,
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
  toDbSectionId,
  validateAndSanitizeStudentAnswer,
  validatePracticalCriteriaMarks,
} from '../repository-helpers';

interface DbErrorLike {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
}

interface RpcResponsePayload {
  ok?: boolean;
  status?: number;
  code?: string;
  error?: string;
  existing?: boolean;
  recoveredSecret?: boolean;
  submissionId?: string;
  studentProfileId?: string;
  student?: StudentProfile;
  needsExpire?: boolean;
  staleRetry?: boolean;
  idempotent?: boolean;
  noOp?: boolean;
  alreadySubmitted?: boolean;
  affectedCount?: number;
  countedViolation?: boolean;
  autoSubmitRequired?: boolean;
  resultVersion?: number;
}

interface QuestionContentPayload {
  statement: string;
  shortTitle?: string;
  instructions?: string[];
  responsePlaceholder?: string;
  suggestedWords?: string;
  maxCharacters?: number;
  codeSnippet?: string;
  codeLanguage?: Question['codeLanguage'];
  options?: Question['options'];
  matchingPairs?: Question['matchingPairs'];
  orderingItems?: Question['orderingItems'];
  starterCode?: string;
  starterHtml?: string;
  starterCss?: string;
  acceptedAnswers?: string[];
  timeEstimateSeconds?: number;
}

interface DbQuestionRow {
  id: string;
  version?: number;
  type: QuestionType;
  domain: QuestionDomain;
  topic: string;
  concept: string;
  difficulty?: QuestionDifficulty;
  learning_objective?: string | null;
  source?: QuestionSourceReference | null;
  marks: number | string;
  grading_type: 'auto' | 'manual';
  content: QuestionContentPayload;
  correct_answer: Question['correctAnswer'];
  explanation: string;
  practical_criteria?: Question['practicalCriteria'] | null;
  status: QuestionStatus;
  created_by?: QuestionCreator;
  created_at: string;
  updated_at: string;
  approved_at?: string | null;
  rejection_reason?: string | null;
}

interface DbExamRow {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  duration_minutes: number;
  total_marks: number | string;
  passing_percentage: number | string | null;
  allow_partial_credit?: boolean;
  status: ExamStatus;
  created_at: string;
  updated_at: string;
  published_at?: string | null;
  closed_at?: string | null;
  access_enabled?: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
  is_paused?: boolean;
  paused_at?: string | null;
  total_paused_ms?: number | string | null;
  pause_policy?: PausePolicy | null;
  global_extension_minutes?: number | null;
  heartbeat_interval_seconds?: number | null;
  stale_threshold_seconds?: number | null;
  focus_mode_config?: Partial<ExamFocusModeConfig> | null;
}

interface DbExamSectionRow {
  id: string;
  exam_id: string;
  section_key?: string | null;
  title: string;
  description?: string | null;
  instructions?: string | null;
  order_num: number;
  questions_count: number;
  marks_available: number | string;
}

interface DbSectionQuestionRow {
  exam_id: string;
  db_section_id: string;
  question_id: string;
  order_num: number;
}

interface DbInstructorRow {
  id: string;
  auth_user_id: string;
  display_name: string;
  email?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface DbExamSessionRow {
  id: string;
  exam_id: string;
  instructor_id: string;
  title?: string | null;
  access_token_hash?: string | null;
  access_code_hash?: string | null;
  duration_minutes: number;
  status: ExamSessionStatus;
  focus_mode_config?: Partial<ExamFocusModeConfig> | null;
  allow_reentry?: boolean | null;
  created_at: string;
  updated_at: string;
  started_at?: string | null;
  closed_at?: string | null;
}

interface DbStudentRow {
  id: string;
  full_name: string;
  enrollment_number: string;
  normalized_enrollment_number: string;
  verification_status: StudentVerificationStatus;
  verified_by?: string | null;
  verified_at?: string | null;
  created_at: string;
  updated_at: string;
}

interface DbSubmissionRow {
  id: string;
  exam_id: string;
  exam_session_id?: string | null;
  student_profile_id?: string | null;
  enrollment_number?: string | null;
  question_order?: Record<string, string[]> | null;
  option_order?: Record<string, string[]> | null;
  recovery_authorized_at?: string | null;
  recovery_authorized_by?: string | null;
  student_name: string;
  student_email?: string | null;
  student_id?: string | null;
  student_reference: string;
  client_attempt_key?: string | null;
  attempt_secret_hash?: string | null;
  status: ExamSubmission['status'];
  evaluation_status?: ExamSubmission['evaluationStatus'] | null;
  started_at: string;
  submitted_at?: string | null;
  deadline_at?: string | null;
  original_deadline_at?: string | null;
  effective_deadline_at?: string | null;
  time_used_seconds?: number | null;
  total_marks?: number | string | null;
  marks_obtained?: number | string | null;
  auto_marks_obtained?: number | string | null;
  manual_marks_obtained?: number | string | null;
  percentage?: number | string | null;
  passed?: boolean | null;
  is_pending_review?: boolean | null;
  finalized_at?: string | null;
  published_at?: string | null;
  result_version?: number | null;
  overall_feedback?: string | null;
  overall_feedback_updated_at?: string | null;
  overall_feedback_by?: string | null;
  session_id?: string | null;
  session_status?: SessionStatus | null;
  last_heartbeat_at?: string | null;
  last_activity_at?: string | null;
  paused_at?: string | null;
  paused_accumulated_ms?: number | string | null;
  connection_status?: ConnectionStatus | null;
  violation_count?: number | null;
  last_violation_at?: string | null;
  last_violation_incident_key?: string | null;
  flagged_for_review?: boolean | null;
  rules_acknowledged_at?: string | null;
  fullscreen_active?: boolean | null;
  active_tab_token?: string | null;
  suspension_reason?: string | null;
  force_submitted_reason?: string | null;
  force_submitted_at?: string | null;
  force_submitted_by?: string | null;
  disqualified_reason?: string | null;
  disqualified_at?: string | null;
  disqualified_by?: string | null;
  auto_submitted_reason?: string | null;
}

interface DbCredentialRow {
  submission_id: string;
  student_reference: string;
  access_code_hash: string;
  access_code_salt: string;
}

interface DbAnswerRow {
  submission_id: string;
  question_id: string;
  value: StudentAnswer['value'];
  marked_for_review?: boolean | null;
  time_spent_seconds?: number | null;
  updated_at?: string | null;
}

interface DbPracticalGradeRow {
  submission_id: string;
  question_id: string;
  criteria_marks: Record<string, number>;
  marks_awarded: number | string;
  max_marks: number | string;
  feedback?: string | null;
  graded_at: string;
}

interface DbInterventionRow {
  id: string;
  exam_id: string;
  submission_id: string | null;
  intervention_type: SessionIntervention['type'];
  actor: 'instructor' | 'system';
  instructor_id?: string | null;
  reason: string;
  additional_minutes?: number | null;
  previous_deadline?: string | null;
  new_deadline?: string | null;
  created_at: string;
}

interface DbInstructorNoteRow {
  id: string;
  submission_id: string;
  note_text: string;
  instructor_id?: string | null;
  created_at: string;
}

interface DbSessionEventRow {
  id: string;
  exam_id: string;
  submission_id?: string | null;
  session_id?: string | null;
  student_reference?: string | null;
  event_type: SessionEventType;
  actor: 'student' | 'instructor' | 'system';
  counted_as_violation?: boolean | null;
  metadata?: Record<string, unknown> | null;
  created_at: string;
}

const MONITOR_SUBMISSION_COLUMNS = [
  'id',
  'exam_id',
  'exam_session_id',
  'student_profile_id',
  'enrollment_number',
  'question_order',
  'option_order',
  'recovery_authorized_at',
  'recovery_authorized_by',
  'student_reference',
  'student_name',
  'student_email',
  'student_id',
  'client_attempt_key',
  'started_at',
  'submitted_at',
  'deadline_at',
  'session_id',
  'session_status',
  'connection_status',
  'original_deadline_at',
  'effective_deadline_at',
  'last_heartbeat_at',
  'last_activity_at',
  'paused_at',
  'paused_accumulated_ms',
  'violation_count',
  'flagged_for_review',
  'rules_acknowledged_at',
  'fullscreen_active',
  'active_tab_token',
  'suspension_reason',
  'disqualified_reason',
  'disqualified_at',
  'disqualified_by',
  'force_submitted_reason',
  'force_submitted_at',
  'force_submitted_by',
  'auto_submitted_reason',
  'status',
  'evaluation_status',
  'is_pending_review',
  'time_used_seconds',
  'total_marks',
  'marks_obtained',
  'auto_marks_obtained',
  'manual_marks_obtained',
  'percentage',
  'passed',
  'finalized_at',
  'published_at',
  'result_version',
].join(', ');

const SUMMARY_SUBMISSION_COLUMNS = [
  'id',
  'exam_id',
  'exam_session_id',
  'student_profile_id',
  'enrollment_number',
  'recovery_authorized_at',
  'student_reference',
  'student_name',
  'student_email',
  'student_id',
  'started_at',
  'submitted_at',
  'status',
  'evaluation_status',
  'is_pending_review',
  'session_status',
  'flagged_for_review',
  'violation_count',
  'marks_obtained',
  'auto_marks_obtained',
  'manual_marks_obtained',
  'total_marks',
  'percentage',
  'passed',
  'result_version',
  'published_at',
].join(', ');

function toOptNumber(value: number | string | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function serializeQuestionRow(q: Question): DbQuestionRow {
  return {
    id: q.id,
    version: q.version ?? 1,
    type: q.type,
    domain: q.domain,
    topic: q.topic,
    concept: q.concept,
    difficulty: q.difficulty,
    learning_objective: q.learningObjective,
    source: q.source,
    marks: q.marks,
    grading_type: isManualGradedQuestionType(q.type) ? 'manual' : 'auto',
    content: {
      statement: q.statement,
      ...(q.shortTitle ? { shortTitle: q.shortTitle } : {}),
      ...(q.instructions ? { instructions: q.instructions } : {}),
      ...(q.responsePlaceholder ? { responsePlaceholder: q.responsePlaceholder } : {}),
      ...(q.suggestedWords ? { suggestedWords: q.suggestedWords } : {}),
      ...(typeof q.maxCharacters === 'number' ? { maxCharacters: q.maxCharacters } : {}),
      codeSnippet: q.codeSnippet,
      codeLanguage: q.codeLanguage,
      options: q.options,
      matchingPairs: q.matchingPairs,
      orderingItems: q.orderingItems,
      starterCode: q.starterCode,
      starterHtml: q.starterHtml,
      starterCss: q.starterCss,
      acceptedAnswers: q.acceptedAnswers,
      timeEstimateSeconds: q.timeEstimateSeconds,
    },
    correct_answer: q.correctAnswer,
    explanation: q.explanation,
    practical_criteria: q.practicalCriteria ?? null,
    status: q.status,
    created_by: q.createdBy ?? 'manual',
    created_at: q.createdAt,
    updated_at: q.updatedAt,
    approved_at: q.approvedAt ?? null,
    rejection_reason: q.rejectionReason ?? null,
  };
}

function deserializeQuestionRow(row: DbQuestionRow): Question {
  const content = row.content || { statement: '' };
  return {
    id: row.id,
    version: row.version ?? 1,
    domain: row.domain,
    topic: row.topic,
    concept: row.concept,
    learningObjective: row.learning_objective ?? '',
    source: row.source ?? { file: 'day-01.md', section: row.topic },
    type: row.type,
    difficulty: row.difficulty ?? 'medium',
    marks: Number(row.marks),
    timeEstimateSeconds: content.timeEstimateSeconds,
    statement: content.statement,
    shortTitle: content.shortTitle,
    instructions: content.instructions,
    responsePlaceholder: content.responsePlaceholder,
    suggestedWords: content.suggestedWords,
    maxCharacters: content.maxCharacters,
    codeSnippet: content.codeSnippet,
    codeLanguage: content.codeLanguage,
    options: content.options,
    matchingPairs: content.matchingPairs,
    orderingItems: content.orderingItems,
    starterCode: content.starterCode,
    starterHtml: content.starterHtml,
    starterCss: content.starterCss,
    acceptedAnswers: content.acceptedAnswers,
    practicalCriteria: row.practical_criteria ?? undefined,
    correctAnswer: row.correct_answer,
    explanation: row.explanation,
    status: row.status,
    createdBy: row.created_by ?? 'manual',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    approvedAt: row.approved_at ?? undefined,
    rejectionReason: row.rejection_reason ?? undefined,
  };
}

function throwDbError(context: string, error: DbErrorLike | null | undefined, status = 500): never {
  const detail = error?.message || 'Database request failed';
  if (error?.code === 'PGRST205' || error?.code === '42P01') {
    throw new ExamRepositoryError(
      `Database schema is not initialized (${context}). Apply all Supabase migrations first.`,
      503
    );
  }
  throw new ExamRepositoryError(`${context}: ${detail}`, status);
}

function assertRpcOk(context: string, data: unknown, error: DbErrorLike | null | undefined): RpcResponsePayload {
  if (error) {
    throwDbError(context, error, 500);
  }
  if (!data || typeof data !== 'object') {
    throw new ExamRepositoryError(`${context}: Unexpected empty database response.`, 500);
  }
  const payload = data as RpcResponsePayload;
  if (payload.ok === false && !payload.needsExpire && !payload.staleRetry) {
    throw new ExamRepositoryError(
      payload.error || `${context} failed.`,
      typeof payload.status === 'number' ? payload.status : 400
    );
  }
  return payload;
}

export async function syncQuestionsAndDefaultExamToSupabase(
  adminClient?: SupabaseClient
): Promise<{
  questionsSynced: number;
  defaultExamSynced: boolean;
  bbaExamSynced?: boolean;
  bcaExamSynced?: boolean;
}> {
  const client = adminClient ?? createAdminClient();
  const staticQuestions = [...SAMPLE_QUESTIONS, ...ALL_BBA_QUESTIONS];
  const questionRows = staticQuestions.map(serializeQuestionRow);

  const { error: qErr } = await client
    .from('questions')
    .upsert(questionRows, { onConflict: 'id' });
  if (qErr) {
    throwDbError('Sync curriculum questions', qErr, 500);
  }

  const staticQMap = buildStaticQuestionMap();

  const { data: existingExamRow, error: exSelErr } = await client
    .from('exams')
    .select('*')
    .eq('id', DEFAULT_EXAM_ID)
    .maybeSingle();

  if (exSelErr) {
    throwDbError('Check default examination', exSelErr, 500);
  }

  let needsExamSeed = !existingExamRow;
  let existingExamObj: Exam | undefined;

  if (existingExamRow) {
    const { data: secRows } = await client
      .from('exam_sections')
      .select('*')
      .eq('exam_id', DEFAULT_EXAM_ID)
      .order('order_num', { ascending: true });
    const { data: linkRows } = await client
      .from('exam_section_questions')
      .select('*')
      .eq('exam_id', DEFAULT_EXAM_ID)
      .order('order_num', { ascending: true });

    existingExamObj = mapDbExamRows(
      existingExamRow as DbExamRow,
      (secRows || []) as DbExamSectionRow[],
      (linkRows || []) as DbSectionQuestionRow[]
    );
    needsExamSeed = hasDefaultExamBlueprintMismatch(existingExamObj);
  }

  if (needsExamSeed) {
    const defaultExam = buildDefaultExamDefinition(staticQMap, existingExamObj);
    const { error: rpcErr, data: rpcData } = await client.rpc(
      'fn_upsert_exam_definition',
      buildUpsertExamRpcParams(defaultExam, {
        requireStructuralLockCheck: false,
      })
    );
    assertRpcOk('Sync default examination blueprint', rpcData, rpcErr);
  }

  const { data: existingBbaRow, error: bbaSelErr } = await client
    .from('exams')
    .select('*')
    .eq('id', BBA_EXAM_ID)
    .maybeSingle();

  if (bbaSelErr) {
    throwDbError('Check BBA examination', bbaSelErr, 500);
  }

  let needsBbaSeed = !existingBbaRow;
  let existingBbaObj: Exam | undefined;

  if (existingBbaRow) {
    const { data: secRows } = await client
      .from('exam_sections')
      .select('*')
      .eq('exam_id', BBA_EXAM_ID)
      .order('order_num', { ascending: true });
    const { data: linkRows } = await client
      .from('exam_section_questions')
      .select('*')
      .eq('exam_id', BBA_EXAM_ID)
      .order('order_num', { ascending: true });

    existingBbaObj = mapDbExamRows(
      existingBbaRow as DbExamRow,
      (secRows || []) as DbExamSectionRow[],
      (linkRows || []) as DbSectionQuestionRow[]
    );
    needsBbaSeed = hasBbaExamBlueprintMismatch(existingBbaObj);
  }

  if (needsBbaSeed) {
    const bbaExam = buildBbaExamDefinition(staticQMap, existingBbaObj);
    const { error: rpcErr, data: rpcData } = await client.rpc(
      'fn_upsert_exam_definition',
      buildUpsertExamRpcParams(bbaExam, {
        requireStructuralLockCheck: false,
      })
    );
    assertRpcOk('Sync BBA examination blueprint', rpcData, rpcErr);
  }

  // Keep legacy single-essay BBA exam closed (if it exists) without mutating its questions/attempts
  const { data: legacyBbaRow } = await client
    .from('exams')
    .select('id, status')
    .eq('id', BBA_LEGACY_EXAM_ID)
    .maybeSingle();

  if (legacyBbaRow && (legacyBbaRow as { status?: string }).status === 'published') {
    await client
      .from('exams')
      .update({
        status: 'closed',
        access_enabled: false,
        closed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', BBA_LEGACY_EXAM_ID);
  }

  // Sync BCA questions + stratified blueprint cleanly. If the target Supabase database has not yet
  // applied 20261209000001_bca_ai_domain_support.sql, degrade gracefully for legacy catalogs rather
  // than breaking HTML/CSS or BBA exam initialization.
  let bcaQuestionsSyncedCount = 0;
  let needsBcaSeed = false;
  try {
    const bcaQuestionRows = ALL_BCA_QUESTIONS.map(serializeQuestionRow);
    const { error: bcaQErr } = await client
      .from('questions')
      .upsert(bcaQuestionRows, { onConflict: 'id' });
    if (bcaQErr) {
      throwDbError('Sync BCA questions', bcaQErr, 500);
    }
    bcaQuestionsSyncedCount = bcaQuestionRows.length;

    const { data: existingBcaRow, error: bcaSelErr } = await client
      .from('exams')
      .select('*')
      .eq('id', BCA_EXAM_ID)
      .maybeSingle();
    if (bcaSelErr) {
      throwDbError('Check BCA examination', bcaSelErr, 500);
    }

    let existingBcaObj: Exam | undefined;
    needsBcaSeed = !existingBcaRow;
    if (existingBcaRow) {
      const { data: secRows } = await client
        .from('exam_sections')
        .select('*')
        .eq('exam_id', BCA_EXAM_ID)
        .order('order_num', { ascending: true });
      const { data: linkRows } = await client
        .from('exam_section_questions')
        .select('*')
        .eq('exam_id', BCA_EXAM_ID)
        .order('order_num', { ascending: true });

      existingBcaObj = mapDbExamRows(
        existingBcaRow as DbExamRow,
        (secRows || []) as DbExamSectionRow[],
        (linkRows || []) as DbSectionQuestionRow[]
      );
      needsBcaSeed = hasBcaExamBlueprintMismatch(existingBcaObj);
    }

    if (needsBcaSeed) {
      const bcaExam = buildBcaExamDefinition(staticQMap, existingBcaObj);
      const { error: rpcErr, data: rpcData } = await client.rpc(
        'fn_upsert_exam_definition',
        buildUpsertExamRpcParams(bcaExam, {
          requireStructuralLockCheck: false,
        })
      );
      assertRpcOk('Sync BCA examination blueprint', rpcData, rpcErr);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/chk_questions_domain/i.test(msg)) {
      console.warn(
        '[SupabaseSync] Skipping automatic BCA seed until migration 20261209000001_bca_ai_domain_support.sql permits domain "ai".'
      );
    } else {
      throw err;
    }
  }

  return {
    questionsSynced: questionRows.length + bcaQuestionsSyncedCount,
    defaultExamSynced: needsExamSeed,
    bbaExamSynced: needsBbaSeed,
    bcaExamSynced: needsBcaSeed,
  };
}

/**
 * Synchronizes a validated BCA question bank JSON payload into Supabase without
 * modifying non-BCA questions/exams, deleting previously imported historical IDs,
 * or mutating already-started attempt question snapshots.
 */
export async function syncBcaQuestionBankToSupabase(
  adminClient: SupabaseClient,
  bank: ValidatedBcaQuestionBank
): Promise<{
  inserted: string[];
  updated: string[];
  unchanged: string[];
  exam: Exam;
}> {
  const incomingIds = bank.allQuestions.map((q) => q.id);
  const { data: existingRows, error: selErr } = await adminClient
    .from('questions')
    .select('*')
    .in('id', incomingIds);

  if (selErr) {
    throwDbError('Inspect existing BCA questions in Supabase', selErr, 500);
  }

  const existingById = new Map<string, Question>();
  for (const row of (existingRows || []) as DbQuestionRow[]) {
    existingById.set(row.id, deserializeQuestionRow(row));
  }

  const nowIso = new Date().toISOString();
  const inserted: string[] = [];
  const updated: string[] = [];
  const unchanged: string[] = [];
  const rowsToUpsert: DbQuestionRow[] = [];

  for (const incoming of bank.allQuestions) {
    const existing = existingById.get(incoming.id);
    if (!existing) {
      inserted.push(incoming.id);
      rowsToUpsert.push(
        serializeQuestionRow({
          ...incoming,
          createdAt: nowIso,
          updatedAt: nowIso,
        })
      );
    } else if (areQuestionsContentEqual(existing, incoming)) {
      unchanged.push(incoming.id);
    } else {
      updated.push(incoming.id);
      rowsToUpsert.push(
        serializeQuestionRow({
          ...incoming,
          createdAt: existing.createdAt || nowIso,
          updatedAt: nowIso,
        })
      );
    }
  }

  if (rowsToUpsert.length > 0) {
    const { error: upsertErr } = await adminClient
      .from('questions')
      .upsert(rowsToUpsert, { onConflict: 'id' });
    if (upsertErr) {
      const detail = upsertErr.message || String(upsertErr);
      if (/chk_questions_domain/i.test(detail)) {
        throw new ExamRepositoryError(
          'Supabase questions.chk_questions_domain rejected domain "ai". Apply supabase/migrations/20261209000001_bca_ai_domain_support.sql first.',
          500
        );
      }
      throwDbError('Upsert BCA questions to Supabase', upsertErr, 500);
    }
  }

  const { data: existingBcaRow, error: bcaSelErr } = await adminClient
    .from('exams')
    .select('*')
    .eq('id', BCA_EXAM_ID)
    .maybeSingle();

  if (bcaSelErr) {
    throwDbError('Check BCA examination in Supabase', bcaSelErr, 500);
  }

  let existingBcaObj: Exam | undefined;
  if (existingBcaRow) {
    const { data: secRows } = await adminClient
      .from('exam_sections')
      .select('*')
      .eq('exam_id', BCA_EXAM_ID)
      .order('order_num', { ascending: true });
    const { data: linkRows } = await adminClient
      .from('exam_section_questions')
      .select('*')
      .eq('exam_id', BCA_EXAM_ID)
      .order('order_num', { ascending: true });

    existingBcaObj = mapDbExamRows(
      existingBcaRow as DbExamRow,
      (secRows || []) as DbExamSectionRow[],
      (linkRows || []) as DbSectionQuestionRow[]
    );
  }

  const existingSecAIds = existingBcaObj?.sections?.[0]?.questionIds ?? [];
  const existingSecBIds = existingBcaObj?.sections?.[1]?.questionIds ?? [];
  const mergedMcqIds = Array.from(new Set([...bank.mcqs.map((q) => q.id), ...existingSecAIds]));
  const mergedPracticalIds = Array.from(
    new Set([...bank.practicalTasks.map((q) => q.id), ...existingSecBIds])
  );

  const qMap = new Map<string, Question>();
  for (const q of bank.allQuestions) qMap.set(q.id, q);
  const baseSections = buildBcaExamSections(bank.allQuestions);
  const mergedSections: ExamSection[] = [
    { ...baseSections[0], questionIds: mergedMcqIds },
    { ...baseSections[1], questionIds: mergedPracticalIds },
  ];

  const syncedExam = buildBcaExamDefinition(qMap, existingBcaObj, {
    sections: mergedSections,
  });
  syncedExam.title = bank.title || syncedExam.title;
  syncedExam.durationMinutes = bank.durationMinutes;
  syncedExam.totalMarks = bank.totalMarks;
  syncedExam.updatedAt = nowIso;

  const { error: rpcErr, data: rpcData } = await adminClient.rpc(
    'fn_upsert_exam_definition',
    buildUpsertExamRpcParams(syncedExam, {
      requireStructuralLockCheck: false,
    })
  );
  assertRpcOk('Synchronize BCA examination blueprint', rpcData, rpcErr);

  return {
    inserted,
    updated,
    unchanged,
    exam: syncedExam,
  };
}

export function buildUpsertExamRpcParams(
  exam: Exam,
  options: {
    requireStructuralLockCheck: boolean;
    confirmStructuralChange?: boolean;
    structuralReason?: string;
    includeSections?: boolean;
    event?: SessionEvent;
  }
) {
  const includeSections = options.includeSections ?? true;
  const sectionsPayload = includeSections
    ? exam.sections.map((s, idx) => ({
        dbSectionId: toDbSectionId(exam.id, s.id),
        sectionKey: s.id,
        title: s.title,
        description: s.description ?? null,
        instructions: s.instructions ?? null,
        order: s.order ?? idx + 1,
        questionsCount: s.questionIds.length,
        marks: s.marks ?? 0,
      }))
    : null;

  const linksPayload = includeSections
    ? exam.sections.flatMap((s) =>
        s.questionIds.map((qId, qIdx) => ({
          dbSectionId: toDbSectionId(exam.id, s.id),
          questionId: qId,
          orderNum: qIdx,
        }))
      )
    : null;

  return {
    p_exam: {
      id: exam.id,
      title: exam.title,
      description: exam.description,
      instructions: exam.instructions,
      durationMinutes: exam.durationMinutes,
      totalMarks: exam.totalMarks,
      passingPercentage: exam.passingPercentage ?? 60,
      allowPartialCredit: exam.allowPartialCredit ?? false,
      status: exam.status,
      publishedAt: exam.publishedAt ?? null,
      closedAt: exam.closedAt ?? null,
      accessEnabled: exam.accessEnabled ?? true,
      startsAt: exam.startsAt ?? null,
      endsAt: exam.endsAt ?? null,
      isPaused: exam.isPaused ?? false,
      pausedAt: exam.pausedAt ?? null,
      totalPausedMs: exam.totalPausedMs ?? 0,
      pausePolicy: exam.pausePolicy ?? 'freeze_timer',
      globalExtensionMinutes: exam.globalExtensionMinutes ?? 0,
      heartbeatIntervalSeconds:
        exam.heartbeatIntervalSeconds ?? DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
      staleThresholdSeconds: exam.staleThresholdSeconds ?? DEFAULT_STALE_THRESHOLD_SECONDS,
      focusMode: exam.focusMode ?? DEFAULT_FOCUS_MODE_CONFIG,
      createdAt: exam.createdAt,
      updatedAt: exam.updatedAt,
    },
    p_sections: sectionsPayload,
    p_links: linksPayload,
    p_require_structural_lock_check: options.requireStructuralLockCheck,
    p_confirm_structural_change: Boolean(options.confirmStructuralChange),
    p_structural_reason: options.structuralReason ?? null,
    p_event: options.event ?? null,
  };
}

function mapDbExamRows(
  examRow: DbExamRow,
  sectionRows: DbExamSectionRow[],
  linkRows: DbSectionQuestionRow[]
): Exam {
  const linksBySectionId = new Map<string, string[]>();
  const sortedLinks = [...linkRows].sort((a, b) => a.order_num - b.order_num);
  for (const link of sortedLinks) {
    const arr = linksBySectionId.get(link.db_section_id) || [];
    arr.push(link.question_id);
    linksBySectionId.set(link.db_section_id, arr);
  }

  const sections: ExamSection[] = [...sectionRows]
    .sort((a, b) => a.order_num - b.order_num)
    .map((sec) => ({
      id: sec.section_key || sec.id,
      title: sec.title,
      description: sec.description ?? undefined,
      instructions: sec.instructions ?? undefined,
      order: sec.order_num,
      marks: toOptNumber(sec.marks_available) ?? 0,
      questionIds: linksBySectionId.get(sec.id) || [],
    }));

  const questionIds = sections.flatMap((s) => s.questionIds);
  const focus = resolveFocusConfig(examRow.focus_mode_config ?? undefined);

  return {
    id: examRow.id,
    title: examRow.title,
    description: examRow.description ?? '',
    instructions: examRow.instructions ?? '',
    durationMinutes: examRow.duration_minutes,
    passingPercentage: toOptNumber(examRow.passing_percentage),
    allowPartialCredit: examRow.allow_partial_credit ?? false,
    status: examRow.status,
    sections,
    questionIds,
    totalMarks: Number(examRow.total_marks),
    createdAt: examRow.created_at,
    updatedAt: examRow.updated_at,
    publishedAt: examRow.published_at ?? undefined,
    closedAt: examRow.closed_at ?? undefined,
    accessEnabled: examRow.access_enabled ?? true,
    startsAt: examRow.starts_at ?? undefined,
    endsAt: examRow.ends_at ?? undefined,
    isPaused: examRow.is_paused ?? false,
    pausedAt: examRow.paused_at ?? undefined,
    totalPausedMs: toOptNumber(examRow.total_paused_ms) ?? 0,
    pausePolicy: examRow.pause_policy ?? 'freeze_timer',
    globalExtensionMinutes: examRow.global_extension_minutes ?? 0,
    heartbeatIntervalSeconds:
      examRow.heartbeat_interval_seconds ?? DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
    staleThresholdSeconds:
      examRow.stale_threshold_seconds ?? DEFAULT_STALE_THRESHOLD_SECONDS,
    focusMode: focus,
  };
}

function mapDbSubmissionGraph(
  subRow: DbSubmissionRow,
  credRow: DbCredentialRow | null | undefined,
  answerRows: DbAnswerRow[],
  gradeRows: DbPracticalGradeRow[],
  interventionRows: DbInterventionRow[],
  noteRows: DbInstructorNoteRow[]
): ExamSubmission {
  const answers: Record<string, StudentAnswer> = {};
  for (const a of answerRows) {
    answers[a.question_id] = {
      questionId: a.question_id,
      value: a.value,
      markedForReview: a.marked_for_review ?? undefined,
      timeSpentSeconds: a.time_spent_seconds ?? undefined,
    };
  }

  const practicalGrades: Record<string, PracticalGradeRecord> = {};
  for (const g of gradeRows) {
    practicalGrades[g.question_id] = {
      questionId: g.question_id,
      criteriaMarks: g.criteria_marks || {},
      marksAwarded: Number(g.marks_awarded),
      maxMarks: Number(g.max_marks),
      feedback: g.feedback ?? undefined,
      gradedAt: g.graded_at,
    };
  }

  const interventions: SessionIntervention[] = [...interventionRows]
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .map((row) => ({
      id: row.id,
      type: row.intervention_type,
      actor: row.actor,
      instructorId: row.instructor_id ?? undefined,
      reason: row.reason,
      additionalMinutes: row.additional_minutes ?? undefined,
      previousDeadline: row.previous_deadline ?? undefined,
      newDeadline: row.new_deadline ?? undefined,
      timestamp: row.created_at,
    }));

  const instructorNotes: InstructorSessionNote[] = [...noteRows]
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .map((row) => ({
      id: row.id,
      text: row.note_text,
      createdAt: row.created_at,
      instructorId: row.instructor_id ?? undefined,
    }));

  const effectiveDeadline =
    subRow.effective_deadline_at ||
    subRow.deadline_at ||
    subRow.original_deadline_at ||
    subRow.started_at;

  return {
    id: subRow.id,
    examId: subRow.exam_id,
    examSessionId: subRow.exam_session_id ?? undefined,
    studentProfileId: subRow.student_profile_id ?? undefined,
    enrollmentNumber: subRow.enrollment_number ?? undefined,
    questionOrder: subRow.question_order ?? undefined,
    optionOrder: subRow.option_order ?? undefined,
    recoveryAuthorizedAt: subRow.recovery_authorized_at ?? undefined,
    recoveryAuthorizedBy: subRow.recovery_authorized_by ?? undefined,
    studentReference: subRow.student_reference,
    studentName: subRow.student_name,
    studentEmail: subRow.student_email ?? undefined,
    studentId: subRow.student_id ?? subRow.student_reference,
    clientAttemptKey: subRow.client_attempt_key ?? undefined,
    accessCodeHash: credRow?.access_code_hash,
    accessCodeSalt: credRow?.access_code_salt,
    attemptSecretHash: subRow.attempt_secret_hash ?? undefined,
    startedAt: subRow.started_at,
    submittedAt: subRow.submitted_at ?? undefined,
    deadlineAt: subRow.deadline_at || effectiveDeadline,
    sessionId: subRow.session_id || `sess-${subRow.id}`,
    sessionStatus: subRow.session_status ?? undefined,
    originalDeadlineAt: subRow.original_deadline_at || effectiveDeadline,
    effectiveDeadlineAt: effectiveDeadline,
    lastHeartbeatAt: subRow.last_heartbeat_at ?? undefined,
    lastActivityAt: subRow.last_activity_at ?? undefined,
    pausedAt: subRow.paused_at ?? undefined,
    pausedAccumulatedMs: toOptNumber(subRow.paused_accumulated_ms) ?? 0,
    violationCount: subRow.violation_count ?? 0,
    lastViolationAt: subRow.last_violation_at ?? undefined,
    lastViolationIncidentKey: subRow.last_violation_incident_key ?? undefined,
    flaggedForReview: Boolean(subRow.flagged_for_review),
    rulesAcknowledgedAt: subRow.rules_acknowledged_at ?? undefined,
    fullscreenActive: Boolean(subRow.fullscreen_active),
    connectionStatus: subRow.connection_status ?? 'connected',
    activeTabToken: subRow.active_tab_token ?? undefined,
    suspensionReason: subRow.suspension_reason ?? undefined,
    disqualifiedReason: subRow.disqualified_reason ?? undefined,
    disqualifiedAt: subRow.disqualified_at ?? undefined,
    disqualifiedBy: subRow.disqualified_by ?? undefined,
    forceSubmittedReason: subRow.force_submitted_reason ?? undefined,
    forceSubmittedAt: subRow.force_submitted_at ?? undefined,
    forceSubmittedBy: subRow.force_submitted_by ?? undefined,
    autoSubmittedReason: subRow.auto_submitted_reason ?? undefined,
    interventions,
    instructorNotes,
    answers,
    practicalGrades: Object.keys(practicalGrades).length > 0 ? practicalGrades : undefined,
    status: subRow.status,
    evaluationStatus: subRow.evaluation_status ?? undefined,
    isPendingReview: subRow.is_pending_review ?? undefined,
    timeUsedSeconds: subRow.time_used_seconds ?? undefined,
    totalMarks: toOptNumber(subRow.total_marks) ?? 100,
    marksObtained: toOptNumber(subRow.marks_obtained),
    autoMarksObtained: toOptNumber(subRow.auto_marks_obtained),
    manualMarksObtained: toOptNumber(subRow.manual_marks_obtained),
    percentage: toOptNumber(subRow.percentage),
    passed: subRow.passed ?? undefined,
    finalizedAt: subRow.finalized_at ?? undefined,
    publishedAt: subRow.published_at ?? undefined,
    resultVersion: subRow.result_version ?? undefined,
    overallFeedback: subRow.overall_feedback ?? undefined,
    overallFeedbackUpdatedAt: subRow.overall_feedback_updated_at ?? undefined,
    overallFeedbackBy: subRow.overall_feedback_by ?? undefined,
  };
}

function mapDbEventRow(row: DbSessionEventRow): SessionEvent {
  return {
    id: row.id,
    examId: row.exam_id,
    submissionId: row.submission_id ?? undefined,
    sessionId: row.session_id ?? undefined,
    studentReference: row.student_reference ?? undefined,
    type: row.event_type,
    timestamp: row.created_at,
    actor: row.actor,
    metadata: row.metadata ?? undefined,
    countedAsViolation: row.counted_as_violation ?? undefined,
  };
}

function normalizePgTimestampText(iso: string): string {
  return iso
    .replace('T', ' ')
    .replace(/(\.\d*?)0+(?=([+-]\d{2}(?::\d{2})?|Z)$)/, '$1')
    .replace(/\.(?=([+-]\d{2}(?::\d{2})?|Z)$)/, '')
    .replace(/Z$/, '+00')
    .replace(/\+00:00$/, '+00');
}

function computeAnswerVersionStamp(answerRows: DbAnswerRow[]): string {
  if (answerRows.length === 0) {
    return ':0';
  }
  let maxUpdated = '';
  for (const row of answerRows) {
    if (row.updated_at) {
      const normalized = normalizePgTimestampText(row.updated_at);
      if (normalized > maxUpdated) {
        maxUpdated = normalized;
      }
    }
  }
  return `${maxUpdated}:${answerRows.length}`;
}

export class SupabasePostgresAdapter implements ExamRepositoryAdapter {
  private readonly getClient: () => SupabaseClient;
  private catalogVerifiedInProcess = false;
  private bcaCatalogCheckedInProcess = false;
  private catalogSyncPromise: Promise<void> | null = null;
  private bcaSyncPromise: Promise<void> | null = null;

  constructor(clientFactory: () => SupabaseClient = createAdminClient) {
    this.getClient = clientFactory;
  }

  private get client(): SupabaseClient {
    return this.getClient();
  }

  private async ensureCatalogSeeded(): Promise<void> {
    if (this.catalogVerifiedInProcess) return;
    if (this.catalogSyncPromise) {
      await this.catalogSyncPromise;
      return;
    }

    this.catalogSyncPromise = (async () => {
      try {
        const expectedQuestionCount = SAMPLE_QUESTIONS.length + ALL_BBA_QUESTIONS.length;
        const [
          { count: qCount, error: qErr },
          { data: exRow, error: exErr },
          { data: bbaRow, error: bbaErr },
        ] = await Promise.all([
          this.client.from('questions').select('id', { count: 'exact', head: true }),
          this.client.from('exams').select('id, total_marks').eq('id', DEFAULT_EXAM_ID).maybeSingle(),
          this.client.from('exams').select('id, total_marks').eq('id', BBA_EXAM_ID).maybeSingle(),
        ]);

        if (qErr) throwDbError('Verify curriculum question table', qErr, 503);
        if (exErr) throwDbError('Verify default exam row', exErr, 503);
        if (bbaErr) throwDbError('Verify BBA exam row', bbaErr, 503);

        const defaultMarksOk = Boolean(
          exRow && Number((exRow as { total_marks?: number | string | null }).total_marks) === ACTIVE_EXAM_TOTAL_MARKS
        );
        const bbaMarksOk = Boolean(
          bbaRow && Number((bbaRow as { total_marks?: number | string | null }).total_marks) === BBA_EXAM_TOTAL_MARKS
        );

        if ((qCount ?? 0) >= expectedQuestionCount && defaultMarksOk && bbaMarksOk) {
          this.catalogVerifiedInProcess = true;
          return;
        }

        await syncQuestionsAndDefaultExamToSupabase(this.client);
        this.catalogVerifiedInProcess = true;
      } finally {
        this.catalogSyncPromise = null;
      }
    })();

    await this.catalogSyncPromise;
  }

  private async ensureBcaCatalogCheckedOnce(): Promise<void> {
    if (this.bcaCatalogCheckedInProcess) return;
    if (this.bcaSyncPromise) {
      await this.bcaSyncPromise;
      return;
    }

    this.bcaSyncPromise = (async () => {
      try {
        const { data: bcaRow, error: bcaErr } = await this.client
          .from('exams')
          .select('id, total_marks')
          .eq('id', BCA_EXAM_ID)
          .maybeSingle();

        if (!bcaErr && !bcaRow) {
          await syncQuestionsAndDefaultExamToSupabase(this.client);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/chk_questions_domain/i.test(msg)) {
          console.warn(
            '[SupabaseSync] BCA exam unavailable in Supabase until migration 20261209000001_bca_ai_domain_support.sql is applied.'
          );
        }
      } finally {
        this.bcaCatalogCheckedInProcess = true;
        this.bcaSyncPromise = null;
      }
    })();

    await this.bcaSyncPromise;
  }

  private async resolveQuestionLookupForIds(qIds: string[]): Promise<Map<string, Question>> {
    const map = buildStaticQuestionMap();
    const missingIds = qIds.filter((id) => !map.has(id));
    if (missingIds.length === 0) {
      return map;
    }

    const { data, error } = await this.client
      .from('questions')
      .select('*')
      .in('id', missingIds);

    if (error) {
      throwDbError('Load custom examination questions', error, 500);
    }

    for (const row of (data || []) as DbQuestionRow[]) {
      map.set(row.id, deserializeQuestionRow(row));
    }

    return map;
  }

  private async loadFullSubmissionWithStamp(submissionId: string): Promise<{
    submission: ExamSubmission;
    answerStamp: string;
  } | null> {
    const { data: subRow, error: subErr } = await this.client
      .from('examination_submissions')
      .select('*')
      .eq('id', submissionId)
      .maybeSingle();

    if (subErr) throwDbError('Load examination submission', subErr, 500);
    if (!subRow) return null;

    const [credRes, ansRes, gradeRes, intRes, noteRes] = await Promise.all([
      this.client
        .from('result_access_credentials')
        .select('submission_id, student_reference, access_code_hash, access_code_salt')
        .eq('submission_id', submissionId)
        .maybeSingle(),
      this.client
        .from('student_answers')
        .select('submission_id, question_id, value, marked_for_review, time_spent_seconds, updated_at')
        .eq('submission_id', submissionId),
      this.client
        .from('practical_grades')
        .select('submission_id, question_id, criteria_marks, marks_awarded, max_marks, feedback, graded_at')
        .eq('submission_id', submissionId),
      this.client
        .from('session_interventions')
        .select('*')
        .eq('submission_id', submissionId)
        .order('created_at', { ascending: true }),
      this.client
        .from('instructor_session_notes')
        .select('*')
        .eq('submission_id', submissionId)
        .order('created_at', { ascending: true }),
    ]);

    if (credRes.error) throwDbError('Load access credentials', credRes.error, 500);
    if (ansRes.error) throwDbError('Load student answers', ansRes.error, 500);
    if (gradeRes.error) throwDbError('Load practical grades', gradeRes.error, 500);
    if (intRes.error) throwDbError('Load session interventions', intRes.error, 500);
    if (noteRes.error) throwDbError('Load instructor session notes', noteRes.error, 500);

    const answerRows = (ansRes.data || []) as DbAnswerRow[];
    const mapped = mapDbSubmissionGraph(
      subRow as DbSubmissionRow,
      (credRes.data || null) as DbCredentialRow | null,
      answerRows,
      (gradeRes.data || []) as DbPracticalGradeRow[],
      (intRes.data || []) as DbInterventionRow[],
      (noteRes.data || []) as DbInstructorNoteRow[]
    );
    if (mapped.studentProfileId) {
      const { data: studentRow } = await this.client
        .from('students')
        .select('id, verification_status')
        .eq('id', mapped.studentProfileId)
        .maybeSingle();
      if (studentRow && (studentRow as { verification_status?: StudentVerificationStatus }).verification_status) {
        mapped.studentVerificationStatus = (
          studentRow as { verification_status: StudentVerificationStatus }
        ).verification_status;
      }
    }
    return {
      submission: mapped,
      answerStamp: computeAnswerVersionStamp(answerRows),
    };
  }

  private async finalizeAttemptTransactional(
    submissionId: string,
    targetSessionStatus: 'submitted' | 'force_submitted' | 'expired' | 'disqualified',
    eventType: SessionEventType,
    actor: 'student' | 'instructor' | 'system',
    options?: {
      tabId?: string;
      enforceTabOwnership?: boolean;
      rejectIfAlreadySubmitted?: boolean;
      submittedAtIso?: string;
      reason?: string;
      interventionType?: 'force_submit' | 'disqualify';
      eventMetadata?: Record<string, unknown>;
    }
  ): Promise<{
    submission: ExamSubmission;
    report: SubmissionEvaluationReport;
    alreadySubmitted: boolean;
  }> {
    const MAX_STALE_RETRIES = 3;

    for (let attempt = 0; attempt < MAX_STALE_RETRIES; attempt++) {
      const loaded = await this.loadFullSubmissionWithStamp(submissionId);
      if (!loaded) {
        throw new ExamRepositoryError(`Submission ${submissionId} not found.`, 404);
      }

      const { submission: sub, answerStamp } = loaded;
      const exam = await this.getExamById(sub.examId);
      if (!exam) {
        throw new ExamRepositoryError(`Examination ${sub.examId} not found.`, 404);
      }

      const storedStatus = resolveStoredSessionStatus(sub);
      if (storedStatus === 'disqualified' && targetSessionStatus !== 'disqualified') {
        if (options?.interventionType === 'force_submit') {
          throw new ExamRepositoryError('Cannot force-submit a disqualified attempt.', 409);
        }
        throw new ExamRepositoryError('This examination attempt has been disqualified.', 403);
      }

      if (
        sub.status === 'submitted' ||
        sub.status === 'evaluated' ||
        isTerminalSessionStatus(storedStatus)
      ) {
        if (options?.rejectIfAlreadySubmitted) {
          throw new ExamRepositoryError('This examination has already been submitted.', 409);
        }
        const qLookup = await this.resolveQuestionLookupForIds(getAllQuestionIds(exam));
        return {
          submission: sub,
          report: evaluateSubmissionAgainstExam(sub, exam, qLookup),
          alreadySubmitted: true,
        };
      }

      const qLookup = await this.resolveQuestionLookupForIds(getAllQuestionIds(exam));
      const report = evaluateSubmissionAgainstExam(sub, exam, qLookup);

      const now = new Date();
      const started = new Date(sub.startedAt);
      const timeUsedSeconds = Math.max(1, Math.round((now.getTime() - started.getTime()) / 1000));
      const resolvedSubmittedAt = options?.submittedAtIso || now.toISOString();
      const interventionId = options?.interventionType ? generateRepositoryId('int') : null;
      const eventId = generateRepositoryId('evt');

      const { data, error } = await this.client.rpc('fn_commit_finalized_submission', {
        p_submission_id: submissionId,
        p_tab_id: options?.tabId ?? null,
        p_enforce_tab_ownership: Boolean(options?.enforceTabOwnership),
        p_reject_if_already_submitted: Boolean(options?.rejectIfAlreadySubmitted),
        p_expected_answer_stamp: answerStamp,
        p_target_session_status: targetSessionStatus,
        p_event_type: eventType,
        p_actor: actor,
        p_submitted_at: resolvedSubmittedAt,
        p_time_used_seconds: timeUsedSeconds,
        p_evaluation_status: report.evaluationStatus,
        p_is_pending_review: report.isPendingReview,
        p_marks_obtained: report.marksObtained,
        p_auto_marks_obtained: report.autoMarksObtained,
        p_manual_marks_obtained: report.manualMarksObtained,
        p_percentage: report.percentage,
        p_passed: targetSessionStatus === 'disqualified' ? false : report.passed ?? null,
        p_reason: options?.reason ?? null,
        p_intervention_id: interventionId,
        p_intervention_type: options?.interventionType ?? null,
        p_event_id: eventId,
        p_event_metadata: options?.eventMetadata ?? {},
      });

      const rpcPayload = assertRpcOk('Finalize submission', data, error);
      if (rpcPayload.staleRetry) {
        continue;
      }

      const freshSub = await this.getSubmission(submissionId);
      if (!freshSub) {
        throw new ExamRepositoryError(`Submission ${submissionId} not found after finalization.`, 500);
      }

      const freshReport = evaluateSubmissionAgainstExam(freshSub, exam, qLookup);
      return {
        submission: freshSub,
        report: freshReport,
        alreadySubmitted: Boolean(rpcPayload.alreadySubmitted),
      };
    }

    throw new ExamRepositoryError(
      'Unable to finalize submission due to concurrent answer updates. Please retry.',
      409
    );
  }

  // Questions
  async getAllQuestions(): Promise<Question[]> {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client.from('questions').select('*');
    if (error) throwDbError('List questions', error, 500);
    if (!data || data.length === 0) {
      return [...SAMPLE_QUESTIONS, ...ALL_BBA_QUESTIONS].map((q) => ({ ...q }));
    }
    return (data as DbQuestionRow[]).map(deserializeQuestionRow);
  }

  async getApprovedQuestions(): Promise<Question[]> {
    const all = await this.getAllQuestions();
    return all.filter((q) => q.status === 'approved');
  }

  async getActiveExamQuestions(): Promise<Question[]> {
    const all = await this.getAllQuestions();
    return filterActiveExamQuestions(all);
  }

  async getUnusedBankQuestions(): Promise<Question[]> {
    const all = await this.getAllQuestions();
    return filterUnusedBankQuestions(all);
  }

  async getQuestionSelectionSummary() {
    const all = await this.getAllQuestions();
    return buildQuestionSelectionSummaryPayload(all);
  }

  async getQuestionById(id: string): Promise<Question | undefined> {
    const staticFound =
      SAMPLE_QUESTIONS.find((q) => q.id === id) ?? ALL_BBA_QUESTIONS.find((q) => q.id === id);
    if (staticFound) return { ...staticFound };

    const { data, error } = await this.client
      .from('questions')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throwDbError('Load question by ID', error, 500);
    return data ? deserializeQuestionRow(data as DbQuestionRow) : undefined;
  }

  // Examinations
  async listExams(): Promise<Exam[]> {
    await this.ensureCatalogSeeded();
    await this.ensureBcaCatalogCheckedOnce();
    const [examRes, secRes, linkRes] = await Promise.all([
      this.client.from('exams').select('*').order('created_at', { ascending: false }),
      this.client.from('exam_sections').select('*').order('order_num', { ascending: true }),
      this.client.from('exam_section_questions').select('*').order('order_num', { ascending: true }),
    ]);

    if (examRes.error) throwDbError('List exams', examRes.error, 500);
    if (secRes.error) throwDbError('List exam sections', secRes.error, 500);
    if (linkRes.error) throwDbError('List exam question links', linkRes.error, 500);

    const sectionsByExam = new Map<string, DbExamSectionRow[]>();
    for (const s of (secRes.data || []) as DbExamSectionRow[]) {
      const arr = sectionsByExam.get(s.exam_id) || [];
      arr.push(s);
      sectionsByExam.set(s.exam_id, arr);
    }

    const linksByExam = new Map<string, DbSectionQuestionRow[]>();
    for (const l of (linkRes.data || []) as DbSectionQuestionRow[]) {
      const arr = linksByExam.get(l.exam_id) || [];
      arr.push(l);
      linksByExam.set(l.exam_id, arr);
    }

    return ((examRes.data || []) as DbExamRow[]).map((row) =>
      mapDbExamRows(row, sectionsByExam.get(row.id) || [], linksByExam.get(row.id) || [])
    );
  }

  async getExamById(id: string): Promise<Exam | undefined> {
    await this.ensureCatalogSeeded();
    if (id === BCA_EXAM_ID) {
      await this.ensureBcaCatalogCheckedOnce();
    }
    const [examRes, secRes, linkRes] = await Promise.all([
      this.client.from('exams').select('*').eq('id', id).maybeSingle(),
      this.client
        .from('exam_sections')
        .select('*')
        .eq('exam_id', id)
        .order('order_num', { ascending: true }),
      this.client
        .from('exam_section_questions')
        .select('*')
        .eq('exam_id', id)
        .order('order_num', { ascending: true }),
    ]);

    if (examRes.error) throwDbError('Load examination', examRes.error, 500);
    if (!examRes.data) return undefined;
    if (secRes.error) throwDbError('Load examination sections', secRes.error, 500);
    if (linkRes.error) throwDbError('Load examination questions', linkRes.error, 500);

    return mapDbExamRows(
      examRes.data as DbExamRow,
      (secRes.data || []) as DbExamSectionRow[],
      (linkRes.data || []) as DbSectionQuestionRow[]
    );
  }

  async getExam(id: string): Promise<Exam | undefined> {
    return this.getExamById(id);
  }

  async createExam(data: CreateExamInput): Promise<Exam> {
    await this.ensureCatalogSeeded();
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

    const qLookup = await this.resolveQuestionLookupForIds(allQuestionIds);
    for (const qId of allQuestionIds) {
      const q = qLookup.get(qId);
      if (!q) throw new Error(`Question ${qId} does not exist.`);
      if (q.status !== 'approved') {
        throw new Error(`Question ${qId} is not approved and cannot be added to an exam.`);
      }
    }

    const totalMarks = allQuestionIds.reduce(
      (sum, qId) => sum + (qLookup.get(qId)?.marks || 0),
      0
    );

    const populatedSections: ExamSection[] = sections.map((s, idx) => ({
      ...s,
      order: s.order ?? idx + 1,
      marks:
        s.marks !== undefined
          ? s.marks
          : s.questionIds.reduce((sum, qId) => sum + (qLookup.get(qId)?.marks || 0), 0),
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
      heartbeatIntervalSeconds:
        data.heartbeatIntervalSeconds ?? DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
      staleThresholdSeconds: data.staleThresholdSeconds ?? DEFAULT_STALE_THRESHOLD_SECONDS,
      focusMode: resolveFocusConfig(data.focusMode),
    };

    const { error, data: rpcData } = await this.client.rpc(
      'fn_upsert_exam_definition',
      buildUpsertExamRpcParams(exam, { requireStructuralLockCheck: false })
    );
    assertRpcOk('Create examination', rpcData, error);

    const created = await this.getExamById(id);
    if (!created) throw new ExamRepositoryError('Created examination could not be loaded.', 500);
    return created;
  }

  async publishExam(id: string): Promise<Exam> {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client.rpc('fn_publish_exam', {
      p_exam_id: id,
      p_now: new Date().toISOString(),
    });
    assertRpcOk('Publish examination', data, error);
    const updated = await this.getExamById(id);
    if (!updated) throw new Error(`Examination ${id} not found.`);
    return updated;
  }

  async updateExamConfig(id: string, updates: UpdateExamConfigInput): Promise<Exam> {
    await this.ensureCatalogSeeded();
    const exam = await this.getExamById(id);
    if (!exam) throw new Error(`Examination ${id} not found.`);

    const isStructuralAttempt = updates.sections !== undefined || updates.questionIds !== undefined;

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

      const qLookup = await this.resolveQuestionLookupForIds(candidateQIds);
      for (const qId of candidateQIds) {
        const q = qLookup.get(qId);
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
              (sum, qId) => sum + (qLookup.get(qId)?.marks || 0),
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
                (sum, qId) => sum + (qLookup.get(qId)?.marks || 0),
                0
              ),
            },
          ];
      nextTotalMarks = candidateQIds.reduce(
        (sum, qId) => sum + (qLookup.get(qId)?.marks || 0),
        0
      );
    }

    const nextConfig = normalizeExamSessionConfig(exam);
    const updatedFocus = resolveFocusConfig(updates.focusMode, nextConfig.focusMode);
    const nowIso = new Date().toISOString();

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
      updatedAt: nowIso,
    };

    const configEvent: SessionEvent = {
      id: generateRepositoryId('evt'),
      examId: id,
      type: 'instructor_updated_exam_config',
      actor: 'instructor',
      timestamp: nowIso,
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
    };

    const { data, error } = await this.client.rpc(
      'fn_upsert_exam_definition',
      buildUpsertExamRpcParams(updated, {
        requireStructuralLockCheck: true,
        confirmStructuralChange: updates.confirmStructuralChange,
        structuralReason: updates.structuralChangeReason,
        includeSections: isStructuralAttempt,
        event: configEvent,
      })
    );
    assertRpcOk('Update examination configuration', data, error);

    const fresh = await this.getExamById(id);
    if (!fresh) throw new Error(`Examination ${id} not found.`);
    return fresh;
  }

  async pauseExam(id: string, reason = 'Instructor paused examination') {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client.rpc('fn_pause_exam', {
      p_exam_id: id,
      p_reason: reason,
      p_now: new Date().toISOString(),
      p_event_id: generateRepositoryId('evt'),
    });
    const res = assertRpcOk('Pause examination', data, error);
    const exam = await this.getExamById(id);
    if (!exam) throw new Error(`Examination ${id} not found.`);
    return { exam, affectedCount: res.affectedCount ?? 0 };
  }

  async resumeExam(id: string, reason = 'Instructor resumed examination') {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client.rpc('fn_resume_exam', {
      p_exam_id: id,
      p_reason: reason,
      p_now: new Date().toISOString(),
      p_event_id: generateRepositoryId('evt'),
    });
    const res = assertRpcOk('Resume examination', data, error);
    const exam = await this.getExamById(id);
    if (!exam) throw new Error(`Examination ${id} not found.`);
    return { exam, affectedCount: res.affectedCount ?? 0 };
  }

  async extendExamGlobalTime(
    id: string,
    additionalMinutes: number,
    reason = 'Global time extension granted by instructor'
  ) {
    await this.ensureCatalogSeeded();
    if (!Number.isFinite(additionalMinutes) || additionalMinutes <= 0 || additionalMinutes > 240) {
      throw new Error('Additional time must be between 1 and 240 minutes.');
    }
    if (!reason || reason.trim().length === 0) {
      throw new Error('A reason is required when extending examination time.');
    }

    const { data, error } = await this.client.rpc('fn_extend_exam_global', {
      p_exam_id: id,
      p_additional_minutes: Math.round(additionalMinutes),
      p_reason: reason,
      p_now: new Date().toISOString(),
      p_event_id: generateRepositoryId('evt'),
    });
    const res = assertRpcOk('Extend examination global time', data, error);
    const exam = await this.getExamById(id);
    if (!exam) throw new Error(`Examination ${id} not found.`);
    return { exam, affectedCount: res.affectedCount ?? 0 };
  }

  async closeExam(id: string, reason = 'Examination closed by instructor'): Promise<Exam> {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client.rpc('fn_close_exam', {
      p_exam_id: id,
      p_reason: reason,
      p_now: new Date().toISOString(),
      p_event_id: generateRepositoryId('evt'),
    });
    assertRpcOk('Close examination', data, error);
    const exam = await this.getExamById(id);
    if (!exam) throw new Error(`Examination ${id} not found.`);
    return exam;
  }

  async getStudentExamPayload(
    examId: string,
    submission?: ExamSubmission
  ): Promise<StudentExamSession | null> {
    const exam = await this.getExamById(examId);
    if (!exam) return null;
    const qLookup = await this.resolveQuestionLookupForIds(getAllQuestionIds(exam));
    return buildStudentExamPayloadFromExam(exam, qLookup, submission);
  }

  async getStudentExamSummary(examId: string): Promise<StudentExamSummary | null> {
    const exam = await this.getExamById(examId);
    if (!exam) return null;
    return buildStudentExamSummaryFromExam(exam);
  }

  async startSubmission(examId: string, details: StudentDetails) {
    await this.ensureCatalogSeeded();
    const exam = await this.getExamById(examId);
    if (!exam || exam.status !== 'published') {
      throw new Error('Examination is not available for submission.');
    }

    if (!details.studentName || details.studentName.trim().length === 0) {
      throw new Error('Student name is required to begin the examination.');
    }

    const availability = checkExamAvailability(exam);
    if (!availability.available && !details.clientAttemptKey) {
      throw new Error(availability.reason || 'Examination access is currently unavailable.');
    }

    const qLookup = await this.resolveQuestionLookupForIds(getAllQuestionIds(exam));
    const { questionOrder, optionOrder } = buildAttemptShuffleOrders(exam, qLookup);
    const accessCode = generatePrivateAccessCode();
    const [{ hash: accessCodeHash, salt: accessCodeSalt }, initialAttempt, recoveryAttempt] =
      await Promise.all([
        hashAccessCode(accessCode),
        Promise.resolve(generateAttemptSecret()),
        Promise.resolve(generateAttemptSecret()),
      ]);

    const MAX_COLLISION_RETRIES = 15;
    for (let i = 0; i < MAX_COLLISION_RETRIES; i++) {
      const candidateRef = generateStudentReference();
      const submissionId = generateRepositoryId('sub');
      const sessionId = `sess-${submissionId}`;
      const now = new Date();
      const nowIso = now.toISOString();
      const deadlineIso = new Date(now.getTime() + exam.durationMinutes * 60 * 1000).toISOString();

      const { data, error } = await this.client.rpc('fn_start_submission', {
        p_submission_id: submissionId,
        p_exam_id: examId,
        p_student_reference: candidateRef,
        p_student_name: details.studentName.trim(),
        p_student_email: details.studentEmail?.trim() ?? null,
        p_client_attempt_key: details.clientAttemptKey ?? null,
        p_authorized_attempt_submission_id: details.authorizedAttemptSubmissionId ?? null,
        p_access_code_hash: accessCodeHash,
        p_access_code_salt: accessCodeSalt,
        p_attempt_secret_hash: initialAttempt.attemptSecretHash,
        p_recovery_attempt_secret_hash: recoveryAttempt.attemptSecretHash,
        p_started_at: nowIso,
        p_deadline_at: deadlineIso,
        p_session_id: sessionId,
        p_session_status: exam.isPaused ? 'paused' : 'waiting',
        p_total_marks: exam.totalMarks,
        p_event_id: generateRepositoryId('evt'),
        p_question_order: questionOrder,
        p_option_order: optionOrder,
      });

      if (error) {
        throwDbError('Start examination submission', error, 500);
      }

      const payload = (data || {}) as RpcResponsePayload;
      if (payload.ok === false) {
        if (payload.code === 'REFERENCE_COLLISION') {
          continue;
        }
        if (payload.code === 'CLIENT_ATTEMPT_CONFLICT' && details.clientAttemptKey) {
          // Concurrent twin request finished committing slightly earlier; loop back to resolve idempotency cleanly
          continue;
        }
        throw new ExamRepositoryError(
          payload.error || 'Failed to start submission.',
          typeof payload.status === 'number' ? payload.status : 400
        );
      }

      const targetId = payload.submissionId || submissionId;
      const savedSub = await this.getSubmission(targetId);
      if (!savedSub) {
        throw new ExamRepositoryError('Started submission could not be retrieved.', 500);
      }

      if (payload.existing) {
        return {
          ...savedSub,
          accessCode: '',
          attemptSecret: payload.recoveredSecret ? recoveryAttempt.attemptSecret : undefined,
          isExistingAttempt: true,
        };
      }

      return {
        ...savedSub,
        accessCode,
        attemptSecret: initialAttempt.attemptSecret,
      };
    }

    throw new Error('Failed to generate unique Student Reference Number. Please retry.');
  }

  async getSubmissionByReference(studentReference: string): Promise<ExamSubmission | undefined> {
    await this.ensureCatalogSeeded();
    const normalized = normalizeStudentReference(studentReference);
    if (!normalized) return undefined;

    const { data, error } = await this.client
      .from('examination_submissions')
      .select('id')
      .eq('student_reference', normalized)
      .maybeSingle();

    if (error) throwDbError('Lookup submission by reference', error, 500);
    if (!data) return undefined;
    return this.getSubmission((data as { id: string }).id);
  }

  async getSubmission(submissionId: string): Promise<ExamSubmission | undefined> {
    await this.ensureCatalogSeeded();
    const loaded = await this.loadFullSubmissionWithStamp(submissionId);
    return loaded?.submission;
  }

  async expireSessionIfElapsed(
    submissionId: string,
    nowMs = Date.now()
  ): Promise<ExamSubmission | undefined> {
    const sub = await this.getSubmission(submissionId);
    if (!sub) return undefined;
    const exam = await this.getExamById(sub.examId);
    if (!exam) return sub;

    const storedStatus = resolveStoredSessionStatus(sub);
    if (isTerminalSessionStatus(storedStatus) || exam.isPaused || storedStatus === 'suspended') {
      return sub;
    }

    const effectiveDeadlineIso = sub.effectiveDeadlineAt || sub.deadlineAt;
    const deadlineMs = new Date(effectiveDeadlineIso).getTime();
    if (nowMs > deadlineMs + SAVE_GRACE_PERIOD_MS) {
      const result = await this.finalizeAttemptTransactional(
        submissionId,
        'expired',
        'exam_expired',
        'system',
        {
          enforceTabOwnership: false,
          rejectIfAlreadySubmitted: false,
          submittedAtIso: effectiveDeadlineIso,
          eventMetadata: { deadlineAt: effectiveDeadlineIso },
        }
      );
      return result.submission;
    }
    return sub;
  }

  async getSubmissionSessionSnapshot(
    submissionId: string,
    tabId?: string,
    nowMs = Date.now()
  ): Promise<SubmissionSessionSnapshot> {
    const sub = await this.expireSessionIfElapsed(submissionId, nowMs);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const exam = await this.getExamById(sub.examId);
    return buildSessionSnapshotFromState(sub, exam, tabId, nowMs);
  }

  async enterSession(
    submissionId: string,
    options: { tabId?: string; rulesAcknowledged?: boolean; fullscreenActive?: boolean } = {}
  ): Promise<SubmissionSessionSnapshot> {
    await this.ensureCatalogSeeded();
    const nowIso = new Date().toISOString();
    const { data, error } = await this.client.rpc('fn_enter_session', {
      p_submission_id: submissionId,
      p_tab_id: options.tabId ?? null,
      p_rules_acknowledged: Boolean(options.rulesAcknowledged),
      p_fullscreen_active:
        typeof options.fullscreenActive === 'boolean' ? options.fullscreenActive : null,
      p_now: nowIso,
      p_event_rules_id: generateRepositoryId('evt'),
      p_event_main_id: generateRepositoryId('evt'),
      p_event_dup_id: generateRepositoryId('evt'),
    });

    const payload = assertRpcOk('Enter examination session', data, error);
    if (payload.needsExpire) {
      await this.expireSessionIfElapsed(submissionId);
      throw new ExamRepositoryError('This examination session has already ended.', 409);
    }

    return this.getSubmissionSessionSnapshot(submissionId, options.tabId);
  }

  async recordHeartbeat(
    submissionId: string,
    options: { tabId?: string; nowMs?: number } = {}
  ): Promise<SubmissionSessionSnapshot> {
    await this.ensureCatalogSeeded();
    const nowMs = options.nowMs ?? Date.now();
    const { data, error } = await this.client.rpc('fn_record_heartbeat', {
      p_submission_id: submissionId,
      p_tab_id: options.tabId ?? null,
      p_now: new Date(nowMs).toISOString(),
      p_event_id: generateRepositoryId('evt'),
    });

    const payload = assertRpcOk('Record session heartbeat', data, error);
    if (payload.needsExpire) {
      await this.expireSessionIfElapsed(submissionId, nowMs);
    }

    return this.getSubmissionSessionSnapshot(submissionId, options.tabId, nowMs);
  }

  async claimSessionTab(submissionId: string, tabId: string): Promise<SubmissionSessionSnapshot> {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client.rpc('fn_claim_session_tab', {
      p_submission_id: submissionId,
      p_tab_id: tabId,
      p_now: new Date().toISOString(),
      p_event_id: generateRepositoryId('evt'),
    });
    assertRpcOk('Claim active examination tab', data, error);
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
    await this.ensureCatalogSeeded();
    const nowMs = input.nowMs ?? Date.now();
    const { data, error } = await this.client.rpc('fn_record_focus_event', {
      p_submission_id: submissionId,
      p_type: input.type,
      p_tab_id: input.tabId ?? null,
      p_incident_id: input.incidentId ?? null,
      p_trigger: input.trigger ?? null,
      p_now: new Date(nowMs).toISOString(),
      p_event_id: generateRepositoryId('evt'),
    });

    const payload = assertRpcOk('Record focus event', data, error);
    if (payload.needsExpire) {
      await this.expireSessionIfElapsed(submissionId, nowMs);
      return {
        snapshot: await this.getSubmissionSessionSnapshot(submissionId, input.tabId, nowMs),
        countedViolation: false,
        autoSubmitted: false,
      };
    }

    let autoSubmitted = false;
    if (payload.autoSubmitRequired) {
      const sub = await this.getSubmission(submissionId);
      const exam = sub ? await this.getExamById(sub.examId) : undefined;
      const config = exam ? normalizeExamSessionConfig(exam) : undefined;
      const res = await this.finalizeAttemptTransactional(
        submissionId,
        'submitted',
        'auto_submitted_violation',
        'system',
        {
          enforceTabOwnership: false,
          rejectIfAlreadySubmitted: false,
          eventMetadata: {
            triggerEvent: input.type,
            violationCount: sub?.violationCount,
            policy: config?.focusMode.violationPolicy ?? 'auto_submit_on_second',
          },
        }
      );
      autoSubmitted = !res.alreadySubmitted;
    }

    return {
      snapshot: await this.getSubmissionSessionSnapshot(submissionId, input.tabId, nowMs),
      countedViolation: Boolean(payload.countedViolation),
      autoSubmitted,
    };
  }

  async saveAnswer(
    submissionId: string,
    answer: { questionId: string; value: unknown; markedForReview?: boolean },
    options?: { tabId?: string }
  ): Promise<ExamSubmission> {
    await this.ensureCatalogSeeded();
    const { data: subMeta, error: subMetaErr } = await this.client
      .from('examination_submissions')
      .select('id, exam_id')
      .eq('id', submissionId)
      .maybeSingle();

    if (subMetaErr) throwDbError('Lookup submission for answer save', subMetaErr, 500);
    if (!subMeta) throw new ExamRepositoryError(`Submission ${submissionId} not found.`, 404);

    const examId = (subMeta as { id: string; exam_id: string }).exam_id;
    const exam = await this.getExamById(examId);
    if (!exam) throw new ExamRepositoryError(`Examination ${examId} not found.`, 404);

    const qLookup = await this.resolveQuestionLookupForIds(getAllQuestionIds(exam));
    const sanitized = validateAndSanitizeStudentAnswer(exam, qLookup, answer);

    const nowMs = Date.now();
    const { data, error } = await this.client.rpc('fn_save_student_answer', {
      p_submission_id: submissionId,
      p_question_id: sanitized.questionId,
      p_value: sanitized.value ?? null,
      p_marked_for_review:
        typeof sanitized.markedForReview === 'boolean' ? sanitized.markedForReview : null,
      p_tab_id: options?.tabId ?? null,
      p_now: new Date(nowMs).toISOString(),
    });

    const payload = assertRpcOk('Save student answer', data, error);
    if (payload.needsExpire) {
      await this.expireSessionIfElapsed(submissionId, nowMs);
      throw new ExamRepositoryError('Examination submission deadline has elapsed.', 409);
    }

    const updated = await this.getSubmission(submissionId);
    if (!updated) throw new ExamRepositoryError(`Submission ${submissionId} not found.`, 404);
    return updated;
  }

  async finalizeSubmission(submissionId: string, options?: { tabId?: string }) {
    const res = await this.finalizeAttemptTransactional(
      submissionId,
      'submitted',
      'student_submitted',
      'student',
      {
        tabId: options?.tabId,
        enforceTabOwnership: true,
        rejectIfAlreadySubmitted: true,
      }
    );
    return { submission: res.submission, report: res.report };
  }

  async finalizeSubmissionIdempotent(submissionId: string, options?: { tabId?: string }) {
    return this.finalizeAttemptTransactional(
      submissionId,
      'submitted',
      'student_submitted',
      'student',
      {
        tabId: options?.tabId,
        enforceTabOwnership: true,
        rejectIfAlreadySubmitted: false,
      }
    );
  }

  async extendSessionTime(
    submissionId: string,
    additionalMinutes: number,
    reason: string
  ): Promise<ExamSubmission> {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client.rpc('fn_extend_session_time', {
      p_submission_id: submissionId,
      p_additional_minutes: Math.round(additionalMinutes),
      p_reason: reason,
      p_now: new Date().toISOString(),
      p_int_id: generateRepositoryId('int'),
      p_event_id: generateRepositoryId('evt'),
    });
    assertRpcOk('Extend individual session time', data, error);
    const updated = await this.getSubmission(submissionId);
    if (!updated) throw new Error(`Submission ${submissionId} not found.`);
    return updated;
  }

  async suspendSession(submissionId: string, reason: string): Promise<ExamSubmission> {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client.rpc('fn_suspend_session', {
      p_submission_id: submissionId,
      p_reason: reason,
      p_now: new Date().toISOString(),
      p_int_id: generateRepositoryId('int'),
      p_event_id: generateRepositoryId('evt'),
    });
    assertRpcOk('Suspend student session', data, error);
    const updated = await this.getSubmission(submissionId);
    if (!updated) throw new Error(`Submission ${submissionId} not found.`);
    return updated;
  }

  async resumeSession(
    submissionId: string,
    reason = 'Instructor authorized session resume'
  ): Promise<ExamSubmission> {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client.rpc('fn_resume_session', {
      p_submission_id: submissionId,
      p_reason: reason,
      p_now: new Date().toISOString(),
      p_int_id: generateRepositoryId('int'),
      p_event_id: generateRepositoryId('evt'),
    });
    assertRpcOk('Resume student session', data, error);
    const updated = await this.getSubmission(submissionId);
    if (!updated) throw new Error(`Submission ${submissionId} not found.`);
    return updated;
  }

  async forceSubmitSession(submissionId: string, reason = 'Force-submitted by instructor') {
    const trimmedReason = reason.trim() || 'Force-submitted by instructor';
    const res = await this.finalizeAttemptTransactional(
      submissionId,
      'force_submitted',
      'instructor_force_submitted',
      'instructor',
      {
        enforceTabOwnership: false,
        rejectIfAlreadySubmitted: false,
        submittedAtIso: new Date().toISOString(),
        reason: trimmedReason,
        interventionType: 'force_submit',
        eventMetadata: { reason: trimmedReason },
      }
    );
    return {
      submission: res.submission,
      report: res.report,
      alreadyFinalized: res.alreadySubmitted,
    };
  }

  async disqualifySubmission(submissionId: string, reason: string): Promise<ExamSubmission> {
    if (!reason || reason.trim().length === 0) {
      throw new Error('An administrative reason is required to disqualify an attempt.');
    }
    const trimmedReason = reason.trim();
    const res = await this.finalizeAttemptTransactional(
      submissionId,
      'disqualified',
      'instructor_disqualified',
      'instructor',
      {
        enforceTabOwnership: false,
        rejectIfAlreadySubmitted: false,
        submittedAtIso: new Date().toISOString(),
        reason: trimmedReason,
        interventionType: 'disqualify',
        eventMetadata: { reason: trimmedReason },
      }
    );
    return res.submission;
  }

  async addSessionNote(submissionId: string, noteText: string): Promise<ExamSubmission> {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client.rpc('fn_add_session_note', {
      p_submission_id: submissionId,
      p_note_id: generateRepositoryId('note'),
      p_note_text: noteText,
      p_now: new Date().toISOString(),
      p_event_id: generateRepositoryId('evt'),
    });
    assertRpcOk('Add instructor session note', data, error);
    const updated = await this.getSubmission(submissionId);
    if (!updated) throw new Error(`Submission ${submissionId} not found.`);
    return updated;
  }

  async listSessionEvents(filter: {
    examId?: string;
    submissionId?: string;
    limit?: number;
    sortOrder?: 'asc' | 'desc';
  }): Promise<SessionEvent[]> {
    await this.ensureCatalogSeeded();
    let query = this.client
      .from('examination_session_events')
      .select('*')
      .order('created_at', { ascending: filter.sortOrder === 'asc' });

    if (filter.examId) query = query.eq('exam_id', filter.examId);
    if (filter.submissionId) query = query.eq('submission_id', filter.submissionId);
    if (filter.limit && filter.limit > 0) query = query.limit(filter.limit);

    const { data, error } = await query;
    if (error) throwDbError('List session events', error, 500);
    return ((data || []) as DbSessionEventRow[]).map(mapDbEventRow);
  }

  async getExamMonitorData(
    examId: string,
    nowMs = Date.now(),
    options?: { sessionId?: string }
  ): Promise<ExamMonitorData> {
    const exam = await this.getExamById(examId);
    if (!exam) throw new Error(`Examination ${examId} not found.`);

    // Atomic conditional stale heartbeat sweep inside Postgres (never clobbers newer heartbeats)
    const { error: sweepErr } = await this.client.rpc('fn_sweep_stale_sessions', {
      p_exam_id: examId,
      p_now: new Date(nowMs).toISOString(),
    });
    if (sweepErr) throwDbError('Sweep stale sessions', sweepErr, 500);

    const [subsRes, events, batchRes, instRes] = await Promise.all([
      this.client
        .from('examination_submissions')
        .select(MONITOR_SUBMISSION_COLUMNS)
        .eq('exam_id', examId)
        .order('started_at', { ascending: false }),
      this.listSessionEvents({ examId, limit: 50, sortOrder: 'desc' }),
      this.client
        .from('exam_sessions')
        .select('id, exam_id, instructor_id, title, duration_minutes, status, started_at, closed_at')
        .eq('exam_id', examId)
        .order('created_at', { ascending: false }),
      this.client.from('instructors').select('id, display_name'),
    ]);

    if (subsRes.error) throwDbError('Load monitor submissions', subsRes.error, 500);
    if (batchRes.error && !process.env.VITEST) {
      throwDbError('Load exam sessions for monitor', batchRes.error, 500);
    }

    const instructorNameById = new Map<string, string>();
    for (const inst of (instRes.data || []) as Array<{ id: string; display_name: string }>) {
      instructorNameById.set(inst.id, inst.display_name);
    }

    const examSessions: MonitorBatchSessionSummary[] = batchRes.error
      ? []
      : ((batchRes.data || []) as DbExamSessionRow[]).map((s) => ({
          id: s.id,
          examId: s.exam_id,
          title: s.title ?? undefined,
          instructorId: s.instructor_id,
          instructorName: instructorNameById.get(s.instructor_id) || s.instructor_id,
          durationMinutes: Number(s.duration_minutes),
          status: s.status,
          startedAt: s.started_at ?? undefined,
          closedAt: s.closed_at ?? undefined,
        }));

    const rawRows = (subsRes.data || []) as unknown as DbSubmissionRow[];
    const subIds = rawRows.map((r) => r.id);

    // Expire elapsed non-paused sessions atomically if needed
    for (const row of rawRows) {
      const stored = row.session_status ?? (row.status === 'evaluated' ? 'submitted' : 'waiting');
      const deadlineIso = row.effective_deadline_at || row.deadline_at || row.started_at;
      if (
        !isTerminalSessionStatus(stored) &&
        !exam.isPaused &&
        stored !== 'suspended' &&
        nowMs > new Date(deadlineIso).getTime() + SAVE_GRACE_PERIOD_MS
      ) {
        await this.expireSessionIfElapsed(row.id, nowMs);
      }
    }

    // Re-read lightweight rows only if expirations ran, and load per-submission answer counts cleanly
    let finalRows = rawRows;
    const anyExpiredNow = rawRows.some((r) => {
      const stored = r.session_status ?? 'waiting';
      const deadlineIso = r.effective_deadline_at || r.deadline_at || r.started_at;
      return (
        !isTerminalSessionStatus(stored) &&
        !exam.isPaused &&
        stored !== 'suspended' &&
        nowMs > new Date(deadlineIso).getTime() + SAVE_GRACE_PERIOD_MS
      );
    });

    if (anyExpiredNow) {
      const { data: refreshed, error: refErr } = await this.client
        .from('examination_submissions')
        .select(MONITOR_SUBMISSION_COLUMNS)
        .eq('exam_id', examId)
        .order('started_at', { ascending: false });
      if (refErr) throwDbError('Reload monitor submissions', refErr, 500);
      finalRows = (refreshed || []) as unknown as DbSubmissionRow[];
    }

    const answerCounts = new Map<string, number>();
    if (subIds.length > 0) {
      const { data: ansRows, error: ansErr } = await this.client
        .from('student_answers')
        .select('submission_id')
        .in('submission_id', subIds);
      if (ansErr) throwDbError('Count monitor student answers', ansErr, 500);
      for (const a of (ansRows || []) as Array<{ submission_id: string }>) {
        answerCounts.set(a.submission_id, (answerCounts.get(a.submission_id) ?? 0) + 1);
      }
    }

    const sessions: ExamMonitorSessionRow[] = finalRows.map((row) => {
      const mapped = mapDbSubmissionGraph(row, null, [], [], [], []);
      const derived = computeDerivedSessionState(mapped, exam, nowMs);
      const {
        accessCodeHash: _ach,
        accessCodeSalt: _acs,
        attemptSecretHash: _ash,
        answers: _omitAnswers,
        practicalGrades: _omitPracticalGrades,
        interventions: _omitInterventions,
        instructorNotes: _omitNotes,
        ...safeSub
      } = mapped;

      return {
        ...safeSub,
        sessionId: derived.sessionId,
        sessionStatus: derived.sessionStatus,
        connectionStatus: derived.connectionStatus,
        remainingSeconds: derived.remainingSeconds,
        effectiveDeadlineAt: derived.effectiveDeadlineAt,
        originalDeadlineAt: derived.originalDeadlineAt,
        answeredCount: answerCounts.get(row.id) ?? 0,
      };
    });

    return applyMonitorSessionFilter(
      {
        exam,
        config: normalizeExamSessionConfig(exam),
        availability: checkExamAvailability(exam, nowMs),
        overview: computeMonitorOverview(sessions),
        sessions,
        recentEvents: events,
        examSessions,
      },
      options?.sessionId
    );
  }

  async getExamSettingsSummary(
    examId: string,
    nowMs = Date.now()
  ): Promise<ExamSettingsSummaryData> {
    const exam = await this.getExamById(examId);
    if (!exam) throw new Error(`Examination ${examId} not found.`);

    const { data, error } = await this.client
      .from('examination_submissions')
      .select('session_status, status')
      .eq('exam_id', examId);

    if (error) throwDbError('Load examination settings summary', error, 500);

    const rows = (data || []) as Array<{
      session_status?: SessionStatus | null;
      status: ExamSubmission['status'];
    }>;

    let activeCount = 0;
    let pausedCount = 0;
    let suspendedCount = 0;
    for (const row of rows) {
      const status =
        row.session_status ?? (row.status === 'evaluated' || row.status === 'submitted' ? 'submitted' : 'waiting');
      if (status === 'active') activeCount++;
      else if (status === 'paused') pausedCount++;
      else if (status === 'suspended') suspendedCount++;
    }

    return {
      exam,
      config: normalizeExamSessionConfig(exam),
      availability: checkExamAvailability(exam, nowMs),
      overview: {
        totalRegistered: rows.length,
        activeCount,
        pausedCount,
        suspendedCount,
      },
    };
  }

  async gradePracticalQuestion(
    submissionId: string,
    questionId: string,
    criteriaMarks: Record<string, number>,
    feedback?: string
  ) {
    await this.ensureCatalogSeeded();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);

    const exam = await this.getExamById(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const qLookup = await this.resolveQuestionLookupForIds(getAllQuestionIds(exam));
    const rawQ = qLookup.get(questionId) ?? (await this.getQuestionById(questionId));
    if (!rawQ || !isManualGradedQuestionType(rawQ.type)) {
      throw new Error(`Question ${questionId} does not support manual rubric grading.`);
    }
    const q = resolveQuestionForSubmission(rawQ, sub, exam);

    const totalAwarded = validatePracticalCriteriaMarks(q, criteriaMarks);
    const nowIso = new Date().toISOString();

    const nextGrades: Record<string, PracticalGradeRecord> = {
      ...(sub.practicalGrades || {}),
      [questionId]: {
        questionId,
        criteriaMarks,
        marksAwarded: totalAwarded,
        maxMarks: q.marks,
        feedback: feedback?.trim() || undefined,
        gradedAt: nowIso,
      },
    };

    const nextSubView: ExamSubmission = {
      ...sub,
      practicalGrades: nextGrades,
    };

    const report = evaluateSubmissionAgainstExam(nextSubView, exam, qLookup);

    const { data, error } = await this.client.rpc('fn_grade_practical_and_update_totals', {
      p_submission_id: submissionId,
      p_question_id: questionId,
      p_criteria_marks: criteriaMarks,
      p_marks_awarded: totalAwarded,
      p_max_marks: q.marks,
      p_feedback: feedback?.trim() || null,
      p_now: nowIso,
      p_marks_obtained: report.marksObtained,
      p_auto_marks_obtained: report.autoMarksObtained,
      p_manual_marks_obtained: report.manualMarksObtained,
      p_percentage: report.percentage,
      p_passed: report.passed ?? null,
      p_evaluation_status: report.evaluationStatus,
      p_is_pending_review: report.isPendingReview,
    });
    assertRpcOk('Grade practical question', data, error);

    const freshSub = await this.getSubmission(submissionId);
    if (!freshSub) throw new Error(`Submission ${submissionId} not found after grading.`);
    return {
      submission: freshSub,
      report: evaluateSubmissionAgainstExam(freshSub, exam, qLookup),
    };
  }

  async saveOverallFeedback(
    submissionId: string,
    overallFeedback: string,
    instructorId?: string
  ) {
    await this.ensureCatalogSeeded();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    if (sub.status === 'in_progress') {
      throw new Error('Cannot save overall instructor feedback before the examination is submitted.');
    }

    const trimmed = typeof overallFeedback === 'string' ? overallFeedback.trim() : '';
    if (trimmed.length > 5000) {
      throw new Error('Overall instructor feedback cannot exceed 5,000 characters.');
    }

    const exam = await this.getExamById(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const nowIso = new Date().toISOString();
    const { data, error } = await this.client.rpc('fn_save_overall_feedback', {
      p_submission_id: submissionId,
      p_overall_feedback: trimmed.length > 0 ? trimmed : null,
      p_instructor_id: instructorId || null,
      p_now: nowIso,
    });

    if (error && /fn_save_overall_feedback|overall_feedback/i.test(error.message || '')) {
      throw new ExamRepositoryError(
        'Overall instructor feedback schema is not applied in Supabase yet. Apply supabase/migrations/20261209000002_overall_feedback_and_focus_triggers.sql first.',
        503
      );
    }
    assertRpcOk('Save overall instructor feedback', data, error);

    const freshSub = await this.getSubmission(submissionId);
    if (!freshSub) throw new Error(`Submission ${submissionId} not found after saving feedback.`);
    const qLookup = await this.resolveQuestionLookupForIds(getAllQuestionIds(exam));
    return {
      submission: freshSub,
      report: evaluateSubmissionAgainstExam(freshSub, exam, qLookup),
    };
  }

  async finalizeGrading(submissionId: string): Promise<ExamSubmission> {
    await this.ensureCatalogSeeded();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const exam = await this.getExamById(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const qIds = getAllQuestionIds(exam);
    const qLookup = await this.resolveQuestionLookupForIds(qIds);
    const { requiredPracticalIds, missingPracticalIds } = getMissingPracticalGradeIds(
      exam,
      qLookup,
      sub.practicalGrades
    );

    if (missingPracticalIds.length > 0) {
      throw new Error(
        `Cannot finalize evaluation. ${missingPracticalIds.length} manual rubric question(s) remain unreviewed.`
      );
    }

    const { data, error } = await this.client.rpc('fn_finalize_grading', {
      p_submission_id: submissionId,
      p_required_practical_ids: requiredPracticalIds,
      p_now: new Date().toISOString(),
    });
    assertRpcOk('Finalize practical grading', data, error);

    const fresh = await this.getSubmission(submissionId);
    if (!fresh) throw new Error(`Submission ${submissionId} not found.`);
    return fresh;
  }

  async publishResult(submissionId: string): Promise<ExamSubmission> {
    await this.ensureCatalogSeeded();
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    if (sub.sessionStatus === 'disqualified') {
      throw new Error('Cannot publish a standard scorecard for a disqualified examination attempt.');
    }
    if (sub.isPendingReview) {
      throw new Error('Cannot publish result while practical questions are pending review.');
    }

    const exam = await this.getExamById(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const qIds = getAllQuestionIds(exam);
    const qLookup = await this.resolveQuestionLookupForIds(qIds);
    const { requiredPracticalIds, missingPracticalIds } = getMissingPracticalGradeIds(
      exam,
      qLookup,
      sub.practicalGrades
    );

    if (missingPracticalIds.length > 0) {
      throw new Error(
        `Cannot publish result: ${missingPracticalIds.length} manual grading question(s) lack instructor grading records.`
      );
    }

    const hasPracticals = requiredPracticalIds.length > 0;
    if (
      hasPracticals &&
      sub.evaluationStatus !== 'ready_to_publish' &&
      sub.evaluationStatus !== 'published'
    ) {
      throw new Error('Manual evaluation must be finalized before publishing.');
    }

    const { data, error } = await this.client.rpc('fn_publish_result', {
      p_submission_id: submissionId,
      p_has_practicals: hasPracticals,
      p_now: new Date().toISOString(),
    });
    assertRpcOk('Publish result', data, error);

    const fresh = await this.getSubmission(submissionId);
    if (!fresh) throw new Error(`Submission ${submissionId} not found.`);
    return fresh;
  }

  async reopenResult(submissionId: string, reason?: string): Promise<ExamSubmission> {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client.rpc('fn_reopen_result', {
      p_submission_id: submissionId,
      p_reason: reason ?? null,
      p_now: new Date().toISOString(),
    });
    assertRpcOk('Reopen published result', data, error);

    const fresh = await this.getSubmission(submissionId);
    if (!fresh) throw new Error(`Submission ${submissionId} not found.`);
    return fresh;
  }

  async regenerateAccessCode(submissionId: string) {
    await this.ensureCatalogSeeded();
    const newAccessCode = generatePrivateAccessCode();
    const { hash, salt } = await hashAccessCode(newAccessCode);

    const { data, error } = await this.client.rpc('fn_regenerate_access_code', {
      p_submission_id: submissionId,
      p_new_hash: hash,
      p_new_salt: salt,
      p_now: new Date().toISOString(),
    });
    assertRpcOk('Regenerate student access code', data, error);

    const submission = await this.getSubmission(submissionId);
    if (!submission) throw new Error(`Submission ${submissionId} not found.`);
    return { submission, newAccessCode };
  }

  async getEvaluationReport(submissionId: string): Promise<SubmissionEvaluationReport> {
    const sub = await this.getSubmission(submissionId);
    if (!sub) throw new Error(`Submission ${submissionId} not found.`);
    const exam = await this.getExamById(sub.examId);
    if (!exam) throw new Error(`Examination ${sub.examId} not found.`);

    const qLookup = await this.resolveQuestionLookupForIds(getAllQuestionIds(exam));
    return evaluateSubmissionAgainstExam(sub, exam, qLookup);
  }

  async listAllSubmissions(): Promise<ExamSubmission[]> {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client
      .from('examination_submissions')
      .select('id')
      .order('started_at', { ascending: false });

    if (error) throwDbError('List all submissions', error, 500);
    const ids = ((data || []) as Array<{ id: string }>).map((r) => r.id);
    const subs = await Promise.all(ids.map((id) => this.getSubmission(id)));
    return subs.filter((s): s is ExamSubmission => Boolean(s));
  }

  async listSubmissionsForExam(examId: string): Promise<ExamSubmission[]> {
    await this.ensureCatalogSeeded();
    const { data, error } = await this.client
      .from('examination_submissions')
      .select('id')
      .eq('exam_id', examId)
      .order('started_at', { ascending: false });

    if (error) throwDbError('List exam submissions', error, 500);
    const ids = ((data || []) as Array<{ id: string }>).map((r) => r.id);
    const subs = await Promise.all(ids.map((id) => this.getSubmission(id)));
    return subs.filter((s): s is ExamSubmission => Boolean(s));
  }

  private async attachStudentVerificationStatus(
    submissions: ExamSubmission[]
  ): Promise<ExamSubmission[]> {
    const profileIds = Array.from(
      new Set(
        submissions
          .map((s) => s.studentProfileId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0)
      )
    );
    if (profileIds.length === 0) return submissions;

    const { data } = await this.client
      .from('students')
      .select('id, verification_status')
      .in('id', profileIds);
    const statusMap = new Map<string, StudentVerificationStatus>();
    for (const row of (data || []) as Array<{
      id: string;
      verification_status: StudentVerificationStatus;
    }>) {
      statusMap.set(row.id, row.verification_status);
    }

    return submissions.map((s) =>
      s.studentProfileId && statusMap.has(s.studentProfileId)
        ? { ...s, studentVerificationStatus: statusMap.get(s.studentProfileId) }
        : s
    );
  }

  private mapStudentRow(row: DbStudentRow): StudentProfile {
    return {
      id: row.id,
      fullName: row.full_name,
      enrollmentNumber: row.enrollment_number,
      normalizedEnrollmentNumber: row.normalized_enrollment_number,
      verificationStatus: row.verification_status,
      verifiedBy: row.verified_by ?? undefined,
      verifiedAt: row.verified_at ?? undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async listSubmissionSummaries(examId?: string): Promise<SubmissionListSummary[]> {
    await this.ensureCatalogSeeded();
    let query = this.client
      .from('examination_submissions')
      .select(SUMMARY_SUBMISSION_COLUMNS)
      .order('started_at', { ascending: false });

    if (examId) {
      query = query.eq('exam_id', examId);
    }

    const { data, error } = await query;
    if (error) throwDbError('List submission summaries', error, 500);

    const mapped = ((data || []) as unknown as DbSubmissionRow[]).map((row) =>
      mapDbSubmissionGraph(row, null, [], [], [], [])
    );
    const enriched = await this.attachStudentVerificationStatus(mapped);
    return enriched.map(buildSubmissionListSummary);
  }

  async getInstructorSubmissionDetailData(
    submissionId: string
  ): Promise<InstructorSubmissionDetailData | null> {
    const submission = await this.getSubmission(submissionId);
    if (!submission) return null;

    const rawExam = await this.getExamById(submission.examId);
    if (!rawExam) return null;

    const [qLookup, snapshot, events] = await Promise.all([
      this.resolveQuestionLookupForIds(getAllQuestionIds(rawExam)),
      this.getSubmissionSessionSnapshot(submissionId),
      this.listSessionEvents({ submissionId, sortOrder: 'desc' }),
    ]);

    return buildInstructorSubmissionDetailPayload(
      submission,
      rawExam,
      qLookup,
      snapshot,
      events
    );
  }

  async listApprovedQuestionBankSummaries(): Promise<ExamBuilderQuestionSummary[]> {
    const all = await this.getAllQuestions();
    return buildApprovedQuestionBankSummaries(all);
  }

  private mapInstructorRow(row: DbInstructorRow): InstructorProfile {
    return {
      id: row.id,
      authUserId: row.auth_user_id,
      displayName: row.display_name,
      email: row.email ?? undefined,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapExamSessionRow(row: DbExamSessionRow): ExamSession {
    return {
      id: row.id,
      examId: row.exam_id,
      instructorId: row.instructor_id,
      title: row.title ?? undefined,
      accessTokenHash: row.access_token_hash ?? undefined,
      accessCodeHash: row.access_code_hash ?? undefined,
      durationMinutes: Number(row.duration_minutes),
      status: row.status,
      focusMode: row.focus_mode_config
        ? resolveFocusConfig(row.focus_mode_config, DEFAULT_FOCUS_MODE_CONFIG)
        : undefined,
      allowReentry: Boolean(row.allow_reentry),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      startedAt: row.started_at ?? undefined,
      closedAt: row.closed_at ?? undefined,
    };
  }

  private async ensureInstructorSeeded(): Promise<void> {
    const nowIso = new Date().toISOString();
    const seedRows = PLATFORM_INSTRUCTORS.map((def) => ({
      id: def.id,
      auth_user_id: process.env[def.authUserIdEnvName]?.trim() || def.defaultAuthUserId,
      display_name: def.displayName,
      is_active: true,
      updated_at: nowIso,
    }));

    const { error } = await this.client
      .from('instructors')
      .upsert(seedRows, { onConflict: 'id', ignoreDuplicates: true });
    if (error && process.env.VITEST) {
      // Allow mock DB clients that omit the instructors table in legacy tests
      return;
    }
    if (error) {
      throwDbError('Ensure instructors seeded', error, 500);
    }
  }

  async listInstructors(): Promise<InstructorProfile[]> {
    await this.ensureInstructorSeeded();
    const { data, error } = await this.client
      .from('instructors')
      .select('id, auth_user_id, display_name, email, is_active, created_at, updated_at')
      .eq('is_active', true)
      .order('display_name', { ascending: true });
    if (error) throwDbError('List instructors', error, 500);
    return ((data || []) as DbInstructorRow[]).map((r) => this.mapInstructorRow(r));
  }

  async getInstructorById(id: string): Promise<InstructorProfile | undefined> {
    await this.ensureInstructorSeeded();
    const { data, error } = await this.client
      .from('instructors')
      .select('id, auth_user_id, display_name, email, is_active, created_at, updated_at')
      .eq('id', id)
      .maybeSingle();
    if (error) throwDbError('Load instructor', error, 500);
    return data ? this.mapInstructorRow(data as DbInstructorRow) : undefined;
  }

  private async buildSessionListItems(rows: DbExamSessionRow[]): Promise<ExamSessionListItem[]> {
    if (rows.length === 0) return [];
    const examIds = Array.from(new Set(rows.map((r) => r.exam_id)));
    const sessionIds = rows.map((r) => r.id);

    const [{ data: examRows }, { data: instRows }, { data: subRows }] = await Promise.all([
      this.client.from('exams').select('id, title').in('id', examIds),
      this.client.from('instructors').select('id, display_name'),
      this.client
        .from('examination_submissions')
        .select('id, exam_id, exam_session_id, status, session_status')
        .in('exam_session_id', sessionIds),
    ]);

    const examTitleById = new Map<string, string>();
    for (const r of (examRows || []) as Array<{ id: string; title: string }>) {
      examTitleById.set(r.id, r.title);
    }
    const instNameById = new Map<string, string>();
    for (const r of (instRows || []) as Array<{ id: string; display_name: string }>) {
      instNameById.set(r.id, r.display_name);
    }
    const submissions = ((subRows || []) as DbSubmissionRow[]).map((row) =>
      mapDbSubmissionGraph(row, null, [], [], [], [])
    );

    return rows.map((row) => {
      const mapped = this.mapExamSessionRow(row);
      return buildExamSessionListItem(mapped, {
        examTitle: examTitleById.get(mapped.examId) || mapped.examId,
        instructorName: instNameById.get(mapped.instructorId) || mapped.instructorId,
        submissions,
      });
    });
  }

  async createExamSession(
    input: CreateExamSessionInput,
    instructorId: string
  ): Promise<ExamSessionListItem> {
    await this.ensureCatalogSeeded();
    const instructor = await this.getInstructorById(instructorId);
    if (!instructor || !instructor.isActive) {
      throw new ExamRepositoryError('Authenticated instructor profile was not found.', 403);
    }

    const exam = await this.getExamById(input.examId);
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
    const id = generateRepositoryId('esess');
    const focusMode = input.focusMode
      ? resolveFocusConfig(input.focusMode, resolveFocusConfig(exam.focusMode))
      : resolveFocusConfig(exam.focusMode);

    const { data, error } = await this.client
      .from('exam_sessions')
      .insert({
        id,
        exam_id: exam.id,
        instructor_id: instructor.id,
        title: input.title?.trim() || null,
        duration_minutes: duration,
        status: 'draft',
        focus_mode_config: focusMode,
        allow_reentry: Boolean(input.allowReentry),
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select(
        'id, exam_id, instructor_id, title, duration_minutes, status, focus_mode_config, allow_reentry, created_at, updated_at, started_at, closed_at'
      )
      .single();

    if (error || !data) {
      throwDbError('Create examination session', error || { message: 'Failed to create session' }, 500);
    }

    const [item] = await this.buildSessionListItems([data as DbExamSessionRow]);
    return item;
  }

  async listExamSessions(
    filter: { examId?: string; instructorId?: string } = {}
  ): Promise<ExamSessionListItem[]> {
    await this.ensureCatalogSeeded();
    await this.ensureInstructorSeeded();

    let query = this.client
      .from('exam_sessions')
      .select(
        'id, exam_id, instructor_id, title, duration_minutes, status, focus_mode_config, allow_reentry, created_at, updated_at, started_at, closed_at'
      )
      .order('created_at', { ascending: false });

    if (filter.examId) query = query.eq('exam_id', filter.examId);
    if (filter.instructorId) query = query.eq('instructor_id', filter.instructorId);

    const { data, error } = await query;
    if (error) throwDbError('List examination sessions', error, 500);
    return this.buildSessionListItems((data || []) as DbExamSessionRow[]);
  }

  async getExamSession(sessionId: string): Promise<ExamSession | undefined> {
    const { data, error } = await this.client
      .from('exam_sessions')
      .select(
        'id, exam_id, instructor_id, title, access_token_hash, access_code_hash, duration_minutes, status, focus_mode_config, allow_reentry, created_at, updated_at, started_at, closed_at'
      )
      .eq('id', sessionId)
      .maybeSingle();
    if (error) throwDbError('Load examination session', error, 500);
    return data ? this.mapExamSessionRow(data as DbExamSessionRow) : undefined;
  }

  async getExamSessionDetailForInstructor(
    sessionId: string,
    instructorId: string
  ): Promise<{ session: ExamSessionListItem; submissions: SubmissionListSummary[] } | null> {
    const { data: sessionRow, error } = await this.client
      .from('exam_sessions')
      .select(
        'id, exam_id, instructor_id, title, duration_minutes, status, focus_mode_config, allow_reentry, created_at, updated_at, started_at, closed_at'
      )
      .eq('id', sessionId)
      .maybeSingle();

    if (error) throwDbError('Load examination session detail', error, 500);
    if (!sessionRow) return null;

    const mappedRow = sessionRow as DbExamSessionRow;
    if (mappedRow.instructor_id !== instructorId) {
      throw new ExamRepositoryError(
        'You do not have permission to view another instructor\'s session.',
        403
      );
    }

    const [[sessionItem], { data: subRows, error: subErr }] = await Promise.all([
      this.buildSessionListItems([mappedRow]),
      this.client
        .from('examination_submissions')
        .select(SUMMARY_SUBMISSION_COLUMNS)
        .eq('exam_session_id', sessionId)
        .order('started_at', { ascending: false }),
    ]);

    if (subErr) throwDbError('Load session submissions', subErr, 500);
    const mapped = ((subRows || []) as unknown as DbSubmissionRow[]).map((row) =>
      mapDbSubmissionGraph(row, null, [], [], [], [])
    );
    const enriched = await this.attachStudentVerificationStatus(mapped);
    const submissions = enriched.map(buildSubmissionListSummary);

    return {
      session: sessionItem,
      submissions,
    };
  }

  async startExamSession(
    sessionId: string,
    instructorId: string
  ): Promise<StartSessionCredentialsResult> {
    const invitationToken = generateSessionInvitationToken();
    const accessCode = generateSessionAccessCode();
    const [accessTokenHash, accessCodeHash] = await Promise.all([
      Promise.resolve(hashSessionInvitationToken(invitationToken)),
      hashSessionAccessCode(accessCode),
    ]);

    const { data, error } = await this.client.rpc('fn_start_exam_session', {
      p_session_id: sessionId,
      p_instructor_id: instructorId,
      p_access_token_hash: accessTokenHash,
      p_access_code_hash: accessCodeHash,
      p_now: new Date().toISOString(),
    });
    assertRpcOk('Start examination session', data, error);

    const refreshed = await this.getExamSessionDetailForInstructor(sessionId, instructorId);
    if (!refreshed) {
      throw new ExamRepositoryError('Started examination session could not be retrieved.', 500);
    }

    return {
      session: refreshed.session,
      invitationToken,
      invitationPath: `/join/${invitationToken}`,
      accessCode,
    };
  }

  async regenerateExamSessionCredentials(
    sessionId: string,
    instructorId: string
  ): Promise<StartSessionCredentialsResult> {
    const invitationToken = generateSessionInvitationToken();
    const accessCode = generateSessionAccessCode();
    const [accessTokenHash, accessCodeHash] = await Promise.all([
      Promise.resolve(hashSessionInvitationToken(invitationToken)),
      hashSessionAccessCode(accessCode),
    ]);

    const { data, error } = await this.client.rpc('fn_regenerate_exam_session_credentials', {
      p_session_id: sessionId,
      p_instructor_id: instructorId,
      p_access_token_hash: accessTokenHash,
      p_access_code_hash: accessCodeHash,
      p_now: new Date().toISOString(),
    });
    assertRpcOk('Regenerate examination session credentials', data, error);

    const refreshed = await this.getExamSessionDetailForInstructor(sessionId, instructorId);
    if (!refreshed) {
      throw new ExamRepositoryError('Updated examination session could not be retrieved.', 500);
    }

    return {
      session: refreshed.session,
      invitationToken,
      invitationPath: `/join/${invitationToken}`,
      accessCode,
    };
  }

  async closeExamSession(sessionId: string, instructorId: string): Promise<ExamSessionListItem> {
    const { data, error } = await this.client.rpc('fn_close_exam_session', {
      p_session_id: sessionId,
      p_instructor_id: instructorId,
      p_now: new Date().toISOString(),
    });
    assertRpcOk('Close examination session', data, error);

    const refreshed = await this.getExamSessionDetailForInstructor(sessionId, instructorId);
    if (!refreshed) {
      throw new ExamRepositoryError('Closed examination session could not be retrieved.', 500);
    }
    return refreshed.session;
  }

  async getPublicSessionByToken(invitationToken: string): Promise<PublicSessionSummary | null> {
    if (!isValidSessionInvitationTokenFormat(invitationToken)) {
      return null;
    }
    const tokenHash = hashSessionInvitationToken(invitationToken);

    const { data: sessionRow, error } = await this.client
      .from('exam_sessions')
      .select(
        'id, exam_id, instructor_id, title, duration_minutes, status, focus_mode_config, allow_reentry, created_at, updated_at, started_at, closed_at'
      )
      .eq('access_token_hash', tokenHash)
      .maybeSingle();

    if (error) throwDbError('Lookup session by invitation token', error, 500);
    if (!sessionRow) return null;

    const session = this.mapExamSessionRow(sessionRow as DbExamSessionRow);
    if (session.status === 'draft') {
      return null;
    }

    const [exam, instructor] = await Promise.all([
      this.getExamById(session.examId),
      this.getInstructorById(session.instructorId),
    ]);

    if (!exam || exam.status !== 'published') {
      return null;
    }

    return buildPublicSessionSummary(
      session,
      exam,
      instructor?.displayName || session.instructorId
    );
  }

  async joinExamSessionWithCode(
    invitationToken: string,
    input: SessionJoinInput
  ): Promise<SessionJoinResult> {
    if (!isValidSessionInvitationTokenFormat(invitationToken)) {
      throw new ExamRepositoryError('Invitation link or access code is invalid.', 403);
    }

    const tokenHash = hashSessionInvitationToken(invitationToken);
    const { data: sessionRow, error } = await this.client
      .from('exam_sessions')
      .select(
        'id, exam_id, instructor_id, title, access_token_hash, access_code_hash, duration_minutes, status, focus_mode_config, allow_reentry, created_at, updated_at, started_at, closed_at'
      )
      .eq('access_token_hash', tokenHash)
      .maybeSingle();

    if (error) throwDbError('Resolve examination session', error, 500);
    if (!sessionRow) {
      throw new ExamRepositoryError('Invitation link or access code is invalid.', 403);
    }

    const session = this.mapExamSessionRow(sessionRow as DbExamSessionRow);
    if (session.status === 'draft' || !session.accessCodeHash) {
      throw new ExamRepositoryError('Invitation link or access code is invalid.', 403);
    }
    if (session.status === 'closed') {
      throw new ExamRepositoryError(
        'This examination session has been closed and is no longer accepting new entries.',
        403
      );
    }

    const codeValid = await verifySessionAccessCode(input.accessCode, session.accessCodeHash);
    if (!codeValid) {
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

    const [exam, instructor] = await Promise.all([
      this.getExamById(session.examId),
      this.getInstructorById(session.instructorId),
    ]);
    if (!exam || exam.status !== 'published') {
      throw new ExamRepositoryError('Examination is not available for entry.', 400);
    }

    const summary = buildPublicSessionSummary(
      session,
      exam,
      instructor?.displayName || session.instructorId
    );

    const qLookup = await this.resolveQuestionLookupForIds(getAllQuestionIds(exam));
    const { questionOrder, optionOrder } = buildAttemptShuffleOrders(exam, qLookup);

    let resolvedAuthorizedSubmissionId = input.authorizedAttemptSubmissionId ?? null;
    if (input.authorizedAttemptSubmissionIds && input.authorizedAttemptSubmissionIds.length > 0) {
      const normEnroll = normalizeEnrollmentNumber(input.enrollmentNumber);
      const { data: matchingAuthorized } = await this.client
        .from('examination_submissions')
        .select('id, enrollment_number')
        .eq('exam_session_id', session.id)
        .in('id', input.authorizedAttemptSubmissionIds);
      const matched = ((matchingAuthorized || []) as Array<{ id: string; enrollment_number?: string | null }>).find(
        (row) => row.enrollment_number && normalizeEnrollmentNumber(row.enrollment_number) === normEnroll
      );
      resolvedAuthorizedSubmissionId = matched ? matched.id : null;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const initialAccessCode = generatePrivateAccessCode();
    const [{ hash: accessCodeHash, salt: accessCodeSalt }, initialAttempt, recoveryAttempt] =
      await Promise.all([
        hashAccessCode(initialAccessCode),
        Promise.resolve(generateAttemptSecret()),
        Promise.resolve(generateAttemptSecret()),
      ]);

    const submissionId = generateRepositoryId('sub');
    const attemptSessionId = `sess-${submissionId}`;

    for (let attempt = 0; attempt < 15; attempt++) {
      const candidateRef = generateStudentReference();
      const { data: rpcData, error: rpcErr } = await this.client.rpc('fn_start_session_submission', {
        p_submission_id: submissionId,
        p_exam_session_id: session.id,
        p_student_reference: candidateRef,
        p_student_name: fullName,
        p_enrollment_number: input.enrollmentNumber.trim(),
        p_client_attempt_key: input.clientAttemptKey?.trim() || null,
        p_authorized_attempt_submission_id: resolvedAuthorizedSubmissionId,
        p_access_code_hash: accessCodeHash,
        p_access_code_salt: accessCodeSalt,
        p_attempt_secret_hash: initialAttempt.attemptSecretHash,
        p_recovery_attempt_secret_hash: recoveryAttempt.attemptSecretHash,
        p_started_at: nowIso,
        p_session_id: attemptSessionId,
        p_session_status: exam.isPaused ? 'paused' : 'waiting',
        p_total_marks: exam.totalMarks,
        p_event_id: generateRepositoryId('evt'),
        p_question_order: questionOrder,
        p_option_order: optionOrder,
      });

      if (rpcErr) {
        throwDbError('Join examination session', rpcErr, 500);
      }

      const payload = (rpcData || {}) as RpcResponsePayload;
      if (payload.ok === false) {
        if (payload.code === 'REFERENCE_COLLISION') {
          continue;
        }
        throw new ExamRepositoryError(
          payload.error || 'Failed to register for examination session.',
          typeof payload.status === 'number' ? payload.status : 400
        );
      }

      const targetId = payload.submissionId || submissionId;
      const savedSub = await this.getSubmission(targetId);
      if (!savedSub) {
        throw new ExamRepositoryError('Registered submission could not be retrieved.', 500);
      }

      const studentProfile = payload.studentProfileId
        ? await this.getStudentProfileById(payload.studentProfileId)
        : undefined;

      if (payload.existing) {
        return {
          session: summary,
          submission: savedSub,
          studentReference: savedSub.studentReference,
          resultAccessCode: '',
          attemptSecret: payload.recoveredSecret ? recoveryAttempt.attemptSecret : undefined,
          isExistingAttempt: true,
          studentProfile,
        };
      }

      return {
        session: summary,
        submission: savedSub,
        studentReference: savedSub.studentReference,
        resultAccessCode: initialAccessCode,
        attemptSecret: initialAttempt.attemptSecret,
        isExistingAttempt: false,
        studentProfile,
      };
    }

    throw new Error('Failed to generate unique Student Reference Number. Please retry.');
  }

  async listStudentProfiles(
    filter: { verificationStatus?: StudentVerificationStatus } = {}
  ): Promise<StudentProfile[]> {
    let query = this.client
      .from('students')
      .select('*')
      .order('created_at', { ascending: false });

    if (filter.verificationStatus) {
      query = query.eq('verification_status', filter.verificationStatus);
    }

    const { data, error } = await query;
    if (error) throwDbError('List student profiles', error, 500);
    return ((data || []) as DbStudentRow[]).map((row) => this.mapStudentRow(row));
  }

  async getStudentProfileById(studentId: string): Promise<StudentProfile | undefined> {
    const { data, error } = await this.client
      .from('students')
      .select('*')
      .eq('id', studentId)
      .maybeSingle();
    if (error) throwDbError('Load student profile', error, 500);
    return data ? this.mapStudentRow(data as DbStudentRow) : undefined;
  }

  async getStudentProfileByEnrollment(enrollmentNumber: string): Promise<StudentProfile | undefined> {
    const normalized = normalizeEnrollmentNumber(enrollmentNumber);
    if (!normalized) return undefined;

    const { data, error } = await this.client
      .from('students')
      .select('*')
      .eq('normalized_enrollment_number', normalized)
      .maybeSingle();
    if (error) throwDbError('Lookup student profile by enrollment', error, 500);
    return data ? this.mapStudentRow(data as DbStudentRow) : undefined;
  }

  async verifyStudentIdentity(
    studentId: string,
    instructorId: string,
    status: StudentVerificationStatus
  ): Promise<StudentProfile> {
    const { data, error } = await this.client.rpc('fn_verify_student_identity', {
      p_student_id: studentId,
      p_instructor_id: instructorId,
      p_status: status,
      p_now: new Date().toISOString(),
    });
    const res = assertRpcOk('Verify student identity', data, error);
    if (res.student) return res.student;
    const fresh = await this.getStudentProfileById(studentId);
    if (!fresh) throw new ExamRepositoryError('Student profile not found.', 404);
    return fresh;
  }

  async authorizeAttemptRecovery(
    submissionId: string,
    instructorId: string
  ): Promise<ExamSubmission> {
    const { data, error } = await this.client.rpc('fn_authorize_attempt_recovery', {
      p_submission_id: submissionId,
      p_instructor_id: instructorId,
      p_now: new Date().toISOString(),
      p_event_id: generateRepositoryId('evt'),
    });
    assertRpcOk('Authorize attempt recovery', data, error);
    const fresh = await this.getSubmission(submissionId);
    if (!fresh) throw new ExamRepositoryError('Submission not found.', 404);
    return fresh;
  }

  async resetSubmissions(): Promise<void> {
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
      throw new Error(
        'CRITICAL: Refusing to reset submissions in production environment.'
      );
    }
    const { error: evErr } = await this.client
      .from('examination_session_events')
      .delete()
      .neq('id', '');
    if (evErr) throwDbError('Clear session events', evErr, 500);

    const { error: subErr } = await this.client
      .from('examination_submissions')
      .delete()
      .neq('id', '');
    if (subErr) throwDbError('Clear submissions', subErr, 500);
  }

  async resetExamsToDefault(): Promise<void> {
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
      throw new Error(
        'CRITICAL: Refusing to reset examinations in production environment.'
      );
    }

    await this.ensureCatalogSeeded();
    const qMap = buildStaticQuestionMap();
    const defaultExam = buildDefaultExamDefinition(qMap);
    defaultExam.status = 'published';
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

    const bbaExam = buildBbaExamDefinition(qMap);
    const legacyBbaExam = buildLegacyBbaExamDefinition(qMap);
    const bcaExam = buildBcaExamDefinition(qMap);

    const { error: delErr } = await this.client
      .from('exams')
      .delete()
      .neq('id', DEFAULT_EXAM_ID)
      .neq('id', BBA_EXAM_ID)
      .neq('id', BBA_LEGACY_EXAM_ID)
      .neq('id', BCA_EXAM_ID);
    if (delErr) throwDbError('Reset non-default exams', delErr, 500);

    const { data, error } = await this.client.rpc(
      'fn_upsert_exam_definition',
      buildUpsertExamRpcParams(defaultExam, { requireStructuralLockCheck: false })
    );
    assertRpcOk('Reset default examination', data, error);

    const { data: bbaRpcData, error: bbaRpcErr } = await this.client.rpc(
      'fn_upsert_exam_definition',
      buildUpsertExamRpcParams(bbaExam, { requireStructuralLockCheck: false })
    );
    assertRpcOk('Reset BBA examination', bbaRpcData, bbaRpcErr);

    const { data: legRpcData, error: legRpcErr } = await this.client.rpc(
      'fn_upsert_exam_definition',
      buildUpsertExamRpcParams(legacyBbaExam, { requireStructuralLockCheck: false })
    );
    assertRpcOk('Preserve legacy BBA examination revision', legRpcData, legRpcErr);

    const { data: bcaRpcData, error: bcaRpcErr } = await this.client.rpc(
      'fn_upsert_exam_definition',
      buildUpsertExamRpcParams(bcaExam, { requireStructuralLockCheck: false })
    );
    assertRpcOk('Reset BCA examination', bcaRpcData, bcaRpcErr);
    this.catalogVerifiedInProcess = true;
  }
}
