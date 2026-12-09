import crypto from 'crypto';
import type { Question } from '@/types/question';
import type { Exam, ExamSection } from '@/types/exam';
import {
  DEFAULT_FOCUS_MODE_CONFIG,
  DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
  DEFAULT_STALE_THRESHOLD_SECONDS,
} from '@/lib/session/session-engine';
import { ALL_BCA_QUESTIONS, BCA_VALIDATED_BANK } from './bca-questions';

export const BCA_EXAM_ID = 'exam-bca-internship-final-v1';
export const BCA_EXAM_TITLE = BCA_VALIDATED_BANK.title;
export const BCA_EXAM_DESCRIPTION =
  '15-Day Internship Final Examination covering AI & Prompt Engineering, HTML, CSS, and C Programming.';
export const BCA_EXAM_INSTRUCTIONS = [
  'Read each question carefully before answering.',
  'Section A contains 40 randomized objective MCQs selected across AI, HTML, CSS, and C Programming (2 marks each, 80 marks total).',
  'Section B contains 4 practical tasks across HTML, HTML + CSS, and C Programming (5 marks each, 20 marks total) with partial rubric grading.',
  'No negative marking applies. Complete both sections within 90 minutes.',
].join(' ');

export const BCA_EXAM_DURATION_MINUTES = BCA_VALIDATED_BANK.durationMinutes; // 90
export const BCA_EXAM_TOTAL_MARKS = BCA_VALIDATED_BANK.totalMarks; // 100
export const BCA_EXAM_PASSING_PERCENTAGE = 40;
export const BCA_EXAM_PASSING_MARKS = 40;

export const BCA_MCQ_SECTION_ID = 'BCA-SEC-A';
export const BCA_PRACTICAL_SECTION_ID = 'BCA-SEC-B';
export const BCA_DOMAIN_QUOTAS = { ...BCA_VALIDATED_BANK.domainQuotas };
export const BCA_SELECTED_MCQ_COUNT = BCA_VALIDATED_BANK.mcqCount; // 40
export const BCA_SELECTED_PRACTICAL_COUNT = BCA_VALIDATED_BANK.practicalCount; // 4
export const BCA_EFFECTIVE_QUESTION_COUNT = BCA_SELECTED_MCQ_COUNT + BCA_SELECTED_PRACTICAL_COUNT; // 44

function cryptoShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Selects the fixed per-domain MCQ quotas (8 AI, 11 HTML, 9 CSS, 12 C = 40 total)
 * without duplicates using cryptographic randomness within each domain bucket.
 */
export function selectStratifiedBcaMcqIds(
  poolIds: string[],
  questionLookup: Map<string, Question>,
  quotas: Readonly<Record<'ai' | 'html' | 'css' | 'c', number>> = BCA_DOMAIN_QUOTAS
): string[] {
  const buckets: Record<'ai' | 'html' | 'css' | 'c', string[]> = {
    ai: [],
    html: [],
    css: [],
    c: [],
  };

  const seenPoolIds = new Set<string>();
  for (const qId of poolIds) {
    if (seenPoolIds.has(qId)) continue;
    seenPoolIds.add(qId);
    const q = questionLookup.get(qId);
    if (!q || q.type !== 'single-choice') continue;
    if (q.domain === 'ai' || q.domain === 'html' || q.domain === 'css' || q.domain === 'c') {
      buckets[q.domain].push(q.id);
    }
  }

  const chosenIds: string[] = [];
  for (const domain of ['ai', 'html', 'css', 'c'] as const) {
    const required = quotas[domain];
    const available = buckets[domain];
    if (available.length < required) {
      throw new Error(
        `BCA domain pool "${domain}" is insufficient (${available.length} available, ${required} required).`
      );
    }
    const picked = cryptoShuffle(available).slice(0, required);
    chosenIds.push(...picked);
  }

  return cryptoShuffle(chosenIds);
}

export function buildBcaExamSections(
  questions: readonly Question[] = ALL_BCA_QUESTIONS
): ExamSection[] {
  const mcqPoolIds = questions.filter((q) => q.type === 'single-choice').map((q) => q.id);
  const practicalIds = questions.filter((q) => q.type === 'practical').map((q) => q.id);

  return [
    {
      id: BCA_MCQ_SECTION_ID,
      title: 'Section A — Objective MCQs',
      description:
        '40 randomly selected MCQs preserving subject quotas: AI (8), HTML (11), CSS (9), C Programming (12).',
      instructions: 'Each MCQ carries 2 marks. There is no negative marking.',
      order: 1,
      questionIds: mcqPoolIds,
      marks: BCA_VALIDATED_BANK.mcqTotalMarks,
    },
    {
      id: BCA_PRACTICAL_SECTION_ID,
      title: 'Section B — Practical Coding Tasks',
      description: '4 hands-on tasks across HTML, HTML + CSS, and C Programming (5 marks each).',
      instructions:
        'Complete each task cleanly using the provided starter template. Partial marks are awarded against the rubric.',
      order: 2,
      questionIds: practicalIds,
      marks: BCA_VALIDATED_BANK.practicalTotalMarks,
    },
  ];
}

export function isBcaStratifiedExam(exam: Pick<Exam, 'id'>): boolean {
  return exam.id === BCA_EXAM_ID;
}

export function getEffectiveSectionQuestionCount(
  exam: Pick<Exam, 'id'>,
  section: Pick<ExamSection, 'id' | 'questionIds'>
): number {
  if (exam.id === BCA_EXAM_ID && section.id === BCA_MCQ_SECTION_ID) {
    return BCA_SELECTED_MCQ_COUNT;
  }
  return section.questionIds.length;
}

export function getEffectiveExamQuestionCount(
  exam: Pick<Exam, 'id' | 'sections' | 'questionIds'>
): number {
  if (exam.id === BCA_EXAM_ID) {
    return BCA_EFFECTIVE_QUESTION_COUNT;
  }
  if (exam.sections && exam.sections.length > 0) {
    return exam.sections.reduce((sum, s) => sum + s.questionIds.length, 0);
  }
  return exam.questionIds?.length ?? 0;
}

export function buildBcaExamDefinition(
  questionLookup: Map<string, Question>,
  existingExam?: Exam,
  options: { sections?: ExamSection[]; allowCustomQuestions?: boolean } = {}
): Exam {
  const nowIso = existingExam?.createdAt || BCA_VALIDATED_BANK.allQuestions[0]?.createdAt || new Date().toISOString();
  const bcaQuestions = options.allowCustomQuestions
    ? Array.from(questionLookup.values()).filter((q) => q.id.startsWith('BCA-'))
    : ALL_BCA_QUESTIONS;
  const sections = options.sections ?? buildBcaExamSections(bcaQuestions);

  return {
    id: BCA_EXAM_ID,
    title: existingExam?.title || BCA_EXAM_TITLE,
    description: existingExam?.description || BCA_EXAM_DESCRIPTION,
    instructions: existingExam?.instructions || BCA_EXAM_INSTRUCTIONS,
    durationMinutes: existingExam?.durationMinutes ?? BCA_EXAM_DURATION_MINUTES,
    passingPercentage: BCA_EXAM_PASSING_PERCENTAGE,
    allowPartialCredit: true,
    status: existingExam?.status === 'closed' ? 'closed' : 'published',
    sections,
    questionIds: sections.flatMap((s) => s.questionIds),
    totalMarks: BCA_EXAM_TOTAL_MARKS,
    createdAt: existingExam?.createdAt ?? nowIso,
    updatedAt: new Date().toISOString(),
    publishedAt: existingExam?.publishedAt ?? nowIso,
    closedAt: existingExam?.closedAt,
    accessEnabled: existingExam?.accessEnabled ?? true,
    startsAt: existingExam?.startsAt,
    endsAt: existingExam?.endsAt,
    isPaused: existingExam?.isPaused ?? false,
    pausedAt: existingExam?.pausedAt,
    totalPausedMs: existingExam?.totalPausedMs ?? 0,
    pausePolicy: existingExam?.pausePolicy ?? 'freeze_timer',
    globalExtensionMinutes: existingExam?.globalExtensionMinutes ?? 0,
    heartbeatIntervalSeconds:
      existingExam?.heartbeatIntervalSeconds ?? DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
    staleThresholdSeconds: existingExam?.staleThresholdSeconds ?? DEFAULT_STALE_THRESHOLD_SECONDS,
    focusMode: existingExam?.focusMode ?? { ...DEFAULT_FOCUS_MODE_CONFIG },
  };
}

export function hasBcaExamBlueprintMismatch(
  existing?: Exam,
  expectedQuestions: readonly Question[] = ALL_BCA_QUESTIONS
): boolean {
  if (!existing) return true;
  if (
    existing.durationMinutes !== BCA_EXAM_DURATION_MINUTES ||
    existing.totalMarks !== BCA_EXAM_TOTAL_MARKS ||
    (existing.passingPercentage ?? 0) !== BCA_EXAM_PASSING_PERCENTAGE ||
    existing.allowPartialCredit !== true
  ) {
    return true;
  }

  const expectedSections = buildBcaExamSections(expectedQuestions);
  if (!existing.sections || existing.sections.length !== expectedSections.length) {
    return true;
  }

  for (let i = 0; i < expectedSections.length; i++) {
    const exp = expectedSections[i];
    const act = existing.sections[i];
    const actSet = new Set(act.questionIds);
    if (
      act.id !== exp.id ||
      (act.marks ?? 0) !== (exp.marks ?? 0) ||
      exp.questionIds.some((qId) => !actSet.has(qId))
    ) {
      return true;
    }
  }

  return false;
}
