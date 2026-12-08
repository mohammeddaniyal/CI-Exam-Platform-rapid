import type { Question } from '@/types/question';
import type { Exam, ExamSection } from '@/types/exam';
import {
  DEFAULT_FOCUS_MODE_CONFIG,
  DEFAULT_HEARTBEAT_INTERVAL_SECONDS,
  DEFAULT_STALE_THRESHOLD_SECONDS,
} from '@/lib/session/session-engine';

export const BBA_LEGACY_EXAM_ID = 'exam-bba-ai-digital-skills';
export const BBA_EXAM_ID = 'exam-bba-ai-digital-skills-v2';
export const BBA_EXAM_TITLE = 'BBA AI and Digital Skills Internship Assessment';
export const BBA_EXAM_DESCRIPTION =
  'Assessment based on the 15-day AI and Digital Skills Internship.';
export const BBA_EXAM_INSTRUCTIONS = [
  'Read each question carefully before answering.',
  'Attempt all objective and descriptive questions.',
  'Section 9 contains five focused descriptive questions (6 marks each, 30 marks total) evaluated by the instructor.',
  'Use simple language and practical business examples in your written answers.',
].join(' ');

export const BBA_EXAM_DURATION_MINUTES = 75;
export const BBA_EXAM_TOTAL_MARKS = 100;
export const BBA_EXAM_PASSING_PERCENTAGE = 40;
export const BBA_EXAM_PASSING_MARKS = 40;
export const BBA_LEGACY_EXAM_TOTAL_MARKS = 90;

/**
 * Original 90-mark question weights preserved for historical evaluations (legacy Q41 & pre-100 submissions).
 */
export const HISTORICAL_BBA_90_QUESTION_MARKS: Readonly<Record<string, number>> = {
  'BBA-001': 2, 'BBA-002': 2, 'BBA-003': 2, 'BBA-004': 2, 'BBA-005': 2,
  'BBA-006': 2, 'BBA-007': 1, 'BBA-008': 2, 'BBA-009': 2, 'BBA-010': 1, 'BBA-011': 2,
  'BBA-012': 2, 'BBA-013': 1, 'BBA-014': 1, 'BBA-015': 2, 'BBA-016': 1, 'BBA-017': 1,
  'BBA-018': 2, 'BBA-019': 2, 'BBA-020': 2, 'BBA-021': 1, 'BBA-022': 2, 'BBA-023': 1, 'BBA-024': 1, 'BBA-025': 1,
  'BBA-026': 2, 'BBA-027': 1, 'BBA-028': 1, 'BBA-029': 2, 'BBA-030': 2,
  'BBA-031': 1, 'BBA-032': 1, 'BBA-033': 1, 'BBA-034': 1, 'BBA-035': 1,
  'BBA-036': 1, 'BBA-037': 2, 'BBA-038': 1,
  'BBA-039': 2, 'BBA-040': 1,
  'BBA-D41': 5, 'BBA-D42': 5, 'BBA-D43': 5, 'BBA-D44': 5, 'BBA-D45': 10,
  'BBA-041': 30,
};

export interface BbaExamSectionSpec {
  id: string;
  title: string;
  description: string;
  instructions?: string;
  order: number;
  marks: number;
  questionIds: string[];
}

export const BBA_EXAM_SECTIONS: BbaExamSectionSpec[] = [
  {
    id: 'BBA-SEC-01',
    title: 'AI Fundamentals',
    description: 'Questions covering ai fundamentals.',
    order: 1,
    questionIds: ['BBA-001', 'BBA-002', 'BBA-003', 'BBA-004', 'BBA-005'],
    marks: 10,
  },
  {
    id: 'BBA-SEC-02',
    title: 'Prompt Engineering',
    description: 'Questions covering prompt engineering.',
    order: 2,
    questionIds: ['BBA-006', 'BBA-007', 'BBA-008', 'BBA-009', 'BBA-010', 'BBA-011'],
    marks: 11,
  },
  {
    id: 'BBA-SEC-03',
    title: 'AI in Business',
    description: 'Questions covering ai in business.',
    order: 3,
    questionIds: ['BBA-012', 'BBA-013', 'BBA-014', 'BBA-015', 'BBA-016', 'BBA-017'],
    marks: 10,
  },
  {
    id: 'BBA-SEC-04',
    title: 'Excel / Google Sheets and AI in Business Decision-Making',
    description: 'Questions covering excel / google sheets and business decisions.',
    order: 4,
    questionIds: [
      'BBA-018',
      'BBA-019',
      'BBA-020',
      'BBA-021',
      'BBA-022',
      'BBA-023',
      'BBA-024',
      'BBA-025',
    ],
    marks: 14,
  },
  {
    id: 'BBA-SEC-05',
    title: 'AI for Office Productivity',
    description: 'Questions covering ai for office productivity.',
    order: 5,
    questionIds: ['BBA-026', 'BBA-027', 'BBA-028', 'BBA-029', 'BBA-030'],
    marks: 9,
  },
  {
    id: 'BBA-SEC-06',
    title: 'AI for Business Planning and Promotion',
    description: 'Questions covering ai for business planning and promotion.',
    order: 6,
    questionIds: ['BBA-031', 'BBA-032', 'BBA-033', 'BBA-034', 'BBA-035'],
    marks: 7,
  },
  {
    id: 'BBA-SEC-07',
    title: 'AI for Business Presentations',
    description: 'Questions covering ai for business presentations.',
    order: 7,
    questionIds: ['BBA-036', 'BBA-037', 'BBA-038'],
    marks: 5,
  },
  {
    id: 'BBA-SEC-08',
    title: 'Practical AI Toolkit and Quick Reference',
    description: 'Questions covering practical ai toolkit and quick reference.',
    order: 8,
    questionIds: ['BBA-039', 'BBA-040'],
    marks: 4,
  },
  {
    id: 'BBA-SEC-09',
    title: 'Business Challenge: Applied AI & Digital Toolkit',
    description: 'Five focused descriptive questions applying internship concepts to business work.',
    instructions:
      'Answer each descriptive question clearly in your own words using practical business examples.',
    order: 9,
    questionIds: ['BBA-D41', 'BBA-D42', 'BBA-D43', 'BBA-D44', 'BBA-D45'],
    marks: 30,
  },
];

export const BBA_LEGACY_EXAM_SECTIONS: BbaExamSectionSpec[] = [
  { ...BBA_EXAM_SECTIONS[0], marks: 10 },
  { ...BBA_EXAM_SECTIONS[1], marks: 10 },
  { ...BBA_EXAM_SECTIONS[2], marks: 8 },
  { ...BBA_EXAM_SECTIONS[3], marks: 12 },
  { ...BBA_EXAM_SECTIONS[4], marks: 8 },
  { ...BBA_EXAM_SECTIONS[5], marks: 5 },
  { ...BBA_EXAM_SECTIONS[6], marks: 4 },
  { ...BBA_EXAM_SECTIONS[7], marks: 3 },
  {
    id: 'BBA-SEC-09',
    title: 'Business Challenge: Your Internship Learning Report',
    description: 'Questions covering internship learning report.',
    instructions:
      'Write a clear, practical report in your own words covering all five rubric areas.',
    order: 9,
    questionIds: ['BBA-041'],
    marks: 30,
  },
];

export const BBA_EXAM_QUESTION_IDS: string[] = BBA_EXAM_SECTIONS.flatMap((s) => s.questionIds);

export function hasBbaExamBlueprintMismatch(existing?: Exam): boolean {
  if (!existing) return true;
  const existingIds = existing.sections?.flatMap((s) => s.questionIds) ?? [];
  const hasMismatchedSelection =
    existingIds.length !== BBA_EXAM_QUESTION_IDS.length ||
    existingIds.some((id, idx) => id !== BBA_EXAM_QUESTION_IDS[idx]);
  const hasMismatchedSectionMarks =
    existing.sections.length !== BBA_EXAM_SECTIONS.length ||
    BBA_EXAM_SECTIONS.some((spec, idx) => existing.sections[idx]?.marks !== spec.marks);

  return (
    hasMismatchedSelection ||
    hasMismatchedSectionMarks ||
    existing.totalMarks !== BBA_EXAM_TOTAL_MARKS ||
    existing.passingPercentage !== BBA_EXAM_PASSING_PERCENTAGE ||
    !Number.isFinite(existing.durationMinutes) ||
    existing.durationMinutes <= 0
  );
}

export function buildBbaExamDefinition(
  questionMap: Map<string, Question>,
  existingExam?: Exam
): Exam {
  return buildBbaExamWithSpecs(
    BBA_EXAM_ID,
    BBA_EXAM_SECTIONS,
    questionMap,
    existingExam,
    'published'
  );
}

export function buildLegacyBbaExamDefinition(
  questionMap: Map<string, Question>,
  existingExam?: Exam
): Exam {
  return buildBbaExamWithSpecs(
    BBA_LEGACY_EXAM_ID,
    BBA_LEGACY_EXAM_SECTIONS,
    questionMap,
    existingExam,
    'closed',
    HISTORICAL_BBA_90_QUESTION_MARKS
  );
}

function buildBbaExamWithSpecs(
  examId: string,
  sectionSpecs: BbaExamSectionSpec[],
  questionMap: Map<string, Question>,
  existingExam: Exam | undefined,
  defaultStatus: 'published' | 'closed',
  markOverrides?: Readonly<Record<string, number>>
): Exam {
  const sections: ExamSection[] = sectionSpecs.map((spec) => {
    const questionIds = spec.questionIds.filter((id) => questionMap.has(id));
    const marks = questionIds.reduce(
      (sum, qId) => sum + (markOverrides?.[qId] ?? questionMap.get(qId)?.marks ?? 0),
      0
    );
    return {
      id: spec.id,
      title: spec.title,
      description: spec.description,
      ...(spec.instructions ? { instructions: spec.instructions } : {}),
      questionIds,
      order: spec.order,
      marks,
    };
  });

  const allQuestionIds = sections.flatMap((s) => s.questionIds);
  const totalMarks = allQuestionIds.reduce(
    (sum, qId) => sum + (markOverrides?.[qId] ?? questionMap.get(qId)?.marks ?? 0),
    0
  );
  const nowIso = new Date().toISOString();

  return {
    id: examId,
    title: BBA_EXAM_TITLE,
    description: BBA_EXAM_DESCRIPTION,
    instructions: BBA_EXAM_INSTRUCTIONS,
    durationMinutes: existingExam?.durationMinutes ?? BBA_EXAM_DURATION_MINUTES,
    passingPercentage: BBA_EXAM_PASSING_PERCENTAGE,
    allowPartialCredit: false,
    status: defaultStatus === 'closed' ? 'closed' : existingExam?.status ?? defaultStatus,
    sections,
    questionIds: allQuestionIds,
    totalMarks,
    createdAt: existingExam?.createdAt ?? nowIso,
    updatedAt: nowIso,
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
    staleThresholdSeconds:
      existingExam?.staleThresholdSeconds ?? DEFAULT_STALE_THRESHOLD_SECONDS,
    focusMode: existingExam?.focusMode ?? { ...DEFAULT_FOCUS_MODE_CONFIG },
  };
}
