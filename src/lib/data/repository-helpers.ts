import crypto from 'crypto';
import { Question, QuestionEvaluationResult, StudentAnswer } from '@/types/question';
import {
  Exam,
  ExamBuilderQuestionSummary,
  ExamFocusModeConfig,
  ExamSection,
  ExamSubmission,
  InstructorSubmissionAuditSummary,
  InstructorSubmissionExamMeta,
  PracticalGradeRecord,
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
import {
  DEFAULT_FOCUS_MODE_CONFIG,
  DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
  DEFAULT_STALE_THRESHOLD_SECONDS,
  checkExamAvailability,
  computeDerivedSessionState,
  isTerminalSessionStatus,
  normalizeExamSessionConfig,
} from '@/lib/session/session-engine';
import { evaluateSubmission } from '@/lib/evaluation/evaluator';
import { ExamRepositoryError, SubmissionSessionSnapshot } from './repository-types';

export const DEFAULT_EXAM_ID = 'exam-html-css-foundations';
export const MAX_STUDENT_ANSWER_BYTES = 64 * 1024; // 64 KB cap per saved answer payload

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
    if (q?.type === 'practical') {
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
  return map;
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
  questionLookup: Map<string, Question>
): StudentExamSession | null {
  if (exam.status !== 'published') {
    return null;
  }

  const config = normalizeExamSessionConfig(exam);
  const availability = checkExamAvailability(exam);
  const allQIds = getAllQuestionIds(exam);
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

    sanitizedQuestions.push({
      id: q.id,
      domain: q.domain,
      topic: q.topic,
      concept: q.concept,
      type: q.type,
      difficulty: q.difficulty,
      marks: q.marks,
      statement: q.statement,
      codeSnippet: q.codeSnippet,
      codeLanguage: q.codeLanguage,
      options: q.options?.map((o) => ({ id: o.id, text: o.text })),
      matchingPairs: q.matchingPairs?.map((m) => ({ id: m.id, left: m.left, right: m.right })),
      orderingItems: sanitizedOrdering,
      starterCode: q.starterCode,
      starterHtml: q.starterHtml,
      starterCss: q.starterCss,
      practicalCriteria: q.practicalCriteria?.map((c) => ({
        id: c.id,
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
    sections: exam.sections,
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
    questionCount: sec.questionIds.length,
    marks: sec.marks,
  }));

  return {
    examId: exam.id,
    title: exam.title,
    description: exam.description,
    instructions: exam.instructions,
    durationMinutes: exam.durationMinutes,
    totalMarks: exam.totalMarks,
    questionCount: getAllQuestionIds(exam).length,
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
    if (typeof awarded !== 'number' || Number.isNaN(awarded) || awarded < 0) {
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

  if (totalAwarded > question.marks) {
    throw new Error(
      `Total awarded marks (${totalAwarded}) exceed question marks (${question.marks}).`
    );
  }

  return totalAwarded;
}

export function evaluateSubmissionAgainstExam(
  sub: ExamSubmission,
  exam: Exam,
  questionLookup: Map<string, Question>
) {
  const allQIds = getAllQuestionIds(exam);
  const canonicalQuestions: Question[] = [];
  for (const qId of allQIds) {
    const q = questionLookup.get(qId);
    if (q) canonicalQuestions.push(q);
  }

  return evaluateSubmission(canonicalQuestions, Object.values(sub.answers || {}), {
    submissionId: sub.id,
    examId: exam.id,
    studentName: sub.studentName,
    studentEmail: sub.studentEmail,
    studentId: sub.studentId,
    studentReference: sub.studentReference,
    passingPercentage: exam.passingPercentage,
    practicalGrades: sub.practicalGrades,
    sections: exam.sections,
  });
}

export function buildSubmissionListSummary(sub: ExamSubmission): SubmissionListSummary {
  return {
    id: sub.id,
    examId: sub.examId,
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
      auditSummary = {
        sectionSummaries: fullReport.sectionSummaries || [],
        practicalQuestions,
        objectiveQuestionCount: results.length - practicalQuestions.length,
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
