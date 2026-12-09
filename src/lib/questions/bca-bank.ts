import type {
  PracticalCriterion,
  Question,
  QuestionDifficulty,
  QuestionDomain,
  QuestionOption,
} from '@/types/question';

export const BCA_BANK_ID = 'bca-internship-final-v1';
export const BCA_BANK_FILE_PATH = 'question-banks/bca-internship-question-bank-v1.json';
export const BCA_AUTHORED_AT = '2026-12-09T00:00:00.000Z';

export const BCA_ALLOWED_MCQ_DOMAINS = new Set<QuestionDomain>(['ai', 'html', 'css', 'c']);
export const BCA_ALLOWED_PRACTICAL_DOMAINS = new Set<QuestionDomain>(['html', 'css', 'c']);
export const BCA_EXPECTED_QUOTAS: Readonly<Record<'ai' | 'html' | 'css' | 'c', number>> = {
  ai: 8,
  html: 11,
  css: 9,
  c: 12,
};

export interface BcaBankValidationIssue {
  questionId: string | null;
  field: string;
  message: string;
}

export class BcaBankValidationError extends Error {
  readonly issues: BcaBankValidationIssue[];

  constructor(issues: BcaBankValidationIssue[]) {
    super(
      issues
        .map((issue) => `${issue.questionId ?? 'bank'}.${issue.field}: ${issue.message}`)
        .join('\n')
    );
    this.name = 'BcaBankValidationError';
    this.issues = issues;
  }
}

export interface ValidatedBcaQuestionBank {
  bankId: string;
  title: string;
  version: number;
  durationMinutes: number;
  totalMarks: number;
  mcqCount: number;
  mcqMarksPerQuestion: number;
  mcqTotalMarks: number;
  practicalCount: number;
  practicalMarksPerTask: number;
  practicalTotalMarks: number;
  domainQuotas: Record<'ai' | 'html' | 'css' | 'c', number>;
  mcqs: Question[];
  practicalTasks: Question[];
  allQuestions: Question[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function makeIssue(
  questionId: string | null,
  field: string,
  message: string
): BcaBankValidationIssue {
  return { questionId, field, message };
}

function mapDifficulty(
  rawDiff: unknown,
  questionId: string | null,
  issues: BcaBankValidationIssue[]
): QuestionDifficulty | null {
  switch (rawDiff) {
    case 'easy':
    case 'very-easy':
    case 'very-easy-guided':
      return 'easy';
    case 'medium':
    case 'moderate':
    case 'moderate-partially-guided':
      return 'medium';
    case 'hard':
      return 'hard';
    default:
      issues.push(
        makeIssue(
          questionId,
          'difficulty',
          `Unsupported difficulty "${String(rawDiff)}". Expected easy, very-easy, very-easy-guided, medium, moderate, moderate-partially-guided, or hard.`
        )
      );
      return null;
  }
}

function parseMcqOptions(
  raw: unknown,
  questionId: string | null,
  issues: BcaBankValidationIssue[]
): QuestionOption[] | null {
  if (!Array.isArray(raw) || raw.length < 2) {
    issues.push(makeIssue(questionId, 'options', 'At least two options are required.'));
    return null;
  }

  const options: QuestionOption[] = [];
  const seenOptionIds = new Set<string>();

  for (const [index, entry] of raw.entries()) {
    if (!isRecord(entry)) {
      issues.push(makeIssue(questionId, `options[${index}]`, 'Option must be an object.'));
      continue;
    }

    const optId = typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!optId) {
      issues.push(makeIssue(questionId, `options[${index}].id`, 'Option id is required.'));
    } else if (seenOptionIds.has(optId)) {
      issues.push(
        makeIssue(questionId, `options[${index}].id`, `Duplicate option id "${optId}".`)
      );
    } else {
      seenOptionIds.add(optId);
    }

    const optText = typeof entry.text === 'string' ? entry.text.trim() : '';
    if (!optText) {
      issues.push(makeIssue(questionId, `options[${index}].text`, 'Option text is required.'));
    }

    if (typeof entry.isCorrect !== 'boolean') {
      issues.push(
        makeIssue(questionId, `options[${index}].isCorrect`, 'isCorrect must be a boolean.')
      );
    }

    if (optId && optText && typeof entry.isCorrect === 'boolean') {
      options.push({
        id: optId,
        text: entry.text as string,
        isCorrect: entry.isCorrect,
      });
    }
  }

  return options.length === raw.length ? options : null;
}

/**
 * Validates and maps a BCA internship JSON bank into canonical V1 `Question` records.
 * Rejects any structural, quota, rubric-sum, or answer-key mismatch before persistence runs.
 */
export function validateAndMapBcaQuestionBank(raw: unknown): ValidatedBcaQuestionBank {
  const issues: BcaBankValidationIssue[] = [];

  if (!isRecord(raw)) {
    throw new BcaBankValidationError([
      makeIssue(null, 'root', 'BCA question bank JSON must be an object.'),
    ]);
  }

  const bankId = typeof raw.bankId === 'string' ? raw.bankId.trim() : '';
  if (!bankId) {
    issues.push(makeIssue(null, 'bankId', 'bankId is required.'));
  }
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) {
    issues.push(makeIssue(null, 'title', 'title is required.'));
  }
  const version = typeof raw.version === 'number' ? raw.version : 0;
  if (!Number.isInteger(version) || version < 1) {
    issues.push(makeIssue(null, 'version', 'version must be a positive integer.'));
  }

  // Validate examBlueprint
  let totalMarks = 100;
  let durationMinutes = 90;
  let mcqQuestionCount = 40;
  let mcqMarksPerQuestion = 2;
  let mcqTotalMarks = 80;
  let practicalTaskCount = 4;
  let practicalMarksPerTask = 5;
  let practicalTotalMarks = 20;

  if (!isRecord(raw.examBlueprint)) {
    issues.push(makeIssue(null, 'examBlueprint', 'examBlueprint object is required.'));
  } else {
    const bp = raw.examBlueprint;
    totalMarks = Number(bp.totalMarks);
    durationMinutes = Number(bp.durationMinutes);
    if (!Number.isInteger(totalMarks) || totalMarks <= 0) {
      issues.push(makeIssue(null, 'examBlueprint.totalMarks', 'totalMarks must be a positive integer.'));
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
      issues.push(makeIssue(null, 'examBlueprint.durationMinutes', 'durationMinutes must be a positive integer.'));
    }
    if (typeof bp.negativeMarking !== 'boolean' || bp.negativeMarking !== false) {
      issues.push(makeIssue(null, 'examBlueprint.negativeMarking', 'negativeMarking must be false.'));
    }
    if (typeof bp.partialMarking !== 'boolean' || bp.partialMarking !== true) {
      issues.push(makeIssue(null, 'examBlueprint.partialMarking', 'partialMarking must be true.'));
    }

    if (!isRecord(bp.mcqSection)) {
      issues.push(makeIssue(null, 'examBlueprint.mcqSection', 'mcqSection is required.'));
    } else {
      mcqQuestionCount = Number(bp.mcqSection.questionCount);
      mcqMarksPerQuestion = Number(bp.mcqSection.marksPerQuestion);
      mcqTotalMarks = Number(bp.mcqSection.totalMarks);
      if (
        !Number.isInteger(mcqQuestionCount) ||
        mcqQuestionCount <= 0 ||
        !Number.isInteger(mcqMarksPerQuestion) ||
        mcqMarksPerQuestion <= 0 ||
        mcqQuestionCount * mcqMarksPerQuestion !== mcqTotalMarks
      ) {
        issues.push(
          makeIssue(
            null,
            'examBlueprint.mcqSection',
            'mcqSection questionCount * marksPerQuestion must equal totalMarks.'
          )
        );
      }
    }

    if (!isRecord(bp.practicalSection)) {
      issues.push(makeIssue(null, 'examBlueprint.practicalSection', 'practicalSection is required.'));
    } else {
      practicalTaskCount = Number(bp.practicalSection.taskCount);
      practicalMarksPerTask = Number(bp.practicalSection.marksPerTask);
      practicalTotalMarks = Number(bp.practicalSection.totalMarks);
      if (
        !Number.isInteger(practicalTaskCount) ||
        practicalTaskCount <= 0 ||
        !Number.isInteger(practicalMarksPerTask) ||
        practicalMarksPerTask <= 0 ||
        practicalTaskCount * practicalMarksPerTask !== practicalTotalMarks
      ) {
        issues.push(
          makeIssue(
            null,
            'examBlueprint.practicalSection',
            'practicalSection taskCount * marksPerTask must equal totalMarks.'
          )
        );
      }
    }

    if (mcqTotalMarks + practicalTotalMarks !== totalMarks) {
      issues.push(
        makeIssue(
          null,
          'examBlueprint.totalMarks',
          `mcqSection (${mcqTotalMarks}) + practicalSection (${practicalTotalMarks}) must equal totalMarks (${totalMarks}).`
        )
      );
    }
  }

  // Validate randomSelection domain quotas
  const domainQuotas: Record<'ai' | 'html' | 'css' | 'c', number> = { ...BCA_EXPECTED_QUOTAS };
  if (!isRecord(raw.randomSelection)) {
    issues.push(makeIssue(null, 'randomSelection', 'randomSelection object is required.'));
  } else {
    const rs = raw.randomSelection;
    if (rs.selectionMode !== 'random-within-domain') {
      issues.push(
        makeIssue(
          null,
          'randomSelection.selectionMode',
          'selectionMode must be "random-within-domain".'
        )
      );
    }
    if (rs.mustPreserveDomainQuotas !== true) {
      issues.push(
        makeIssue(null, 'randomSelection.mustPreserveDomainQuotas', 'mustPreserveDomainQuotas must be true.')
      );
    }
    if (!isRecord(rs.domainQuotas)) {
      issues.push(makeIssue(null, 'randomSelection.domainQuotas', 'domainQuotas is required.'));
    } else {
      let quotaSum = 0;
      for (const domain of ['ai', 'html', 'css', 'c'] as const) {
        const qVal = rs.domainQuotas[domain];
        if (typeof qVal !== 'number' || !Number.isInteger(qVal) || qVal <= 0) {
          issues.push(
            makeIssue(
              null,
              `randomSelection.domainQuotas.${domain}`,
              `Domain quota for "${domain}" must be a positive integer.`
            )
          );
        } else {
          domainQuotas[domain] = qVal;
          quotaSum += qVal;
        }
      }
      const unexpectedKeys = Object.keys(rs.domainQuotas).filter(
        (k) => !BCA_ALLOWED_MCQ_DOMAINS.has(k as QuestionDomain)
      );
      if (unexpectedKeys.length > 0) {
        issues.push(
          makeIssue(
            null,
            'randomSelection.domainQuotas',
            `Unexpected domain quota key(s): ${unexpectedKeys.join(', ')}.`
          )
        );
      }
      if (quotaSum !== mcqQuestionCount) {
        issues.push(
          makeIssue(
            null,
            'randomSelection.domainQuotas',
            `Sum of domain quotas (${quotaSum}) must equal mcqSection.questionCount (${mcqQuestionCount}).`
          )
        );
      }
    }
  }

  // Optional examiner answerKey cross-check map
  let answerKeyMap: Record<string, unknown> | null = null;
  if (raw.answerKey !== undefined) {
    if (!isRecord(raw.answerKey) || !isRecord(raw.answerKey.answers)) {
      issues.push(makeIssue(null, 'answerKey.answers', 'answerKey.answers must be a key/value map.'));
    } else {
      answerKeyMap = raw.answerKey.answers;
    }
  }

  const seenIds = new Set<string>();
  const mcqs: Question[] = [];
  const practicalTasks: Question[] = [];
  const poolCountByDomain: Record<'ai' | 'html' | 'css' | 'c', number> = {
    ai: 0,
    html: 0,
    css: 0,
    c: 0,
  };

  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    issues.push(makeIssue(null, 'questions', 'questions must be a non-empty array.'));
  } else {
    for (const [index, entry] of raw.questions.entries()) {
      const pathId = `questions[${index}]`;
      if (!isRecord(entry)) {
        issues.push(makeIssue(null, pathId, 'Question entry must be an object.'));
        continue;
      }

      const id = typeof entry.id === 'string' ? entry.id.trim() : '';
      const qId = id || pathId;
      if (!id) {
        issues.push(makeIssue(pathId, 'id', 'Question id is required.'));
      } else if (seenIds.has(id)) {
        issues.push(makeIssue(id, 'id', `Duplicate question id "${id}".`));
      } else {
        seenIds.add(id);
      }

      if (entry.type !== 'single-choice') {
        issues.push(makeIssue(qId, 'type', `MCQ must use type "single-choice" (found "${String(entry.type)}").`));
      }

      const domain = typeof entry.domain === 'string' ? entry.domain.trim() : '';
      if (!BCA_ALLOWED_MCQ_DOMAINS.has(domain as QuestionDomain)) {
        issues.push(
          makeIssue(qId, 'domain', `Invalid MCQ domain "${domain}". Allowed: ai, html, css, c.`)
        );
      } else {
        poolCountByDomain[domain as 'ai' | 'html' | 'css' | 'c'] += 1;
      }

      const difficulty = mapDifficulty(entry.difficulty, qId, issues);

      const marks = entry.marks;
      if (typeof marks !== 'number' || !Number.isInteger(marks) || marks <= 0) {
        issues.push(makeIssue(qId, 'marks', 'marks must be a positive integer.'));
      } else if (marks !== mcqMarksPerQuestion) {
        issues.push(
          makeIssue(
            qId,
            'marks',
            `BCA MCQ marks must be ${mcqMarksPerQuestion} per blueprint (found ${marks}).`
          )
        );
      }

      const topic = typeof entry.topic === 'string' ? entry.topic.trim() : '';
      const concept = typeof entry.concept === 'string' ? entry.concept.trim() : '';
      const learningObjective =
        typeof entry.learningObjective === 'string' ? entry.learningObjective.trim() : '';
      const statement = typeof entry.statement === 'string' ? entry.statement.trim() : '';
      const explanation = typeof entry.explanation === 'string' ? entry.explanation.trim() : '';
      const sourceRef = typeof entry.sourceRef === 'string' ? entry.sourceRef.trim() : '';

      if (!topic) issues.push(makeIssue(qId, 'topic', 'topic is required.'));
      if (!concept) issues.push(makeIssue(qId, 'concept', 'concept is required.'));
      if (!learningObjective) {
        issues.push(makeIssue(qId, 'learningObjective', 'learningObjective is required.'));
      }
      if (!statement) issues.push(makeIssue(qId, 'statement', 'statement is required.'));
      if (!explanation) issues.push(makeIssue(qId, 'explanation', 'explanation is required.'));

      const options = parseMcqOptions(entry.options, qId, issues);
      const correctAnswer =
        typeof entry.correctAnswer === 'string' ? entry.correctAnswer.trim() : '';

      if (!correctAnswer) {
        issues.push(makeIssue(qId, 'correctAnswer', 'correctAnswer is required.'));
      } else if (options) {
        const correctOpts = options.filter((o) => o.isCorrect);
        if (correctOpts.length !== 1) {
          issues.push(
            makeIssue(
              qId,
              'options',
              `Exactly one option must be marked isCorrect=true (found ${correctOpts.length}).`
            )
          );
        } else if (correctOpts[0].id !== correctAnswer) {
          issues.push(
            makeIssue(
              qId,
              'correctAnswer',
              `correctAnswer "${correctAnswer}" does not match option "${correctOpts[0].id}" marked isCorrect=true.`
            )
          );
        }
      }

      if (answerKeyMap && id && id in answerKeyMap && answerKeyMap[id] !== correctAnswer) {
        issues.push(
          makeIssue(
            qId,
            'answerKey',
            `answerKey value "${String(answerKeyMap[id])}" does not match correctAnswer "${correctAnswer}".`
          )
        );
      }

      if (
        id &&
        difficulty &&
        options &&
        topic &&
        concept &&
        learningObjective &&
        statement &&
        explanation &&
        correctAnswer &&
        typeof marks === 'number' &&
        BCA_ALLOWED_MCQ_DOMAINS.has(domain as QuestionDomain)
      ) {
        mcqs.push({
          id,
          version: typeof entry.version === 'number' && entry.version >= 1 ? entry.version : 1,
          domain: domain as QuestionDomain,
          topic,
          concept,
          learningObjective,
          source: {
            file: sourceRef || BCA_BANK_FILE_PATH,
            section: topic,
          },
          type: 'single-choice',
          difficulty,
          marks,
          statement,
          options,
          correctAnswer,
          explanation,
          status: 'approved',
          createdBy: 'manual',
          createdAt: BCA_AUTHORED_AT,
          updatedAt: BCA_AUTHORED_AT,
          approvedAt: BCA_AUTHORED_AT,
        });
      }
    }
  }

  for (const domain of ['ai', 'html', 'css', 'c'] as const) {
    const available = poolCountByDomain[domain];
    const quota = domainQuotas[domain];
    if (available < quota) {
      issues.push(
        makeIssue(
          null,
          `randomSelection.domainQuotas.${domain}`,
          `Insufficient questions in "${domain}" pool (${available} available, ${quota} required).`
        )
      );
    }
  }

  if (!Array.isArray(raw.practicalTasks) || raw.practicalTasks.length === 0) {
    issues.push(makeIssue(null, 'practicalTasks', 'practicalTasks must be a non-empty array.'));
  } else {
    if (raw.practicalTasks.length !== practicalTaskCount) {
      issues.push(
        makeIssue(
          null,
          'practicalTasks',
          `Expected ${practicalTaskCount} practical tasks per blueprint, found ${raw.practicalTasks.length}.`
        )
      );
    }

    let practicalTotalSum = 0;
    for (const [index, entry] of raw.practicalTasks.entries()) {
      const pathId = `practicalTasks[${index}]`;
      if (!isRecord(entry)) {
        issues.push(makeIssue(null, pathId, 'Practical task entry must be an object.'));
        continue;
      }

      const id = typeof entry.id === 'string' ? entry.id.trim() : '';
      const taskId = id || pathId;
      if (!id) {
        issues.push(makeIssue(pathId, 'id', 'Practical task id is required.'));
      } else if (seenIds.has(id)) {
        issues.push(makeIssue(id, 'id', `Duplicate task/question id "${id}".`));
      } else {
        seenIds.add(id);
      }

      const domain = typeof entry.domain === 'string' ? entry.domain.trim() : '';
      if (!BCA_ALLOWED_PRACTICAL_DOMAINS.has(domain as QuestionDomain)) {
        issues.push(
          makeIssue(taskId, 'domain', `Invalid practical domain "${domain}". Allowed: html, css, c.`)
        );
      }

      const rawType = typeof entry.type === 'string' ? entry.type.trim() : '';
      if (
        rawType !== 'html-practical' &&
        rawType !== 'html-css-practical' &&
        rawType !== 'c-practical' &&
        rawType !== 'practical'
      ) {
        issues.push(
          makeIssue(
            taskId,
            'type',
            `Unsupported practical type "${rawType}". Expected html-practical, html-css-practical, c-practical, or practical.`
          )
        );
      }

      const difficulty = mapDifficulty(entry.difficulty, taskId, issues);

      const marks = entry.marks;
      if (typeof marks !== 'number' || !Number.isInteger(marks) || marks <= 0) {
        issues.push(makeIssue(taskId, 'marks', 'Practical task marks must be a positive integer.'));
      } else {
        practicalTotalSum += marks;
      }

      const topic = typeof entry.topic === 'string' ? entry.topic.trim() : '';
      const statement = typeof entry.statement === 'string' ? entry.statement.trim() : '';
      const starterCode = typeof entry.starterCode === 'string' ? entry.starterCode : '';
      const referenceSolution =
        typeof entry.referenceSolution === 'string' ? entry.referenceSolution.trim() : '';
      const expectedOutput =
        typeof entry.expectedOutput === 'string' ? entry.expectedOutput.trim() : '';
      const examinerNote =
        typeof entry.examinerNote === 'string' ? entry.examinerNote.trim() : '';

      if (!topic) issues.push(makeIssue(taskId, 'topic', 'topic is required.'));
      if (!statement) issues.push(makeIssue(taskId, 'statement', 'statement is required.'));
      if (!starterCode.trim()) issues.push(makeIssue(taskId, 'starterCode', 'starterCode is required.'));
      if (!referenceSolution) {
        issues.push(makeIssue(taskId, 'referenceSolution', 'referenceSolution is required.'));
      }

      const criteria: PracticalCriterion[] = [];
      let rubricSum = 0;
      if (!Array.isArray(entry.markingRubric) || entry.markingRubric.length === 0) {
        issues.push(makeIssue(taskId, 'markingRubric', 'markingRubric must be a non-empty array.'));
      } else {
        for (const [rIdx, rEntry] of entry.markingRubric.entries()) {
          if (!isRecord(rEntry)) {
            issues.push(
              makeIssue(taskId, `markingRubric[${rIdx}]`, 'Rubric entry must be an object.')
            );
            continue;
          }
          const criterionText =
            typeof rEntry.criterion === 'string' ? rEntry.criterion.trim() : '';
          const criterionMarks = rEntry.marks;
          if (!criterionText) {
            issues.push(
              makeIssue(taskId, `markingRubric[${rIdx}].criterion`, 'criterion description is required.')
            );
          }
          if (typeof criterionMarks !== 'number' || criterionMarks <= 0) {
            issues.push(
              makeIssue(taskId, `markingRubric[${rIdx}].marks`, 'criterion marks must be positive.')
            );
          } else {
            rubricSum += criterionMarks;
          }
          if (criterionText && typeof criterionMarks === 'number' && criterionMarks > 0) {
            criteria.push({
              id: `${id}-R${rIdx + 1}`,
              description: criterionText,
              marks: criterionMarks,
            });
          }
        }
        if (typeof marks === 'number' && rubricSum !== marks) {
          issues.push(
            makeIssue(
              taskId,
              'markingRubric',
              `Marking rubric criteria marks (${rubricSum}) must add up to task marks (${marks}).`
            )
          );
        }
      }

      if (
        id &&
        difficulty &&
        topic &&
        statement &&
        starterCode.trim() &&
        referenceSolution &&
        typeof marks === 'number' &&
        criteria.length > 0 &&
        rubricSum === marks &&
        BCA_ALLOWED_PRACTICAL_DOMAINS.has(domain as QuestionDomain)
      ) {
        const codeLanguage: Question['codeLanguage'] =
          rawType === 'c-practical' || domain === 'c'
            ? 'c'
            : rawType === 'html-css-practical'
              ? 'html-css'
              : 'html';

        const instructions: string[] = [];
        if (expectedOutput) {
          instructions.push(`Expected Output: ${expectedOutput}`);
        }
        if (entry.partialCredit !== false) {
          instructions.push('Partial marks may be awarded based on the task rubric.');
        }

        const examinerExplanation = [
          expectedOutput ? `Expected Output: ${expectedOutput}` : '',
          examinerNote || 'Evaluate source structure, logic, and output against marking rubric.',
        ]
          .filter(Boolean)
          .join(' | ');

        practicalTasks.push({
          id,
          version: typeof entry.version === 'number' && entry.version >= 1 ? entry.version : 1,
          domain: domain as QuestionDomain,
          topic,
          concept: topic,
          learningObjective: statement,
          source: {
            file: BCA_BANK_FILE_PATH,
            section: topic,
          },
          type: 'practical',
          difficulty,
          marks,
          statement,
          instructions: instructions.length > 0 ? instructions : undefined,
          codeLanguage,
          starterCode,
          starterHtml: starterCode,
          starterCss: '',
          practicalCriteria: criteria,
          // Stored strictly server-side / examiner-only; stripped by buildStudentExamPayloadFromExam
          correctAnswer: referenceSolution,
          explanation: examinerExplanation,
          status: 'approved',
          createdBy: 'manual',
          createdAt: BCA_AUTHORED_AT,
          updatedAt: BCA_AUTHORED_AT,
          approvedAt: BCA_AUTHORED_AT,
        });
      }
    }

    if (practicalTotalSum !== practicalTotalMarks) {
      issues.push(
        makeIssue(
          null,
          'practicalTasks',
          `Total practical task marks (${practicalTotalSum}) must equal practicalSection.totalMarks (${practicalTotalMarks}).`
        )
      );
    }
  }

  if (issues.length > 0) {
    throw new BcaBankValidationError(issues);
  }

  return {
    bankId,
    title,
    version,
    durationMinutes,
    totalMarks,
    mcqCount: mcqQuestionCount,
    mcqMarksPerQuestion,
    mcqTotalMarks,
    practicalCount: practicalTaskCount,
    practicalMarksPerTask,
    practicalTotalMarks,
    domainQuotas,
    mcqs,
    practicalTasks,
    allQuestions: [...mcqs, ...practicalTasks],
  };
}

export function parseBcaQuestionBankJson(jsonText: string): ValidatedBcaQuestionBank {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new BcaBankValidationError([
      makeIssue(null, 'json', 'BCA question bank file does not contain valid JSON.'),
    ]);
  }
  return validateAndMapBcaQuestionBank(raw);
}

/**
 * Compares two V1 Question objects ignoring lifecycle timestamps so repeat
 * bank sync runs accurately report unchanged vs updated items.
 */
export function areQuestionsContentEqual(a: Question, b: Question): boolean {
  const stripMeta = (q: Question) => {
    const { createdAt: _c, updatedAt: _u, approvedAt: _a, ...rest } = q;
    return rest;
  };
  return JSON.stringify(stripMeta(a)) === JSON.stringify(stripMeta(b));
}
