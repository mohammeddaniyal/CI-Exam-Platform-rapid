import type { Question, QuestionType } from '@/types/question';

/**
 * Authoritative 60-Minute / 100-Mark Examination Blueprint & Question Selection
 *
 * Complete Examination (`exam-html-css-foundations`):
 * - Objective Sections (Sections 1–6): 30 questions | 70 marks | ~35 minutes total
 *   (~31.4 min realistic beginner active solving + ~3.6 min transition & review buffer)
 * - Practical Section (Section 7): 5 concept-based coding challenges | 30 marks | ~25 minutes total
 * - Grand Total: 35 active questions | 100 marks | 60 minutes
 *
 * All 59 curated questions reside in `SAMPLE_QUESTIONS` (status: 'approved') so
 * excluded/replaced items stay intact for backward compatibility and custom instructor quizzes.
 */

export const ACTIVE_EXAM_DURATION_MINUTES = 60;
export const OBJECTIVE_TARGET_TIME_MINUTES = 35;
export const PRACTICAL_TARGET_TIME_MINUTES = 25;
export const PRACTICAL_RESERVED_TIME_MINUTES = PRACTICAL_TARGET_TIME_MINUTES;
export const OBJECTIVE_TARGET_MARKS = 70;
export const PRACTICAL_TARGET_MARKS = 30;
export const ACTIVE_EXAM_TOTAL_MARKS = OBJECTIVE_TARGET_MARKS + PRACTICAL_TARGET_MARKS;
export const PLANNED_PRACTICAL_CHALLENGES_COUNT = 5;

export interface ActiveExamSectionSpec {
  id: string;
  title: string;
  description: string;
  instructions: string;
  order: number;
  isPractical: boolean;
  /** Target total section time in minutes (active solving + brief navigation/check buffer) */
  estimatedMinutes: number;
  /** Ordered question IDs selected for the active examination */
  questionIds: string[];
}

export interface UnusedBankQuestionRecord {
  id: string;
  sectionId: string;
  type: QuestionType;
  marks: number;
  reason: string;
  underrepresentedNote?: string;
}

/**
 * Realistic beginner completion time estimates (in seconds) for each retained
 * objective question. Accounts for stem reading, code/option analysis, arithmetic,
 * UI interactions (ordering/matching dropdowns), and syntax entry.
 */
export const RETAINED_OBJECTIVE_TIME_SECONDS: Record<string, number> = {
  // Section 1: HTML Fundamentals (5 Qs | 10 Marks | 315s = 5.25 min active -> ~6.0 min paced)
  'HTML-D00-S08-001': 60,
  'HTML-D01-S02-001': 45,
  'HTML-D01-S08-001': 60,
  'HTML-D01-S10-001': 90,
  'HTML-D02-S03-001': 60,

  // Section 2: HTML Semantics & Forms (4 Qs | 11 Marks | 270s = 4.50 min active -> ~5.0 min paced)
  'HTML-D03-S01-001': 90,
  'HTML-D03-S08-001': 45,
  'HTML-D04-S02-001': 75,
  'HTML-D04-S09-001': 60,

  // Section 3: CSS Foundations & Selectors (4 Qs | 10 Marks | 240s = 4.00 min active -> ~4.5 min paced)
  'CSS-D05-S01-001': 60,
  'CSS-D05-S02-001': 75,
  'CSS-D05-S03-001': 45,
  'CSS-D05-R05-001': 60,

  // Section 4: Box Model & Display Mechanics (5 Qs | 13 Marks | 330s = 5.50 min active -> ~6.25 min paced)
  'CSS-D06-S01-001': 75,
  'CSS-D06-S03-001': 50,
  'CSS-D06-S03-002': 60,
  'CSS-D07-S04-001': 70,
  'CSS-D07-S05-001': 75,

  // Section 5: CSS Layout Systems (Cascade, Flex & Grid) (6 Qs | 13 Marks | 355s = 5.92 min active -> ~6.5 min paced)
  'CSS-D08-S05-001': 60,
  'CSS-D08-S08-001': 60,
  'CSS-D09-S04-001': 50,
  'CSS-D09-S04-002': 65,
  'CSS-D12-S01-001': 75,
  'CSS-D12-S04-001': 45,

  // Section 6: Positioning, Pseudo-Classes & Modern CSS (6 Qs | 13 Marks | 375s = 6.25 min active -> ~6.75 min paced)
  'CSS-D10-S02-001': 60,
  'CSS-D10-S04-001': 75,
  'CSS-D11-S04-001': 70,
  'CSS-D13-S02-001': 50,
  'CSS-D14-S02-001': 60,
  'CSS-D15-S02-001': 60,
};

/**
 * Realistic beginner completion time estimates (in seconds) for each of the
 * 5 concept-based practical coding challenges (1,500s = 25.0 min total).
 */
export const RETAINED_PRACTICAL_TIME_SECONDS: Record<string, number> = {
  'HTML-D02-S04-001': 240, // 4 min — Unordered resource links list (5 marks)
  'HTML-D04-S02-002': 300, // 5 min — Accessible newsletter email field + submit (6 marks)
  'CSS-D06-S03-003': 300,  // 5 min — Notice card Box Model + rounded corners (6 marks)
  'CSS-D09-S04-003': 300,  // 5 min — Centering buttons with Flexbox & gap (6 marks)
  'CSS-D12-S02-002': 360,  // 6 min — Two-column Grid layout (2fr 1fr + gap) (7 marks)
};

/**
 * Active section configuration for `exam-html-css-foundations` (100 Marks | 60 Minutes).
 */
export const ACTIVE_EXAM_SECTIONS: ActiveExamSectionSpec[] = [
  {
    id: 'sec-1',
    title: 'Section 1: HTML Fundamentals',
    description: 'Doctype declarations, heading hierarchies, document skeleton sequence, tag nesting, and image attributes.',
    instructions: 'Answer all HTML foundation questions carefully. You may navigate freely across sections.',
    order: 1,
    isPractical: false,
    estimatedMinutes: 6.0,
    questionIds: [
      'HTML-D00-S08-001',
      'HTML-D01-S02-001',
      'HTML-D01-S08-001',
      'HTML-D01-S10-001',
      'HTML-D02-S03-001',
    ],
  },
  {
    id: 'sec-2',
    title: 'Section 2: HTML Semantics & Forms',
    description: 'Semantic landmarks, link vs button distinction, label binding, and fieldset captions.',
    instructions: 'Inspect the markup snippets and match semantic roles accurately.',
    order: 2,
    isPractical: false,
    estimatedMinutes: 5.0,
    questionIds: [
      'HTML-D03-S01-001',
      'HTML-D03-S08-001',
      'HTML-D04-S02-001',
      'HTML-D04-S09-001',
    ],
  },
  {
    id: 'sec-3',
    title: 'Section 3: CSS Foundations & Selectors',
    description: 'CSS declaration syntax, stylesheet integration methods, class vs ID selectors, and text alignment.',
    instructions: 'Choose the most accurate CSS rule and selector behavior.',
    order: 3,
    isPractical: false,
    estimatedMinutes: 4.5,
    questionIds: [
      'CSS-D05-S01-001',
      'CSS-D05-S02-001',
      'CSS-D05-S03-001',
      'CSS-D05-R05-001',
    ],
  },
  {
    id: 'sec-4',
    title: 'Section 4: Box Model & Display Mechanics',
    description: 'Box model layers, border-radius circles, clockwise shorthand spacing, and block vs inline flow mechanics.',
    instructions: 'Analyze box dimensions, shorthand ordering, and element display behaviors.',
    order: 4,
    isPractical: false,
    estimatedMinutes: 6.25,
    questionIds: [
      'CSS-D06-S01-001',
      'CSS-D06-S03-001',
      'CSS-D06-S03-002',
      'CSS-D07-S04-001',
      'CSS-D07-S05-001',
    ],
  },
  {
    id: 'sec-5',
    title: 'Section 5: CSS Layout Systems (Flex & Grid)',
    description: 'Cascade specificity, inheritance, Flexbox main/cross axis alignment, and CSS Grid fractional sizing.',
    instructions: 'Trace specificity conflicts, Flexbox axis rotation, and CSS Grid fractional calculations.',
    order: 5,
    isPractical: false,
    estimatedMinutes: 6.5,
    questionIds: [
      'CSS-D08-S05-001',
      'CSS-D08-S08-001',
      'CSS-D09-S04-001',
      'CSS-D09-S04-002',
      'CSS-D12-S01-001',
      'CSS-D12-S04-001',
    ],
  },
  {
    id: 'sec-6',
    title: 'Section 6: Positioning, Pseudo-Classes & Modern Features',
    description: 'Relative and absolute positioning, structural pseudo-classes, media queries, transitions, and CSS variables.',
    instructions: 'Evaluate layout flow, positioning ancestors, media breakpoints, transitions, and custom properties.',
    order: 6,
    isPractical: false,
    estimatedMinutes: 6.75,
    questionIds: [
      'CSS-D10-S02-001',
      'CSS-D10-S04-001',
      'CSS-D11-S04-001',
      'CSS-D13-S02-001',
      'CSS-D14-S02-001',
      'CSS-D15-S02-001',
    ],
  },
  {
    id: 'sec-7',
    title: 'Section 7: Practical Coding Challenges',
    description: 'Five beginner-friendly concept-based HTML & CSS coding tasks (30 marks, ~25 minutes).',
    instructions: 'Follow the exact steps in each challenge, edit only the indicated HTML or CSS tab, and check your result in Browser Preview.',
    order: 7,
    isPractical: true,
    estimatedMinutes: 25.0,
    questionIds: [
      'HTML-D02-S04-001',
      'HTML-D04-S02-002',
      'CSS-D06-S03-003',
      'CSS-D09-S04-003',
      'CSS-D12-S02-002',
    ],
  },
];

export const ACTIVE_OBJECTIVE_QUESTION_IDS: string[] = ACTIVE_EXAM_SECTIONS
  .filter(s => !s.isPractical)
  .flatMap(s => s.questionIds);

export const ACTIVE_PRACTICAL_QUESTION_IDS: string[] = ACTIVE_EXAM_SECTIONS
  .filter(s => s.isPractical)
  .flatMap(s => s.questionIds);

export const ACTIVE_EXAM_QUESTION_IDS: string[] = ACTIVE_EXAM_SECTIONS.flatMap(s => s.questionIds);

export const ACTIVE_EXAM_QUESTION_SET = new Set<string>(ACTIVE_EXAM_QUESTION_IDS);

/**
 * Legacy practical challenges rejected/replaced during the beginner practical redesign.
 * Retained in `SAMPLE_QUESTIONS` so existing automated regression tests on legacy IDs remain valid.
 */
export const REPLACED_LEGACY_PRACTICAL_ITEMS: UnusedBankQuestionRecord[] = [
  {
    id: 'HTML-D04-S01-001',
    sectionId: 'sec-7',
    type: 'practical',
    marks: 5,
    reason: 'Too large / multi-control form from scratch; replaced by focused single-field accessible email + submit challenge (HTML-D04-S02-002).',
  },
  {
    id: 'CSS-D12-S02-001',
    sectionId: 'sec-7',
    type: 'practical',
    marks: 5,
    reason: 'Lacked starter HTML markup in workspace; upgraded cleanly to dual-tab Main & Sidebar Grid challenge (CSS-D12-S02-002).',
  },
  {
    id: 'CSS-D09-S01-001',
    sectionId: 'sec-7',
    type: 'practical',
    marks: 5,
    reason: 'Violated beginner scope ("build a complete navbar" mixing nested flex containers); replaced by focused Flexbox centering challenge (CSS-D09-S04-003).',
  },
];

export const REPLACED_LEGACY_PRACTICAL_IDS: string[] = REPLACED_LEGACY_PRACTICAL_ITEMS.map(item => item.id);
export const REPLACED_LEGACY_PRACTICAL_SET = new Set<string>(REPLACED_LEGACY_PRACTICAL_IDS);

/**
 * Reusable question-bank items intentionally excluded from the streamlined
 * 35-minute objective exam. Preserved in `SAMPLE_QUESTIONS` with `status: 'approved'`
 * for custom instructor quizzes, practice sets, and future exam rotations.
 */
export const UNUSED_QUESTION_BANK_ITEMS: UnusedBankQuestionRecord[] = [
  {
    id: 'HTML-D00-S13-001',
    sectionId: 'sec-1',
    type: 'matching',
    marks: 3,
    reason: 'Too easy / introductory Day 0 vocabulary matching with disproportionate 3-mark weighting.',
    underrepresentedNote: 'Explicit HTML vs CSS vs Browser role definitions rely on applied questions throughout the paper.',
  },
  {
    id: 'HTML-D02-S01-001',
    sectionId: 'sec-1',
    type: 'code-completion',
    marks: 1,
    reason: 'Easy attribute recall (href); href is now tested directly in Practical Challenge 1 (HTML-D02-S04-001).',
    underrepresentedNote: 'Relative URL file path resolution (day-02.md §2) relies on linking index/css pages practically.',
  },
  {
    id: 'HTML-D02-S05-001',
    sectionId: 'sec-1',
    type: 'predict-output',
    marks: 1,
    reason: 'Too easy (ordered numbers vs unordered bullets); <ul>/<li> list creation is now tested directly in Practical Challenge 1 (HTML-D02-S04-001).',
  },
  {
    id: 'HTML-D03-S07-001',
    sectionId: 'sec-2',
    type: 'single-choice',
    marks: 1,
    reason: 'Prompt references <article> which is not taught in day-03.md; Day 3 core landmarks are tested by HTML-D03-S01-001.',
    underrepresentedNote: 'Generic <div> vs <section> container guidance (day-03.md §5, §7) is underrepresented objectively.',
  },
  {
    id: 'HTML-D04-S04-001',
    sectionId: 'sec-2',
    type: 'single-choice',
    marks: 1,
    reason: 'Repetitive with HTML-D04-S02-001 which diagnoses label for / input id vs name directly in markup.',
    underrepresentedNote: 'HTTP submission role of the input name attribute (day-04.md §4) is not tested separately.',
  },
  {
    id: 'HTML-D04-S05-001',
    sectionId: 'sec-2',
    type: 'multi-select',
    marks: 2,
    reason: 'Weak obvious-fake distractor (must-fill="true"); placeholder & required are directly assessed in Practical Challenge 2 (HTML-D04-S02-002).',
  },
  {
    id: 'HTML-D04-S06-001',
    sectionId: 'sec-2',
    type: 'find-error',
    marks: 1,
    reason: 'Explanation misquotes day-04.md §6 ("not self-closing" quote is absent from lesson notes); minor syntax nitpick.',
    underrepresentedNote: 'Multiline <textarea> control (day-04.md §6) is omitted.',
  },
  {
    id: 'CSS-D05-S04-001',
    sectionId: 'sec-3',
    type: 'code-completion',
    marks: 1,
    reason: '100% redundant with CSS-D05-S02-001 which explicitly shows <link rel="stylesheet" href="style.css">.',
  },
  {
    id: 'CSS-D05-S04-002',
    sectionId: 'sec-3',
    type: 'predict-output',
    marks: 1,
    reason: 'Uses untaught hex code #0F172A, testing hex color lookup rather than beginner CSS fundamentals.',
  },
  {
    id: 'CSS-D05-R01-001',
    sectionId: 'sec-3',
    type: 'single-choice',
    marks: 1,
    reason: 'Sourced from independent reference lookup file (day-05-css-reference.md) rather than mandatory memorized class material.',
    underrepresentedNote: 'font-family fallback mechanism is underrepresented directly (though Day 5 reference concepts like padding shorthand and border-radius are tested).',
  },
  {
    id: 'CSS-D06-S05-001',
    sectionId: 'sec-4',
    type: 'single-choice',
    marks: 1,
    reason: 'Answer ("space inside between content and border") is directly spelled out in CSS-D06-S01-001 option labels; padding vs margin is directly tested in Practical Challenge 3.',
  },
  {
    id: 'CSS-D06-S02-001',
    sectionId: 'sec-4',
    type: 'code-completion',
    marks: 2,
    reason: 'Low-value single keyword recall ("solid"); border shorthand is now directly tested in Practical Challenge 3 (CSS-D06-S03-003).',
  },
  {
    id: 'CSS-D07-S06-001',
    sectionId: 'sec-4',
    type: 'single-choice',
    marks: 1,
    reason: 'Confusing framing contrasting horizontal cards with vertical <br> tags and weak distractors.',
    underrepresentedNote: 'display: inline-block and <br> layout anti-pattern (day-07.md §6, §8) are omitted.',
  },
  {
    id: 'CSS-D08-S03-001',
    sectionId: 'sec-5',
    type: 'predict-output',
    marks: 1,
    reason: 'Too easy ("second p rule overrides first p rule") while CSS-D08-S05-001 assesses deeper specificity resolution.',
    underrepresentedNote: 'Equal-specificity source order tie-breaker (day-08.md §3) is omitted.',
  },
  {
    id: 'CSS-D08-S04-001',
    sectionId: 'sec-5',
    type: 'ordering',
    marks: 2,
    reason: 'Redundant with applied conflict tracing in CSS-D08-S05-001; ordering UI adds ~1.5 min time overhead.',
    underrepresentedNote: 'Inline style vs #ID specificity comparison (day-05.md §6, day-08.md §4) is less explicit.',
  },
  {
    id: 'CSS-D09-S02-001',
    sectionId: 'sec-5',
    type: 'code-completion',
    marks: 1,
    reason: 'Too easy ("display: flex"); directly tested in Practical Challenge 4 (CSS-D09-S04-003).',
  },
  {
    id: 'CSS-D09-S05-001',
    sectionId: 'sec-5',
    type: 'matching',
    marks: 3,
    reason: 'Statement hints answer to CSS-D09-S04-001 ("main-axis"); align-items/justify-content/gap are directly tested in Practical Challenge 4.',
  },
  {
    id: 'CSS-D10-S01-001',
    sectionId: 'sec-6',
    type: 'predict-output',
    marks: 2,
    reason: 'Day 10 positioning was over-represented (4 items); reduced to high-value relative + absolute pair.',
    underrepresentedNote: 'Default position: static behavior is referenced as non-static in CSS-D10-S04-001 rather than tested separately.',
  },
  {
    id: 'CSS-D10-S05-001',
    sectionId: 'sec-6',
    type: 'predict-output',
    marks: 1,
    reason: 'Too easy (compares z-index: 10 vs z-index: 20 — trivial greater-number check).',
    underrepresentedNote: 'z-index stacking, fixed, and sticky positioning (day-10.md §2, §3, §5) are omitted in the reduced paper.',
  },
  {
    id: 'CSS-D11-S00-001',
    sectionId: 'sec-6',
    type: 'single-choice',
    marks: 1,
    reason: 'Trimmed to prevent Day 11 (1 short lesson) from holding 2 questions while keeping applied :nth-child trace (CSS-D11-S04-001).',
    underrepresentedNote: 'Interactive pseudo-classes (:hover, :active, :focus) and border vs outline (day-11.md) are underrepresented.',
  },
  {
    id: 'CSS-D15-S01-001',
    sectionId: 'sec-6',
    type: 'find-error',
    marks: 1,
    reason: 'Redundant with CSS-D15-S02-001 which already displays :root { --brand-color: ... } and tests var() retrieval.',
  },
];

export const UNUSED_BANK_QUESTION_IDS: string[] = UNUSED_QUESTION_BANK_ITEMS.map(item => item.id);
export const UNUSED_BANK_QUESTION_SET = new Set<string>(UNUSED_BANK_QUESTION_IDS);

export type QuestionBankUsageStatus =
  | 'active-objective'
  | 'active-practical'
  | 'unused-question-bank'
  | 'replaced-legacy-practical';

export function getQuestionBankUsageStatus(questionId: string): QuestionBankUsageStatus {
  if (ACTIVE_PRACTICAL_QUESTION_IDS.includes(questionId)) {
    return 'active-practical';
  }
  if (ACTIVE_OBJECTIVE_QUESTION_IDS.includes(questionId)) {
    return 'active-objective';
  }
  if (REPLACED_LEGACY_PRACTICAL_SET.has(questionId)) {
    return 'replaced-legacy-practical';
  }
  return 'unused-question-bank';
}

export function isQuestionInActiveExam(questionId: string): boolean {
  return ACTIVE_EXAM_QUESTION_SET.has(questionId);
}

/**
 * Computes active-exam vs reusable-bank totals directly from a loaded question list.
 */
export function summarizeExamBlueprint(questions: Question[]) {
  const qMap = new Map(questions.map(q => [q.id, q]));
  const activeObjectiveQuestions = ACTIVE_OBJECTIVE_QUESTION_IDS
    .map(id => qMap.get(id))
    .filter((q): q is Question => Boolean(q));
  const activePracticalQuestions = ACTIVE_PRACTICAL_QUESTION_IDS
    .map(id => qMap.get(id))
    .filter((q): q is Question => Boolean(q));
  const unusedBankQuestions = UNUSED_BANK_QUESTION_IDS
    .map(id => qMap.get(id))
    .filter((q): q is Question => Boolean(q));
  const replacedPracticalQuestions = REPLACED_LEGACY_PRACTICAL_IDS
    .map(id => qMap.get(id))
    .filter((q): q is Question => Boolean(q));

  const objectiveMarks = activeObjectiveQuestions.reduce((sum, q) => sum + q.marks, 0);
  const practicalMarks = activePracticalQuestions.reduce((sum, q) => sum + q.marks, 0);
  const activeSolvingSeconds = activeObjectiveQuestions.reduce(
    (sum, q) => sum + (RETAINED_OBJECTIVE_TIME_SECONDS[q.id] ?? q.timeEstimateSeconds ?? 60),
    0
  );
  const practicalSolvingSeconds = activePracticalQuestions.reduce(
    (sum, q) => sum + (RETAINED_PRACTICAL_TIME_SECONDS[q.id] ?? q.timeEstimateSeconds ?? 300),
    0
  );

  return {
    durationMinutes: ACTIVE_EXAM_DURATION_MINUTES,
    objectiveQuestionCount: activeObjectiveQuestions.length,
    practicalQuestionCount: activePracticalQuestions.length,
    unusedBankQuestionCount: unusedBankQuestions.length,
    replacedPracticalQuestionCount: replacedPracticalQuestions.length,
    objectiveMarks,
    practicalMarks,
    totalMarks: objectiveMarks + practicalMarks,
    activeSolvingSeconds,
    activeSolvingMinutes: Math.round((activeSolvingSeconds / 60) * 100) / 100,
    estimatedObjectiveMinutesWithBuffer: ACTIVE_EXAM_SECTIONS
      .filter(s => !s.isPractical)
      .reduce((sum, s) => sum + s.estimatedMinutes, 0),
    practicalSolvingSeconds,
    practicalSolvingMinutes: Math.round((practicalSolvingSeconds / 60) * 100) / 100,
    estimatedPracticalMinutes: ACTIVE_EXAM_SECTIONS
      .filter(s => s.isPractical)
      .reduce((sum, s) => sum + s.estimatedMinutes, 0),
  };
}
