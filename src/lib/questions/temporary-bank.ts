import fs from 'fs';
import path from 'path';
import type { Question, QuestionDifficulty, QuestionOption } from '@/types/question';
import type { Exam } from '@/types/exam';
import { DEFAULT_FOCUS_MODE_CONFIG } from '@/lib/session/session-engine';

export const TEMPORARY_BBA_EXAM_ID = 'exam-bba-ai-in-business';
export const TEMPORARY_BBA_BANK_PATH = path.join(process.cwd(), 'question-banks', 'bba.json');

const AUTHORED_AT = '2026-12-06T00:00:00.000Z';
const QUESTION_KEYS = new Set([
  'id',
  'version',
  'domain',
  'topic',
  'concept',
  'learningObjective',
  'source',
  'type',
  'difficulty',
  'marks',
  'statement',
  'options',
  'correctAnswer',
  'explanation',
  'status',
  'createdBy',
  'createdAt',
  'updatedAt',
]);

export interface TemporaryBankIssue {
  questionId: string | null;
  field: string;
  message: string;
}

export class TemporaryBankImportError extends Error {
  readonly issues: TemporaryBankIssue[];

  constructor(issues: TemporaryBankIssue[]) {
    super(
      issues
        .map((issue) => `${issue.questionId ?? 'bank'}.${issue.field}: ${issue.message}`)
        .join('\n')
    );
    this.name = 'TemporaryBankImportError';
    this.issues = issues;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function issue(questionId: string | null, field: string, message: string): TemporaryBankIssue {
  return { questionId, field, message };
}

/**
 * Imports a temporary single-choice bank into the existing Question model.
 * Does not call the HTML/CSS curriculum validator and does not fill missing fields.
 */
export function importTemporarySingleChoiceBank(raw: unknown): Question[] {
  const issues: TemporaryBankIssue[] = [];

  if (!isRecord(raw)) {
    throw new TemporaryBankImportError([
      issue(null, 'bank', 'Question bank must be a JSON object.'),
    ]);
  }

  if (typeof raw.bankId !== 'string' || raw.bankId.trim().length === 0) {
    issues.push(issue(null, 'bankId', 'bankId must be a non-empty string.'));
  }

  if (!Array.isArray(raw.questions)) {
    issues.push(issue(null, 'questions', 'questions must be an array.'));
    throw new TemporaryBankImportError(issues);
  }

  const seen = new Set<string>();
  const questions: Question[] = [];

  raw.questions.forEach((entry, index) => {
    const prefix = `questions[${index}]`;
    if (!isRecord(entry)) {
      issues.push(issue(null, prefix, 'Question must be an object.'));
      return;
    }

    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const questionId = id || null;
    if (!/^BBA-\d{3}$/.test(id)) {
      issues.push(issue(questionId, 'id', 'Question id must match BBA-001.'));
    } else if (seen.has(id)) {
      issues.push(issue(id, 'id', `Duplicate question id ${id}.`));
    } else {
      seen.add(id);
    }

    for (const key of Object.keys(entry)) {
      if (!QUESTION_KEYS.has(key)) {
        issues.push(issue(questionId, key, 'Unexpected field.'));
      }
    }

    if (entry.type !== 'single-choice') {
      issues.push(
        issue(
          questionId,
          'type',
          'Unsupported question type. Milestone A accepts single-choice only.'
        )
      );
    }

    if (entry.version !== 1) {
      issues.push(issue(questionId, 'version', 'version must be 1.'));
    }
    if (entry.domain !== 'business') {
      issues.push(issue(questionId, 'domain', 'domain must be "business".'));
    }
    if (typeof entry.topic !== 'string' || entry.topic.trim().length === 0) {
      issues.push(issue(questionId, 'topic', 'topic is required.'));
    }
    if (typeof entry.concept !== 'string' || entry.concept.trim().length === 0) {
      issues.push(issue(questionId, 'concept', 'concept is required.'));
    }
    if (typeof entry.learningObjective !== 'string' || entry.learningObjective.trim().length === 0) {
      issues.push(issue(questionId, 'learningObjective', 'learningObjective is required.'));
    }
    if (typeof entry.statement !== 'string' || entry.statement.trim().length < 10) {
      issues.push(issue(questionId, 'statement', 'statement must be at least 10 characters.'));
    }
    if (entry.difficulty !== 'easy' && entry.difficulty !== 'medium' && entry.difficulty !== 'hard') {
      issues.push(issue(questionId, 'difficulty', 'difficulty must be easy, medium, or hard.'));
    }
    if (typeof entry.marks !== 'number' || !Number.isInteger(entry.marks) || entry.marks <= 0) {
      issues.push(issue(questionId, 'marks', 'marks must be a positive integer.'));
    }
    if (typeof entry.explanation !== 'string' || entry.explanation.trim().length === 0) {
      issues.push(issue(questionId, 'explanation', 'explanation is required.'));
    }
    if (entry.status !== 'approved') {
      issues.push(issue(questionId, 'status', 'status must be approved.'));
    }
    if (entry.createdBy !== 'manual' && entry.createdBy !== 'ai') {
      issues.push(issue(questionId, 'createdBy', 'createdBy must be manual or ai.'));
    }
    if (typeof entry.createdAt !== 'string' || entry.createdAt.trim().length === 0) {
      issues.push(issue(questionId, 'createdAt', 'createdAt is required.'));
    }
    if (typeof entry.updatedAt !== 'string' || entry.updatedAt.trim().length === 0) {
      issues.push(issue(questionId, 'updatedAt', 'updatedAt is required.'));
    }

    if (!isRecord(entry.source)) {
      issues.push(issue(questionId, 'source', 'source must be an object.'));
    } else {
      if (typeof entry.source.file !== 'string' || entry.source.file.trim().length === 0) {
        issues.push(issue(questionId, 'source.file', 'source.file is required.'));
      }
      if (typeof entry.source.section !== 'string' || entry.source.section.trim().length === 0) {
        issues.push(issue(questionId, 'source.section', 'source.section is required.'));
      }
      for (const key of Object.keys(entry.source)) {
        if (key !== 'file' && key !== 'section') {
          issues.push(issue(questionId, `source.${key}`, 'Unexpected source field.'));
        }
      }
    }

    const options = parseOptions(entry.options, questionId, issues);
    const correctAnswer = typeof entry.correctAnswer === 'string' ? entry.correctAnswer : null;
    if (correctAnswer === null || correctAnswer.trim().length === 0) {
      issues.push(issue(questionId, 'correctAnswer', 'correctAnswer is required.'));
    } else if (options) {
      const correctOptions = options.filter((option) => option.isCorrect);
      if (correctOptions.length !== 1) {
        issues.push(
          issue(
            questionId,
            'options',
            `single-choice must have exactly one correct option. Found ${correctOptions.length}.`
          )
        );
      } else if (correctOptions[0].id !== correctAnswer) {
        issues.push(
          issue(
            questionId,
            'correctAnswer',
            'correctAnswer must be the id of the option marked isCorrect.'
          )
        );
      }
    }

    if (
      issues.some((item) => item.questionId === questionId || item.field.startsWith(prefix)) ||
      !options ||
      !isRecord(entry.source) ||
      typeof entry.source.file !== 'string' ||
      typeof entry.source.section !== 'string' ||
      typeof entry.topic !== 'string' ||
      typeof entry.concept !== 'string' ||
      typeof entry.learningObjective !== 'string' ||
      typeof entry.statement !== 'string' ||
      typeof entry.explanation !== 'string' ||
      typeof entry.createdAt !== 'string' ||
      typeof entry.updatedAt !== 'string' ||
      (entry.createdBy !== 'manual' && entry.createdBy !== 'ai') ||
      (entry.difficulty !== 'easy' && entry.difficulty !== 'medium' && entry.difficulty !== 'hard') ||
      typeof entry.marks !== 'number' ||
      correctAnswer === null
    ) {
      return;
    }

    questions.push({
      id,
      version: 1,
      domain: 'business',
      topic: entry.topic,
      concept: entry.concept,
      learningObjective: entry.learningObjective,
      source: { file: entry.source.file, section: entry.source.section },
      type: 'single-choice',
      difficulty: entry.difficulty as QuestionDifficulty,
      marks: entry.marks,
      statement: entry.statement,
      options,
      correctAnswer,
      explanation: entry.explanation,
      status: 'approved',
      createdBy: entry.createdBy,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    });
  });

  if (issues.length > 0) {
    throw new TemporaryBankImportError(issues);
  }
  if (questions.length === 0) {
    throw new TemporaryBankImportError([
      issue(null, 'questions', 'Question bank contains no questions.'),
    ]);
  }
  return questions;
}

function parseOptions(
  raw: unknown,
  questionId: string | null,
  issues: TemporaryBankIssue[]
): QuestionOption[] | null {
  if (!Array.isArray(raw) || raw.length < 2) {
    issues.push(issue(questionId, 'options', 'At least two options are required.'));
    return null;
  }

  const options: QuestionOption[] = [];
  const seen = new Set<string>();
  for (const [index, entry] of raw.entries()) {
    if (!isRecord(entry)) {
      issues.push(issue(questionId, `options[${index}]`, 'Option must be an object.'));
      continue;
    }
    for (const key of Object.keys(entry)) {
      if (key !== 'id' && key !== 'text' && key !== 'isCorrect') {
        issues.push(issue(questionId, `options[${index}].${key}`, 'Unexpected option field.'));
      }
    }
    if (typeof entry.id !== 'string' || entry.id.trim().length === 0) {
      issues.push(issue(questionId, `options[${index}].id`, 'Option id is required.'));
      continue;
    }
    if (seen.has(entry.id)) {
      issues.push(issue(questionId, `options[${index}].id`, `Duplicate option id ${entry.id}.`));
    }
    seen.add(entry.id);
    if (typeof entry.text !== 'string' || entry.text.trim().length === 0) {
      issues.push(issue(questionId, `options[${index}].text`, 'Option text is required.'));
    }
    if (typeof entry.isCorrect !== 'boolean') {
      issues.push(issue(questionId, `options[${index}].isCorrect`, 'isCorrect must be a boolean.'));
    }
    if (typeof entry.text === 'string' && typeof entry.isCorrect === 'boolean') {
      options.push({ id: entry.id, text: entry.text, isCorrect: entry.isCorrect });
    }
  }

  return options.length === raw.length ? options : null;
}

export function parseTemporarySingleChoiceBank(jsonText: string): Question[] {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new TemporaryBankImportError([
      issue(null, 'json', 'Question bank text is not valid JSON.'),
    ]);
  }
  return importTemporarySingleChoiceBank(raw);
}

export function buildTemporaryBbaExam(questions: Question[]): Exam {
  if (questions.length === 0) {
    throw new TemporaryBankImportError([
      issue(null, 'questions', 'Cannot build an exam without questions.'),
    ]);
  }
  const questionIds = questions.map((question) => question.id);
  const totalMarks = questions.reduce((sum, question) => sum + question.marks, 0);
  return {
    id: TEMPORARY_BBA_EXAM_ID,
    title: 'Code Impact — BBA AI in Business (Temporary Sample)',
    description: 'Sample single-choice examination used to prove the temporary JSON question bank.',
    instructions:
      'Answer the sample multiple-choice questions. This is a temporary proof exam, not the full BBA paper.',
    durationMinutes: 15,
    passingPercentage: 60,
    allowPartialCredit: false,
    status: 'published',
    sections: [
      {
        id: 'sec-bba-sample',
        title: 'Sample MCQs',
        description: 'Three temporary single-choice questions.',
        instructions: 'Select one option for each question.',
        questionIds,
        order: 1,
        marks: totalMarks,
      },
    ],
    questionIds,
    totalMarks,
    createdAt: AUTHORED_AT,
    updatedAt: AUTHORED_AT,
    publishedAt: AUTHORED_AT,
    accessEnabled: true,
    isPaused: false,
    totalPausedMs: 0,
    pausePolicy: 'freeze_timer',
    globalExtensionMinutes: 0,
    heartbeatIntervalSeconds: 25,
    staleThresholdSeconds: 65,
    focusMode: { ...DEFAULT_FOCUS_MODE_CONFIG },
  };
}

let bundledCatalog: { questions: Question[]; exam: Exam } | null = null;

export function loadBundledTemporaryBbaCatalog(): { questions: Question[]; exam: Exam } {
  if (!bundledCatalog) {
    const questions = parseTemporarySingleChoiceBank(
      fs.readFileSync(TEMPORARY_BBA_BANK_PATH, 'utf8')
    );
    bundledCatalog = { questions, exam: buildTemporaryBbaExam(questions) };
  }
  return bundledCatalog;
}
