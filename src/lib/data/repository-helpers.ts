import crypto from 'crypto';
import { Question, QuestionEvaluationResult } from '@/types/question';
import {
  Exam,
  ExamBuilderQuestionSummary,
  ExamFocusModeConfig,
  ExamSection,
  ExamSubmission,
  InstructorSubmissionAuditSummary,
  InstructorSubmissionExamMeta,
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
