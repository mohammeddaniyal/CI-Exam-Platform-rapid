import crypto from 'crypto';
import { Question, QuestionEvaluationResult, StudentAnswer } from '@/types/question';
import {
  Exam,
  ExamBuilderQuestionSummary,
  ExamFocusModeConfig,
  ExamSection,
  ExamSession,
  ExamSessionListItem,
  ExamSubmission,
  InstructorSubmissionAuditSummary,
  InstructorSubmissionExamMeta,
  PracticalGradeRecord,
  PublicSessionSummary,
  SanitizedQuestion,
  SessionEvent,
  SessionStatus,
  StudentExamSession,
  StudentExamSummary,
  SubmissionListSummary,
  getAllQuestionIds,
} from '@/types/exam';
import {
  ACTIVE_EXAM_DURATION_MINUTES,
  ACTIVE_EXAM_QUESTION_IDS,
  ACTIVE_EXAM_QUESTION_SET,
  ACTIVE_EXAM_SECTIONS,
  ACTIVE_EXAM_TOTAL_MARKS,
  REPLACED_LEGACY_PRACTICAL_ITEMS,
  UNUSED_BANK_QUESTION_SET,
  UNUSED_QUESTION_BANK_ITEMS,
  getQuestionBankUsageStatus,
  summarizeExamBlueprint,
} from '@/data/exam-blueprint';
import { SAMPLE_QUESTIONS } from '@/data/sample-questions';
import { ALL_BBA_QUESTIONS, BBA_QUESTIONS } from '@/data/bba-questions';
import {
  BBA_EXAM_ID,
  BBA_LEGACY_EXAM_ID,
  BBA_LEGACY_EXAM_TOTAL_MARKS,
  HISTORICAL_BBA_90_QUESTION_MARKS,
} from '@/data/bba-exam-blueprint';
import { ALL_BCA_QUESTIONS } from '@/data/bca-questions';
import {
  BCA_EXAM_ID,
  BCA_MCQ_SECTION_ID,
  getEffectiveExamQuestionCount,
  getEffectiveSectionQuestionCount,
  isBcaStratifiedExam,
  selectStratifiedBcaMcqIds,
} from '@/data/bca-exam-blueprint';
import {
  DEFAULT_FOCUS_MODE_CONFIG,
  DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
  DEFAULT_STALE_THRESHOLD_SECONDS,
  checkExamAvailability,
  computeDerivedSessionState,
  isTerminalSessionStatus,
  normalizeExamSessionConfig,
} from '@/lib/session/session-engine';
import type {
  ExamMonitorData,
  MonitorBatchSessionSummary,
} from './repository-types';
import { evaluateSubmission } from '@/lib/evaluation/evaluator';
import { ExamRepositoryError, SubmissionSessionSnapshot } from './repository-types';

export const DEFAULT_EXAM_ID = 'exam-html-css-foundations';
export { BBA_EXAM_ID, BBA_LEGACY_EXAM_ID };
export const MAX_STUDENT_ANSWER_BYTES = 64 * 1024; // 64 KB cap per saved answer payload

export function isManualGradedQuestionType(type: Question['type']): boolean {
  return type === 'practical' || type === 'descriptive';
}

/**
 * Validates question membership, payload size, and per-type schema for student answers.
 * Strictly rejects unexpected fields (e.g. `criteria` inside practical submissions).
 */
export function validateAndSanitizeStudentAnswer(
  exam: Exam,
  questionLookup: Map<string, Question>,
  answer: { questionId: string; value: unknown; markedForReview?: boolean }
): { questionId: string; value: StudentAnswer['value'] | undefined; markedForReview?: boolean } {
  const questionId = typeof answer.questionId === 'string' ? answer.questionId.trim() : '';
  if (!questionId) {
    throw new ExamRepositoryError('Question ID is required.', 400);
  }

  const examQuestionIds = new Set(getAllQuestionIds(exam));
  if (!examQuestionIds.has(questionId)) {
    throw new ExamRepositoryError('Question does not belong to this examination.', 400);
  }

  const question = questionLookup.get(questionId);
  if (!question) {
    throw new ExamRepositoryError('Examination question definition not found.', 400);
  }

  // Allow review-flag toggles when question has no answer yet
  if (answer.value === undefined || answer.value === null) {
    return {
      questionId,
      value: undefined,
      markedForReview: answer.markedForReview,
    };
  }

  let serialized = '';
  try {
    serialized = JSON.stringify(answer.value);
  } catch {
    throw new ExamRepositoryError('Submitted answer payload cannot be serialized.', 400);
  }
  if (typeof serialized !== 'string' || Buffer.byteLength(serialized, 'utf8') > MAX_STUDENT_ANSWER_BYTES) {
    throw new ExamRepositoryError('Submitted answer exceeds the maximum allowed payload size.', 400);
  }

  const raw = answer.value;

  switch (question.type) {
    case 'single-choice': {
      if (typeof raw !== 'string' || raw.length > 256) {
        throw new ExamRepositoryError('Invalid single-choice answer format.', 400);
      }
      return { questionId, value: raw, markedForReview: answer.markedForReview };
    }

    case 'multi-select': {
      if (Array.isArray(raw)) {
        if (raw.length > 50 || !raw.every((item) => typeof item === 'string' && item.length <= 256)) {
          throw new ExamRepositoryError('Invalid multi-select answer selection list.', 400);
        }
        return { questionId, value: [...raw], markedForReview: answer.markedForReview };
      }
      if (typeof raw === 'string' && raw.length <= 256) {
        return { questionId, value: raw, markedForReview: answer.markedForReview };
      }
      throw new ExamRepositoryError('Invalid multi-select answer format.', 400);
    }

    case 'predict-output':
    case 'find-error':
    case 'code-completion': {
      if (typeof raw !== 'string' || raw.length > 16384) {
        throw new ExamRepositoryError('Invalid text answer format.', 400);
      }
      return { questionId, value: raw, markedForReview: answer.markedForReview };
    }

    case 'ordering': {
      if (!Array.isArray(raw) || raw.length > 50 || !raw.every((item) => typeof item === 'string' && item.length <= 256)) {
        throw new ExamRepositoryError('Invalid ordering answer sequence.', 400);
      }
      return { questionId, value: [...raw], markedForReview: answer.markedForReview };
    }

    case 'matching': {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        throw new ExamRepositoryError('Invalid matching answer payload.', 400);
      }
      const entries = Object.entries(raw as Record<string, unknown>);
      if (entries.length > 50) {
        throw new ExamRepositoryError('Matching answer payload exceeds allowed pair count.', 400);
      }
      const allowedKeys =
        question.matchingPairs && question.matchingPairs.length > 0
          ? new Set(question.matchingPairs.map((pair) => pair.left))
          : null;
      const cleanMap: Record<string, string> = {};
      for (const [k, v] of entries) {
        if (k.length > 512 || typeof v !== 'string' || v.length > 2048) {
          throw new ExamRepositoryError('Invalid matching pair value in answer payload.', 400);
        }
        if (allowedKeys && !allowedKeys.has(k)) {
          throw new ExamRepositoryError('Unexpected field in matching answer payload.', 400);
        }
        cleanMap[k] = v;
      }
      return { questionId, value: cleanMap, markedForReview: answer.markedForReview };
    }

    case 'practical': {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        throw new ExamRepositoryError('Practical answer must be an object containing html and css fields.', 400);
      }
      const record = raw as Record<string, unknown>;
      for (const key of Object.keys(record)) {
        if (key !== 'html' && key !== 'css') {
          throw new ExamRepositoryError(
            'Unexpected field in practical answer payload. Only html and css are permitted.',
            400
          );
        }
      }
      if ('html' in record && record.html !== undefined && typeof record.html !== 'string') {
        throw new ExamRepositoryError('Practical answer html field must be a string.', 400);
      }
      if ('css' in record && record.css !== undefined && typeof record.css !== 'string') {
        throw new ExamRepositoryError('Practical answer css field must be a string.', 400);
      }
      const sanitizedPractical: { html: string; css: string } = {
        html: typeof record.html === 'string' ? record.html : '',
        css: typeof record.css === 'string' ? record.css : '',
      };
      return {
        questionId,
        value: sanitizedPractical,
        markedForReview: answer.markedForReview,
      };
    }

    case 'descriptive': {
      if (typeof raw !== 'string') {
        throw new ExamRepositoryError('Invalid descriptive answer format.', 400);
      }
      const configuredMax =
        typeof question.maxCharacters === 'number' && question.maxCharacters > 0
          ? question.maxCharacters
          : undefined;
      const limit = configuredMax ?? 50000;
      if (raw.length > limit) {
        throw new ExamRepositoryError(
          configuredMax
            ? `Descriptive answer exceeds the maximum limit of ${configuredMax} characters.`
            : 'Invalid descriptive answer format.',
          400
        );
      }
      return { questionId, value: raw, markedForReview: answer.markedForReview };
    }

    default:
      throw new ExamRepositoryError('Unsupported question type.', 400);
  }
}

/**
 * Returns practical question IDs belonging to an exam that do not yet have an
 * instructor-recorded PracticalGradeRecord in `practicalGrades`.
 */
export function getMissingPracticalGradeIds(
  exam: Exam,
  questionLookup: Map<string, Question>,
  practicalGrades?: Record<string, PracticalGradeRecord>
): { requiredPracticalIds: string[]; missingPracticalIds: string[] } {
  const requiredPracticalIds: string[] = [];
  for (const qId of getAllQuestionIds(exam)) {
    const q = questionLookup.get(qId);
    if (q && isManualGradedQuestionType(q.type)) {
      requiredPracticalIds.push(qId);
    }
  }
  const missingPracticalIds = requiredPracticalIds.filter(
    (qId) => !practicalGrades || !Object.prototype.hasOwnProperty.call(practicalGrades, qId)
  );
  return { requiredPracticalIds, missingPracticalIds };
}

export function generateRepositoryId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
}

export function toDbSectionId(examId: string, sectionKey: string): string {
  if (sectionKey.startsWith(`${examId}::`)) {
    return sectionKey;
  }
  return `${examId}::${sectionKey}`;
}

export function assertActiveTabOwnership(
  sub: ExamSubmission,
  tabId: string | undefined,
  actionDescription: string
): void {
  if (!sub.activeTabToken) return;
  if (!tabId) {
    throw new ExamRepositoryError(
      `Active tab token is required to ${actionDescription}.`,
      403
    );
  }
  if (tabId !== sub.activeTabToken) {
    throw new ExamRepositoryError(
      `Session is active in another tab. Reclaim session to ${actionDescription}.`,
      409
    );
  }
}

export function buildStaticQuestionMap(): Map<string, Question> {
  const map = new Map<string, Question>();
  for (const q of SAMPLE_QUESTIONS) {
    map.set(q.id, { ...q });
  }
  for (const q of ALL_BBA_QUESTIONS) {
    map.set(q.id, { ...q });
  }
  for (const q of ALL_BCA_QUESTIONS) {
    map.set(q.id, { ...q });
  }
  return map;
}

export function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function buildAttemptShuffleOrders(
  exam: Exam,
  questionLookup: Map<string, Question>
): {
  questionOrder: Record<string, string[]>;
  optionOrder: Record<string, string[]>;
} {
  const questionOrder: Record<string, string[]> = {};
  const optionOrder: Record<string, string[]> = {};

  const orderedSections = [...(exam.sections || [])].sort((a, b) => a.order - b.order);
  for (const sec of orderedSections) {
    const selectedIds =
      isBcaStratifiedExam(exam) && sec.id === BCA_MCQ_SECTION_ID
        ? selectStratifiedBcaMcqIds(sec.questionIds, questionLookup)
        : fisherYatesShuffle(sec.questionIds);
    questionOrder[sec.id] = selectedIds;
    for (const qId of selectedIds) {
      const q = questionLookup.get(qId);
      if (q?.options && q.options.length > 1) {
        optionOrder[q.id] = fisherYatesShuffle(q.options.map((o) => o.id));
      }
    }
  }

  if (orderedSections.length === 0 && exam.questionIds && exam.questionIds.length > 0) {
    questionOrder.__default__ = fisherYatesShuffle(exam.questionIds);
    for (const qId of exam.questionIds) {
      const q = questionLookup.get(qId);
      if (q?.options && q.options.length > 1) {
        optionOrder[q.id] = fisherYatesShuffle(q.options.map((o) => o.id));
      }
    }
  }

  return { questionOrder, optionOrder };
}

function resolveSectionQuestionIdsForAttempt(
  exam: Exam,
  sec: ExamSection,
  questionLookup: Map<string, Question>,
  persistedOrder?: string[]
): string[] {
  if (isBcaStratifiedExam(exam) && sec.id === BCA_MCQ_SECTION_ID) {
    if (Array.isArray(persistedOrder) && persistedOrder.length > 0) {
      const canonicalSet = new Set(sec.questionIds);
      const seen = new Set<string>();
      const subset: string[] = [];
      for (const id of persistedOrder) {
        if (canonicalSet.has(id) && !seen.has(id)) {
          subset.push(id);
          seen.add(id);
        }
      }
      if (subset.length > 0) {
        return subset;
      }
    }
    return selectStratifiedBcaMcqIds(sec.questionIds, questionLookup);
  }
  return mergeOrderedIds(sec.questionIds, persistedOrder);
}

function mergeOrderedIds(canonicalIds: string[], persistedOrder?: string[]): string[] {
  if (!Array.isArray(persistedOrder) || persistedOrder.length === 0) {
    return canonicalIds;
  }
  const canonicalSet = new Set(canonicalIds);
  const seen = new Set<string>();
  const resolved: string[] = [];

  for (const id of persistedOrder) {
    if (canonicalSet.has(id) && !seen.has(id)) {
      resolved.push(id);
      seen.add(id);
    }
  }
  for (const id of canonicalIds) {
    if (!seen.has(id)) {
      resolved.push(id);
      seen.add(id);
    }
  }
  return resolved;
}

export function hasDefaultExamBlueprintMismatch(existing?: Exam): boolean {
  if (!existing) return true;
  const existingActiveQIds = existing.sections?.flatMap((s) => s.questionIds) ?? [];
  const hasMismatchedSelection =
    existingActiveQIds.length !== ACTIVE_EXAM_QUESTION_IDS.length ||
    existingActiveQIds.some((id, idx) => id !== ACTIVE_EXAM_QUESTION_IDS[idx]);

  return (
    hasMismatchedSelection ||
    existing.durationMinutes !== ACTIVE_EXAM_DURATION_MINUTES ||
    existing.totalMarks !== ACTIVE_EXAM_TOTAL_MARKS ||
    !existing.sections?.[0]?.marks
  );
}

export function buildDefaultExamDefinition(
  questionMap: Map<string, Question>,
  existingDefaultExam?: Exam
): Exam {
  const sections: ExamSection[] = ACTIVE_EXAM_SECTIONS.map((spec) => {
    const questionIds = spec.questionIds.filter((id) => questionMap.has(id));
    const marks = questionIds.reduce((sum, qId) => {
      const q = questionMap.get(qId);
      return sum + (q ? q.marks : 0);
    }, 0);
    return {
      id: spec.id,
      title: spec.title,
      description: spec.description,
      instructions: spec.instructions,
      questionIds,
      order: spec.order,
      marks,
    };
  });

  const allActiveQIds = sections.flatMap((s) => s.questionIds);
  const totalMarks = allActiveQIds.reduce((sum, qId) => {
    const q = questionMap.get(qId);
    return sum + (q ? q.marks : 0);
  }, 0);

  const nowIso = new Date().toISOString();
  return {
    id: DEFAULT_EXAM_ID,
    title: 'Code Impact — Frontend Development Assessment (Test)',
    description:
      'Complete 60-minute, 100-mark assessment across 7 sections: 30 objective questions (70 marks, ~35 minutes) plus 5 beginner concept-based practical coding challenges (30 marks, ~25 minutes).',
    instructions:
      'Answer all questions carefully. You may navigate between questions and sections in any order. For practical challenges, use the dual code editors and live preview. Ensure you finalize before the timer expires.',
    durationMinutes: ACTIVE_EXAM_DURATION_MINUTES,
    passingPercentage: 60,
    allowPartialCredit: false,
    status: existingDefaultExam?.status ?? 'published',
    sections,
    questionIds: allActiveQIds,
    totalMarks,
    createdAt: existingDefaultExam?.createdAt ?? nowIso,
    updatedAt: nowIso,
    publishedAt: existingDefaultExam?.publishedAt ?? nowIso,
    closedAt: existingDefaultExam?.closedAt,
    accessEnabled: existingDefaultExam?.accessEnabled ?? true,
    startsAt: existingDefaultExam?.startsAt,
    endsAt: existingDefaultExam?.endsAt,
    isPaused: existingDefaultExam?.isPaused ?? false,
    pausedAt: existingDefaultExam?.pausedAt,
    totalPausedMs: existingDefaultExam?.totalPausedMs ?? 0,
    pausePolicy: existingDefaultExam?.pausePolicy ?? 'freeze_timer',
    globalExtensionMinutes: existingDefaultExam?.globalExtensionMinutes ?? 0,
    heartbeatIntervalSeconds:
      existingDefaultExam?.heartbeatIntervalSeconds ?? DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
    staleThresholdSeconds:
      existingDefaultExam?.staleThresholdSeconds ?? DEFAULT_STALE_THRESHOLD_SECONDS,
    focusMode: existingDefaultExam?.focusMode ?? { ...DEFAULT_FOCUS_MODE_CONFIG },
  };
}

export function buildQuestionSelectionSummaryPayload(allQuestions: Question[]) {
  return {
    ...summarizeExamBlueprint(allQuestions),
    itemsByStatus: allQuestions.map((q) => ({
      id: q.id,
      type: q.type,
      marks: q.marks,
      usageStatus: getQuestionBankUsageStatus(q.id),
    })),
    unusedBankMetadata: UNUSED_QUESTION_BANK_ITEMS,
    replacedPracticalMetadata: REPLACED_LEGACY_PRACTICAL_ITEMS,
  };
}

export function filterActiveExamQuestions(allQuestions: Question[]): Question[] {
  return allQuestions.filter((q) => ACTIVE_EXAM_QUESTION_SET.has(q.id));
}

export function filterUnusedBankQuestions(allQuestions: Question[]): Question[] {
  return allQuestions.filter((q) => UNUSED_BANK_QUESTION_SET.has(q.id));
}

export function buildStudentExamPayloadFromExam(
  exam: Exam,
  questionLookup: Map<string, Question>,
  submission?: ExamSubmission
): StudentExamSession | null {
  const belongsToClosedAttempt = Boolean(submission && submission.examId === exam.id);
  if (exam.status !== 'published' && !belongsToClosedAttempt) {
    return null;
  }

  const config = normalizeExamSessionConfig(exam);
  const availability = checkExamAvailability(exam);
  const sortedSections = [...(exam.sections || [])].sort((a, b) => a.order - b.order);
  const orderedSections: ExamSection[] = sortedSections.map((sec) => ({
    ...sec,
    questionIds: resolveSectionQuestionIdsForAttempt(
      exam,
      sec,
      questionLookup,
      submission?.questionOrder?.[sec.id]
    ),
  }));

  const allQIds =
    orderedSections.length > 0
      ? orderedSections.flatMap((sec) => sec.questionIds)
      : mergeOrderedIds(getAllQuestionIds(exam), submission?.questionOrder?.__default__);

  const sanitizedQuestions: SanitizedQuestion[] = [];

  for (const qId of allQIds) {
    const q = questionLookup.get(qId);
    if (!q) continue;

    let sanitizedOrdering: Array<{ id: string; text: string }> | undefined;
    if (q.orderingItems && q.orderingItems.length > 0) {
      sanitizedOrdering = [...q.orderingItems].reverse().map((item) => ({
        id: item.id,
        text: item.text,
      }));
    }

    let orderedOptions = q.options?.map((o) => ({ id: o.id, text: o.text }));
    if (orderedOptions && orderedOptions.length > 1) {
      const persistedOptOrder = submission?.optionOrder?.[q.id];
      if (Array.isArray(persistedOptOrder) && persistedOptOrder.length > 0) {
        const optMap = new Map(orderedOptions.map((o) => [o.id, o]));
        const orderedIds = mergeOrderedIds(
          orderedOptions.map((o) => o.id),
          persistedOptOrder
        );
        orderedOptions = orderedIds
          .map((optId) => optMap.get(optId))
          .filter((opt): opt is { id: string; text: string } => Boolean(opt));
      }
    }

    sanitizedQuestions.push({
      id: q.id,
      domain: q.domain,
      topic: q.topic,
      concept: q.concept,
      type: q.type,
      difficulty: q.difficulty,
      marks: q.marks,
      statement: q.statement,
      ...(q.shortTitle ? { shortTitle: q.shortTitle } : {}),
      ...(q.instructions ? { instructions: [...q.instructions] } : {}),
      ...(q.responsePlaceholder ? { responsePlaceholder: q.responsePlaceholder } : {}),
      ...(q.suggestedWords ? { suggestedWords: q.suggestedWords } : {}),
      ...(typeof q.maxCharacters === 'number' ? { maxCharacters: q.maxCharacters } : {}),
      codeSnippet: q.codeSnippet,
      codeLanguage: q.codeLanguage,
      options: orderedOptions,
      matchingPairs: q.matchingPairs?.map((m) => ({ id: m.id, left: m.left, right: m.right })),
      orderingItems: sanitizedOrdering,
      starterCode: q.starterCode,
      starterHtml: q.starterHtml,
      starterCss: q.starterCss,
      practicalCriteria: q.practicalCriteria?.map((c) => ({
        id: c.id,
        ...(c.title ? { title: c.title } : {}),
        description: c.description,
        marks: c.marks,
      })),
    });
  }

  return {
    examId: exam.id,
    title: exam.title,
    description: exam.description,
    instructions: exam.instructions,
    durationMinutes: exam.durationMinutes,
    totalMarks: exam.totalMarks,
    sections: orderedSections,
    questions: sanitizedQuestions,
    accessEnabled: config.accessEnabled,
    startsAt: exam.startsAt,
    endsAt: exam.endsAt,
    isPaused: config.isPaused,
    pausePolicy: config.pausePolicy,
    heartbeatIntervalSeconds: config.heartbeatIntervalSeconds,
    staleThresholdSeconds: config.staleThresholdSeconds,
    focusMode: config.focusMode,
    availability,
  };
}

export function buildStudentExamSummaryFromExam(exam: Exam): StudentExamSummary | null {
  if (exam.status !== 'published') {
    return null;
  }

  const config = normalizeExamSessionConfig(exam);
  const availability = checkExamAvailability(exam);
  const sections = (exam.sections || []).map((sec) => ({
    id: sec.id,
    title: sec.title,
    description: sec.description,
    order: sec.order,
    questionCount: getEffectiveSectionQuestionCount(exam, sec),
    marks: sec.marks,
  }));

  return {
    examId: exam.id,
    title: exam.title,
    description: exam.description,
    instructions: exam.instructions,
    durationMinutes: exam.durationMinutes,
    totalMarks: exam.totalMarks,
    questionCount: getEffectiveExamQuestionCount(exam),
    sections,
    accessEnabled: config.accessEnabled,
    startsAt: exam.startsAt,
    endsAt: exam.endsAt,
    isPaused: config.isPaused,
    pausePolicy: config.pausePolicy,
    focusMode: config.focusMode,
    availability,
  };
}

export function buildSessionSnapshotFromState(
  sub: ExamSubmission,
  exam: Exam | undefined,
  tabId?: string,
  nowMs = Date.now()
): SubmissionSessionSnapshot {
  const derived = computeDerivedSessionState(sub, exam, nowMs);
  const supersededByNewTab = Boolean(
    tabId &&
      sub.activeTabToken &&
      sub.activeTabToken !== tabId &&
      !isTerminalSessionStatus(derived.sessionStatus)
  );
  const sameActiveTab = Boolean(tabId && sub.activeTabToken === tabId);
  const config = exam ? normalizeExamSessionConfig(exam) : undefined;

  return {
    submissionId: sub.id,
    examId: sub.examId,
    sessionId: derived.sessionId,
    studentName: sub.studentName,
    studentReference: sub.studentReference,
    sessionStatus: derived.sessionStatus,
    connectionStatus: derived.connectionStatus,
    startedAt: sub.startedAt,
    originalDeadlineAt: derived.originalDeadlineAt,
    effectiveDeadlineAt: derived.effectiveDeadlineAt,
    remainingSeconds: derived.remainingSeconds,
    lastHeartbeatAt: sub.lastHeartbeatAt,
    lastActivityAt: sub.lastActivityAt,
    violationCount: sub.violationCount ?? 0,
    flaggedForReview: Boolean(sub.flaggedForReview),
    fullscreenActive: Boolean(sub.fullscreenActive),
    rulesAcknowledgedAt: sub.rulesAcknowledgedAt,
    examPaused: derived.examPaused,
    pausePolicy: config?.pausePolicy ?? 'freeze_timer',
    heartbeatIntervalSeconds: config?.heartbeatIntervalSeconds ?? DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
    focusMode: config?.focusMode ?? DEFAULT_FOCUS_MODE_CONFIG,
    canEditAnswers: derived.canEditAnswers && !supersededByNewTab,
    canSubmit: derived.canSubmit && !supersededByNewTab,
    hasSubmitted: derived.hasSubmitted,
    supersededByNewTab,
    sameActiveTab,
    suspensionReason: sub.suspensionReason,
    disqualifiedReason: sub.disqualifiedReason,
    forceSubmittedReason: sub.forceSubmittedReason,
    autoSubmittedReason: sub.autoSubmittedReason,
  };
}

export function validatePracticalCriteriaMarks(
  question: Question,
  criteriaMarks: Record<string, number>
): number {
  const criteriaList = question.practicalCriteria || [];
  let totalAwarded = 0;

  for (const c of criteriaList) {
    const awarded = criteriaMarks[c.id] ?? 0;
    if (typeof awarded !== 'number' || !Number.isFinite(awarded) || awarded < 0) {
      throw new Error(
        `Invalid mark for criterion "${c.title || c.description}". Must be a non-negative number.`
      );
    }
    if (awarded > c.marks) {
      throw new Error(
        `Awarded mark (${awarded}) exceeds maximum criterion marks (${c.marks}) for "${c.title || c.description}".`
      );
    }
    totalAwarded += awarded;
  }

  if (totalAwarded > question.marks) {
    throw new Error(
      `Total awarded marks (${totalAwarded}) exceed question marks (${question.marks}).`
    );
  }

  return totalAwarded;
}

export function resolveQuestionForSubmission(
  question: Question,
  sub: Pick<ExamSubmission, 'status' | 'totalMarks'>,
  exam: Pick<Exam, 'id'>
): Question {
  const preserveHistorical90 =
    sub.status !== 'in_progress' &&
    Number(sub.totalMarks) === BBA_LEGACY_EXAM_TOTAL_MARKS &&
    (exam.id === BBA_LEGACY_EXAM_ID || exam.id === BBA_EXAM_ID);

  if (!preserveHistorical90) {
    return question;
  }

  const legacyMarks = HISTORICAL_BBA_90_QUESTION_MARKS[question.id];
  if (typeof legacyMarks !== 'number' || legacyMarks === question.marks) {
    return question;
  }

  return {
    ...question,
    marks: legacyMarks,
    ...(question.practicalCriteria && question.practicalCriteria.length === 1
      ? {
          practicalCriteria: [
            {
              ...question.practicalCriteria[0],
              marks: legacyMarks,
            },
          ],
        }
      : {}),
  };
}

export function evaluateSubmissionAgainstExam(
  sub: ExamSubmission,
  exam: Exam,
  questionLookup: Map<string, Question>
) {
  const sortedSections = [...(exam.sections || [])].sort((a, b) => a.order - b.order);
  const effectiveExamSections =
    sortedSections.length > 0
      ? sortedSections.map((sec) => {
          if (isBcaStratifiedExam(exam) && sec.id === BCA_MCQ_SECTION_ID) {
            const assignedIds = resolveSectionQuestionIdsForAttempt(
              exam,
              sec,
              questionLookup,
              sub.questionOrder?.[sec.id]
            );
            const assignedSet = new Set(assignedIds);
            return {
              ...sec,
              questionIds: sec.questionIds.filter((qId) => assignedSet.has(qId)),
            };
          }
          // Preserve canonical section question order for fixed papers (HTML/CSS, BBA, BCA-SEC-B)
          return sec;
        })
      : undefined;

  const allQIds =
    effectiveExamSections && effectiveExamSections.length > 0
      ? effectiveExamSections.flatMap((sec) => sec.questionIds)
      : getAllQuestionIds(exam);
  const canonicalQuestions: Question[] = [];
  for (const qId of allQIds) {
    const q = questionLookup.get(qId);
    if (q) canonicalQuestions.push(resolveQuestionForSubmission(q, sub, exam));
  }

  const preserveHistorical90 =
    sub.status !== 'in_progress' &&
    Number(sub.totalMarks) === BBA_LEGACY_EXAM_TOTAL_MARKS &&
    (exam.id === BBA_LEGACY_EXAM_ID || exam.id === BBA_EXAM_ID);

  const effectiveSections =
    preserveHistorical90 && effectiveExamSections
      ? effectiveExamSections.map((sec) => ({
          ...sec,
          marks: sec.questionIds.reduce(
            (sum, qId) =>
              sum + (HISTORICAL_BBA_90_QUESTION_MARKS[qId] ?? questionLookup.get(qId)?.marks ?? 0),
            0
          ),
        }))
      : effectiveExamSections;

  return evaluateSubmission(canonicalQuestions, Object.values(sub.answers || {}), {
    submissionId: sub.id,
    examId: exam.id,
    studentName: sub.studentName,
    studentEmail: sub.studentEmail,
    studentId: sub.studentId,
    studentReference: sub.studentReference,
    passingPercentage: exam.passingPercentage,
    practicalGrades: sub.practicalGrades,
    overallFeedback: sub.overallFeedback,
    sections: effectiveSections,
  });
}

export function applyMonitorSessionFilter(
  data: ExamMonitorData,
  sessionId?: string
): ExamMonitorData {
  const normalizedId = sessionId?.trim();
  const batches: MonitorBatchSessionSummary[] = data.examSessions ?? [];

  if (!normalizedId) {
    return {
      ...data,
      examSessions: batches,
      selectedSession: null,
    };
  }

  const selectedSession = batches.find((b) => b.id === normalizedId) ?? null;
  if (!selectedSession) {
    throw new ExamRepositoryError('Examination session not found for this examination.', 404);
  }

  const filteredSessions = data.sessions.filter((s) => s.examSessionId === normalizedId);
  const allowedSubIds = new Set(filteredSessions.map((s) => s.id));
  const filteredEvents = data.recentEvents.filter(
    (ev) => !ev.submissionId || allowedSubIds.has(ev.submissionId)
  );

  return {
    ...data,
    overview: computeMonitorOverview(filteredSessions),
    sessions: filteredSessions,
    recentEvents: filteredEvents,
    examSessions: batches,
    selectedSession,
  };
}

export function buildSubmissionListSummary(sub: ExamSubmission): SubmissionListSummary {
  return {
    id: sub.id,
    examId: sub.examId,
    ...(sub.isDemo ? { isDemo: true } : {}),
    examSessionId: sub.examSessionId,
    studentProfileId: sub.studentProfileId,
    studentVerificationStatus: sub.studentVerificationStatus,
    enrollmentNumber: sub.enrollmentNumber,
    studentReference: sub.studentReference,
    studentName: sub.studentName,
    studentEmail: sub.studentEmail,
    studentId: sub.studentId,
    startedAt: sub.startedAt,
    submittedAt: sub.submittedAt,
    status: sub.status,
    evaluationStatus: sub.evaluationStatus,
    isPendingReview: sub.isPendingReview,
    sessionStatus: sub.sessionStatus,
    flaggedForReview: sub.flaggedForReview,
    violationCount: sub.violationCount,
    recoveryAuthorizedAt: sub.recoveryAuthorizedAt,
    marksObtained: sub.marksObtained,
    autoMarksObtained: sub.autoMarksObtained,
    manualMarksObtained: sub.manualMarksObtained,
    totalMarks: sub.totalMarks,
    percentage: sub.percentage,
    passed: sub.passed,
    resultVersion: sub.resultVersion,
    publishedAt: sub.publishedAt,
  };
}

export function buildApprovedQuestionBankSummaries(
  questions: Iterable<Question>
): ExamBuilderQuestionSummary[] {
  const out: ExamBuilderQuestionSummary[] = [];
  for (const q of questions) {
    if (q.status !== 'approved') continue;
    out.push({
      id: q.id,
      domain: q.domain,
      type: q.type,
      topic: q.topic,
      marks: q.marks,
      sourceFile: q.source.file,
      statementPreview: q.statement
        .replace(/```[a-z]*\n[\s\S]*?```/g, '[Code Snippet]')
        .slice(0, 220),
    });
  }
  return out;
}

export function buildInstructorSubmissionDetailPayload(
  submission: ExamSubmission,
  rawExam: Exam,
  questionLookup: Map<string, Question>,
  snapshot: SubmissionSessionSnapshot,
  events: SessionEvent[]
) {
  const { accessCodeHash: _h, accessCodeSalt: _s, attemptSecretHash: _a, ...safeSubmissionRaw } =
    submission;
  const safeSubmission: ExamSubmission = {
    ...safeSubmissionRaw,
    answers: {},
  };

  const exam: InstructorSubmissionExamMeta = {
    id: rawExam.id,
    title: rawExam.title,
    sections: rawExam.sections,
    passingPercentage: rawExam.passingPercentage,
    status: rawExam.status,
  };

  let auditSummary: InstructorSubmissionAuditSummary | null = null;
  if (submission.status === 'evaluated' || submission.status === 'submitted') {
    try {
      const fullReport = evaluateSubmissionAgainstExam(submission, rawExam, questionLookup);
      const results: QuestionEvaluationResult[] = fullReport.questionResults || [];
      const practicalQuestions = results.filter((q) => q.type === 'practical');
      const descriptiveQuestions = results.filter((q) => q.type === 'descriptive');
      auditSummary = {
        sectionSummaries: fullReport.sectionSummaries || [],
        practicalQuestions,
        descriptiveQuestions,
        objectiveQuestionCount:
          results.length - practicalQuestions.length - descriptiveQuestions.length,
      };
    } catch {
      // Report generation may fail if questions are not found
    }
  }

  return {
    submission: safeSubmission,
    exam,
    auditSummary,
    control: {
      submission: safeSubmission,
      examId: rawExam.id,
      snapshot,
      events,
      interventions: safeSubmission.interventions || [],
      instructorNotes: safeSubmission.instructorNotes || [],
    },
  };
}

export function resolveFocusConfig(
  partial?: Partial<ExamFocusModeConfig>,
  fallback: ExamFocusModeConfig = DEFAULT_FOCUS_MODE_CONFIG
): ExamFocusModeConfig {
  return {
    enabled: partial?.enabled ?? fallback.enabled,
    requireFullscreen: partial?.requireFullscreen ?? fallback.requireFullscreen,
    violationPolicy: partial?.violationPolicy ?? fallback.violationPolicy,
    allowReentry: partial?.allowReentry ?? fallback.allowReentry,
    maxWarningsBeforeFlag: partial?.maxWarningsBeforeFlag ?? fallback.maxWarningsBeforeFlag,
  };
}

export function computeMonitorOverview(sessions: Array<{ sessionStatus: SessionStatus; violationCount?: number }>) {
  return {
    totalRegistered: sessions.length,
    startedCount: sessions.filter((s) => s.sessionStatus !== 'waiting').length,
    waitingCount: sessions.filter((s) => s.sessionStatus === 'waiting').length,
    activeCount: sessions.filter((s) => s.sessionStatus === 'active').length,
    pausedCount: sessions.filter((s) => s.sessionStatus === 'paused').length,
    disconnectedCount: sessions.filter((s) => s.sessionStatus === 'disconnected').length,
    suspendedCount: sessions.filter((s) => s.sessionStatus === 'suspended').length,
    submittedCount: sessions.filter(
      (s) => s.sessionStatus === 'submitted' || s.sessionStatus === 'force_submitted'
    ).length,
    expiredCount: sessions.filter((s) => s.sessionStatus === 'expired').length,
    disqualifiedCount: sessions.filter((s) => s.sessionStatus === 'disqualified').length,
    withViolationsCount: sessions.filter((s) => (s.violationCount ?? 0) > 0).length,
  };
}

export function buildExamSessionListItem(
  session: ExamSession,
  meta: {
    examTitle: string;
    instructorName: string;
    submissions: ExamSubmission[];
  }
): ExamSessionListItem {
  const sessionSubs = meta.submissions.filter((s) => s.examSessionId === session.id);
  const submittedCount = sessionSubs.filter(
    (s) =>
      s.status === 'submitted' ||
      s.status === 'evaluated' ||
      s.sessionStatus === 'submitted' ||
      s.sessionStatus === 'force_submitted' ||
      s.sessionStatus === 'expired'
  ).length;

  return {
    id: session.id,
    examId: session.examId,
    ...(session.isDemo ? { isDemo: true } : {}),
    examTitle: meta.examTitle,
    instructorId: session.instructorId,
    instructorName: meta.instructorName,
    title: session.title,
    durationMinutes: session.durationMinutes,
    status: session.status,
    allowReentry: Boolean(session.allowReentry),
    focusMode: session.focusMode,
    submissionCount: sessionSubs.length,
    submittedCount,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    startedAt: session.startedAt,
    closedAt: session.closedAt,
  };
}

export function buildPublicSessionSummary(
  session: ExamSession,
  exam: Exam,
  instructorName: string
): PublicSessionSummary {
  return {
    sessionId: session.id,
    examId: exam.id,
    ...(session.isDemo ? { isDemo: true } : {}),
    examTitle: exam.title,
    examDescription: exam.description,
    sessionTitle: session.title,
    durationMinutes: session.durationMinutes,
    instructorName,
    status: session.status,
    totalMarks: exam.totalMarks,
    questionCount: getEffectiveExamQuestionCount(exam),
    focusMode: session.focusMode ?? exam.focusMode,
  };
}
