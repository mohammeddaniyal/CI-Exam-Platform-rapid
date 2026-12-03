import { describe, it, expect } from 'vitest';
import { SAMPLE_QUESTIONS } from '../src/data/sample-questions';
import {
  loadCurriculum,
  validateQuestion,
  CURRICULUM_DIR
} from '../src/lib/curriculum/curriculum-validator';
import {
  evaluateAnswer,
  evaluateSubmission,
  normalizeCodeText
} from '../src/lib/evaluation/evaluator';
import {
  createDraftQuestion,
  approveQuestion,
  rejectQuestion,
  archiveQuestion,
  canAssignToExam
} from '../src/lib/questions/workflow';
import { Question, StudentAnswer } from '../src/types/question';

describe('Curriculum Loader & Source Traceability', () => {
  it('loads all 18 teaching note files from "notes copy/"', () => {
    const files = loadCurriculum();
    expect(files.length).toBe(18);
    
    // Check that both HTML and CSS days are mapped
    const htmlFiles = files.filter(f => f.domain === 'html');
    const cssFiles = files.filter(f => f.domain === 'css');

    expect(htmlFiles.length).toBe(5); // day-00 to day-04
    expect(cssFiles.length).toBe(13); // day-05 through day-15, plus references
  });

  it('verifies that each curriculum file contains extracted markdown sections', () => {
    const files = loadCurriculum();
    const day1 = files.find(f => f.filename === 'day-01.md');
    expect(day1).toBeDefined();
    expect(day1?.sections.length).toBeGreaterThan(5);
    expect(day1?.sections.some(s => s.includes('Headings'))).toBe(true);
  });

  it('rejects questions referencing nonexistent source files', () => {
    const dummy: Partial<Question> = {
      id: 'HTML-D99-S01-001',
      domain: 'html',
      topic: 'Nonexistent',
      concept: 'Fake',
      learningObjective: 'Test',
      marks: 1,
      statement: 'This is a test statement for nonexistent file verification.',
      explanation: 'Explanation',
      source: {
        file: 'day-99.md',
        section: '1. Fake'
      }
    };

    const res = validateQuestion(dummy);
    expect(res.isValid).toBe(false);
    expect(res.issues.some(i => i.field === 'source.file')).toBe(true);
  });

  it('rejects questions introducing forbidden concepts (e.g. JavaScript)', () => {
    const dummy: Partial<Question> = {
      id: 'HTML-D01-S01-002',
      domain: 'html',
      topic: 'HTML Basics',
      concept: 'JavaScript event listeners',
      learningObjective: 'Test forbidden concept',
      marks: 1,
      statement: 'How do you attach a JavaScript event listener to a button?',
      explanation: 'Explanation',
      source: {
        file: 'day-01.md',
        section: '1. HTML Document'
      }
    };

    const res = validateQuestion(dummy);
    expect(res.isValid).toBe(false);
    expect(res.issues.some(i => i.message.includes('prohibited/untaught topic'))).toBe(true);
  });

  it('enforces that day-05-css-reference.md concepts cannot be marked "hard"', () => {
    const dummy: Partial<Question> = {
      id: 'CSS-D05-S01-002',
      domain: 'css',
      topic: 'CSS Reference',
      concept: 'line-height',
      learningObjective: 'Test reference difficulty',
      difficulty: 'hard',
      marks: 3,
      statement: 'How does line-height behave in complex layouts?',
      explanation: 'Explanation',
      type: 'single-choice',
      options: [
        { id: 'A', text: 'Option A', isCorrect: true },
        { id: 'B', text: 'Option B', isCorrect: false }
      ],
      correctAnswer: 'A',
      source: {
        file: 'day-05-css-reference.md',
        section: '2. Text Properties'
      }
    };

    const res = validateQuestion(dummy);
    expect(res.isValid).toBe(false);
    expect(res.issues.some(i => i.message.includes('awareness-level only'))).toBe(true);
  });

  it('validates that every question in SAMPLE_QUESTIONS passes validation with zero errors', () => {
    expect(SAMPLE_QUESTIONS.length).toBeGreaterThanOrEqual(20);

    for (const q of SAMPLE_QUESTIONS) {
      const result = validateQuestion(q);
      const errors = result.issues.filter(i => i.severity === 'error');
      if (errors.length > 0) {
        console.error(`Validation failed for ${q.id}:`, errors);
      }
      expect(errors).toHaveLength(0);
      expect(result.isValid).toBe(true);
    }
  });
});

describe('Deterministic Evaluation Engine', () => {
  describe('normalizeCodeText', () => {
    it('normalizes whitespace, casing, quotes, and trailing semicolons', () => {
      expect(normalizeCodeText('  VAR(--primary) ;  ')).toBe('var(--primary)');
      expect(normalizeCodeText("color: 'blue';")).toBe('color:"blue"');
      expect(normalizeCodeText('display:   flex ;')).toBe('display:flex');
    });
  });

  describe('Single-choice evaluation', () => {
    const q = SAMPLE_QUESTIONS.find(item => item.id === 'HTML-D01-S02-001')!;

    it('awards full marks for correct option ID', () => {
      const res = evaluateAnswer(q, { questionId: q.id, value: 'B' });
      expect(res.marksAwarded).toBe(q.marks);
      expect(res.isCorrect).toBe(true);
    });

    it('handles lowercase input correctly', () => {
      const res = evaluateAnswer(q, { questionId: q.id, value: 'b' });
      expect(res.marksAwarded).toBe(q.marks);
      expect(res.isCorrect).toBe(true);
    });

    it('awards 0 marks for incorrect option', () => {
      const res = evaluateAnswer(q, { questionId: q.id, value: 'A' });
      expect(res.marksAwarded).toBe(0);
      expect(res.isCorrect).toBe(false);
    });

    it('awards 0 marks for empty or missing answer', () => {
      const res = evaluateAnswer(q, undefined);
      expect(res.marksAwarded).toBe(0);
      expect(res.isCorrect).toBe(false);
    });
  });

  describe('Multi-select evaluation (All-or-Nothing Rule)', () => {
    const q = SAMPLE_QUESTIONS.find(item => item.id === 'HTML-D02-S03-001')!; // correct: ['A', 'C']

    it('awards full marks when exact set of correct options is selected', () => {
      const res = evaluateAnswer(q, { questionId: q.id, value: ['A', 'C'] });
      expect(res.marksAwarded).toBe(q.marks);
      expect(res.isCorrect).toBe(true);
    });

    it('awards full marks regardless of option order in array', () => {
      const res = evaluateAnswer(q, { questionId: q.id, value: ['C', 'A'] });
      expect(res.marksAwarded).toBe(q.marks);
      expect(res.isCorrect).toBe(true);
    });

    it('awards 0 marks for partial selection (all-or-nothing MVP rule)', () => {
      const res = evaluateAnswer(q, { questionId: q.id, value: ['A'] });
      expect(res.marksAwarded).toBe(0);
      expect(res.isCorrect).toBe(false);
    });

    it('awards 0 marks when correct options are mixed with incorrect options', () => {
      const res = evaluateAnswer(q, { questionId: q.id, value: ['A', 'B', 'C'] });
      expect(res.marksAwarded).toBe(0);
      expect(res.isCorrect).toBe(false);
    });
  });

  describe('Code completion evaluation', () => {
    const q = SAMPLE_QUESTIONS.find(item => item.id === 'CSS-D15-S02-001')!; // correct: 'var(--brand-color)'

    it('awards full marks for exact match', () => {
      const res = evaluateAnswer(q, { questionId: q.id, value: 'var(--brand-color)' });
      expect(res.marksAwarded).toBe(q.marks);
      expect(res.isCorrect).toBe(true);
    });

    it('awards full marks with varied spacing and trailing semicolon', () => {
      const res = evaluateAnswer(q, { questionId: q.id, value: '  var( --brand-color ) ; ' });
      expect(res.marksAwarded).toBe(q.marks);
      expect(res.isCorrect).toBe(true);
    });

    it('awards 0 marks for wrong variable name', () => {
      const res = evaluateAnswer(q, { questionId: q.id, value: 'var(--wrong-color)' });
      expect(res.marksAwarded).toBe(0);
      expect(res.isCorrect).toBe(false);
    });
  });

  describe('Matching evaluation', () => {
    const q = SAMPLE_QUESTIONS.find(item => item.id === 'HTML-D03-S01-001')!; // 4 pairs, 4 marks

    it('awards full marks when all pairs match correctly', () => {
      const fullAnswer = {
        '<header>': 'Introductory content for a page or section',
        '<nav>': 'Important navigation links',
        '<main>': 'Primary content of the page',
        '<footer>': 'Information belonging to the bottom of a page or section'
      };
      const res = evaluateAnswer(q, { questionId: q.id, value: fullAnswer });
      expect(res.marksAwarded).toBe(4);
      expect(res.isCorrect).toBe(true);
    });

    it('awards proportional marks for partial matching', () => {
      const partialAnswer = {
        '<header>': 'Introductory content for a page or section',
        '<nav>': 'Important navigation links',
        '<main>': 'WRONG DEFINITION',
        '<footer>': 'WRONG DEFINITION'
      };
      const res = evaluateAnswer(q, { questionId: q.id, value: partialAnswer });
      expect(res.marksAwarded).toBe(2);
      expect(res.isPartiallyCorrect).toBe(true);
      expect(res.isCorrect).toBe(false);
    });
  });

  describe('Ordering evaluation', () => {
    const orderingQ: any = {
      id: 'HTML-D01-S10-001',
      version: 1,
      domain: 'html',
      topic: 'HTML Basics',
      concept: 'Document Structure Ordering',
      learningObjective: 'Order HTML skeleton elements in standard sequence.',
      source: { file: 'day-01.md', section: '10. Structure' },
      type: 'ordering',
      difficulty: 'hard',
      marks: 2,
      statement: 'Arrange the following HTML document skeleton elements in their correct standard top-to-bottom sequence.',
      orderingItems: [
        { id: 'item-doctype', text: '<!DOCTYPE html>' },
        { id: 'item-html-open', text: '<html lang="en">' },
        { id: 'item-head', text: '<head> ... </head>' },
        { id: 'item-body', text: '<body> ... </body>' },
        { id: 'item-html-close', text: '</html>' }
      ],
      correctAnswer: ['item-doctype', 'item-html-open', 'item-head', 'item-body', 'item-html-close'],
      explanation: 'An HTML5 document starts with <!DOCTYPE html>, followed by <html>, then <head>, <body>, and finishes with </html>.',
      status: 'approved',
      createdBy: 'manual',
      createdAt: '2026-11-21T20:00:00.000Z',
      updatedAt: '2026-11-21T20:00:00.000Z'
    };

    it('awards full marks when student arranges sequence in exact canonical order', () => {
      const res = evaluateAnswer(orderingQ, {
        questionId: orderingQ.id,
        value: ['item-doctype', 'item-html-open', 'item-head', 'item-body', 'item-html-close']
      });
      expect(res.marksAwarded).toBe(2);
      expect(res.isCorrect).toBe(true);
      expect(res.isPartiallyCorrect).toBe(false);
    });

    it('awards 0 marks (all-or-nothing) if any element in the sequence is out of order', () => {
      // Inverted head and body
      const res = evaluateAnswer(orderingQ, {
        questionId: orderingQ.id,
        value: ['item-doctype', 'item-html-open', 'item-body', 'item-head', 'item-html-close']
      });
      expect(res.marksAwarded).toBe(0);
      expect(res.isCorrect).toBe(false);
      expect(res.isPartiallyCorrect).toBe(false);
    });

    it('awards 0 marks when student answer is empty or incomplete', () => {
      const res = evaluateAnswer(orderingQ, {
        questionId: orderingQ.id,
        value: ['item-doctype', 'item-html-open']
      });
      expect(res.marksAwarded).toBe(0);
      expect(res.isCorrect).toBe(false);
    });
  });

  describe('Practical challenge evaluation', () => {
    const q = SAMPLE_QUESTIONS.find(item => item.id === 'CSS-D12-S02-001')!; // 5 marks, 3 criteria

    it('evaluates criteria checklist marks accurately when explicit PracticalGradeRecord is supplied', () => {
      const criteriaAward = {
        'crit-1': 2, // display: grid
        'crit-2': 2, // 1fr 1fr 1fr
        'crit-3': 1  // gap: 16px
      };
      const res = evaluateAnswer(
        q,
        {
          questionId: q.id,
          value: {
            html: '<div class="gallery"></div>',
            css: '.gallery { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; }',
          }
        },
        {
          questionId: q.id,
          criteriaMarks: criteriaAward,
          marksAwarded: 5,
          maxMarks: q.marks,
          feedback: 'Clean grid layout.',
          gradedAt: '2026-12-03T10:00:00.000Z',
        }
      );

      expect(res.marksAwarded).toBe(5);
      expect(res.isCorrect).toBe(true);
      expect(res.isPendingReview).toBe(false);
      expect(res.criterionResults?.length).toBe(3);
    });

    it('handles partial criteria achievement when instructor supplies partial PracticalGradeRecord', () => {
      const criteriaAward = {
        'crit-1': 2,
        'crit-2': 0,
        'crit-3': 1
      };
      const res = evaluateAnswer(
        q,
        {
          questionId: q.id,
          value: {
            html: '<div class="gallery"></div>',
            css: '.gallery { display: grid; gap: 16px; }',
          }
        },
        {
          questionId: q.id,
          criteriaMarks: criteriaAward,
          marksAwarded: 3,
          maxMarks: q.marks,
          gradedAt: '2026-12-03T10:00:00.000Z',
        }
      );

      expect(res.marksAwarded).toBe(3);
      expect(res.isCorrect).toBe(false);
      expect(res.isPartiallyCorrect).toBe(true);
      expect(res.isPendingReview).toBe(false);
    });

    it('ignores forged criteria embedded in student answer payloads (SEC-01)', () => {
      const withHtml = evaluateAnswer(q, {
        questionId: q.id,
        value: {
          html: '<div class="gallery"></div>',
          css: '',
          criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 1 },
        } as any,
      });

      expect(withHtml.marksAwarded).toBe(0);
      expect(withHtml.manualMarksAwarded).toBe(0);
      expect(withHtml.isPendingReview).toBe(true);
      expect(withHtml.studentAnswer).toEqual({ html: '<div class="gallery"></div>', css: '' });

      const criteriaOnly = evaluateAnswer(q, {
        questionId: q.id,
        value: { criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 1 } } as any,
      });

      expect(criteriaOnly.marksAwarded).toBe(0);
      expect(criteriaOnly.isPendingReview).toBe(true);
      expect(criteriaOnly.studentAnswer).toBeNull();
    });
  });

  describe('Full Submission Evaluation', () => {
    it('accurately calculates totals, percentage, topic breakdown, strengths, and recommendations', () => {
      const questionsSubset = [
        SAMPLE_QUESTIONS.find(q => q.id === 'HTML-D01-S02-001')!, // 1 mark
        SAMPLE_QUESTIONS.find(q => q.id === 'HTML-D01-S08-001')!, // 2 marks
        SAMPLE_QUESTIONS.find(q => q.id === 'CSS-D05-S03-001')!,  // 1 mark
        SAMPLE_QUESTIONS.find(q => q.id === 'CSS-D08-S05-001')!   // 2 marks
      ];

      const studentAnswers: StudentAnswer[] = [
        { questionId: 'HTML-D01-S02-001', value: 'B' }, // Correct (1/1)
        { questionId: 'HTML-D01-S08-001', value: 'C' }, // Correct (2/2)
        { questionId: 'CSS-D05-S03-001', value: 'A' },  // Wrong (0/1)
        { questionId: 'CSS-D08-S05-001', value: 'C' }   // Correct (2/2)
      ];

      const report = evaluateSubmission(questionsSubset, studentAnswers, {
        submissionId: 'sub-123',
        examId: 'exam-001',
        studentName: 'Alex Student',
        studentEmail: 'alex@example.com',
        passingPercentage: 60
      });

      expect(report.totalMarks).toBe(6);
      expect(report.marksObtained).toBe(5);
      expect(report.percentage).toBe(83.3);
      expect(report.passed).toBe(true);
      expect(report.summary.correctCount).toBe(3);
      expect(report.summary.incorrectCount).toBe(1);

      // Check strengths (>= 80%)
      expect(report.strengths).toContain('HTML Basics');
      expect(report.strengths).toContain('Cascade & Specificity');

      // Check weak areas (< 50%)
      expect(report.weakAreas).toContain('CSS Foundations');
      expect(report.recommendations.some(r => r.topic === 'CSS Foundations')).toBe(true);
      expect(report.recommendations.find(r => r.topic === 'CSS Foundations')?.sourceFile).toBe('day-05.md');
    });
  });
});

describe('Question Approval & Workflow State Machine', () => {
  const baseData = {
    id: 'HTML-D01-S02-099',
    domain: 'html' as const,
    topic: 'HTML Basics',
    concept: '<!DOCTYPE html>',
    learningObjective: 'Understand doctype syntax',
    source: {
      file: 'day-01.md',
      section: '2. `<!DOCTYPE html>`'
    },
    type: 'single-choice' as const,
    difficulty: 'easy' as const,
    marks: 1,
    statement: 'What is <!DOCTYPE html>?',
    options: [
      { id: 'A', text: 'HTML doctype declaration', isCorrect: true },
      { id: 'B', text: 'Closing tag', isCorrect: false }
    ],
    correctAnswer: 'A',
    explanation: 'Day 1 Section 2.'
  };

  it('creates question in draft state', () => {
    const draft = createDraftQuestion(baseData, 'ai');
    expect(draft.status).toBe('draft');
    expect(draft.createdBy).toBe('ai');
    expect(canAssignToExam(draft)).toBe(false);
  });

  it('allows approval of valid question', () => {
    const draft = createDraftQuestion(baseData, 'manual');
    const approved = approveQuestion(draft);
    expect(approved.status).toBe('approved');
    expect(approved.approvedAt).toBeDefined();
    expect(canAssignToExam(approved)).toBe(true);
  });

  it('rejects question with mandatory reason', () => {
    const draft = createDraftQuestion(baseData, 'manual');
    const rejected = rejectQuestion(draft, 'Needs better distractor options');
    expect(rejected.status).toBe('rejected');
    expect(rejected.rejectionReason).toBe('Needs better distractor options');
    expect(canAssignToExam(rejected)).toBe(false);
  });

  it('throws error if rejection reason is empty', () => {
    const draft = createDraftQuestion(baseData, 'manual');
    expect(() => rejectQuestion(draft, '   ')).toThrow(/rejection reason is mandatory/i);
  });

  it('archives question', () => {
    const draft = createDraftQuestion(baseData, 'manual');
    const archived = archiveQuestion(draft);
    expect(archived.status).toBe('archived');
    expect(canAssignToExam(archived)).toBe(false);
  });
});
