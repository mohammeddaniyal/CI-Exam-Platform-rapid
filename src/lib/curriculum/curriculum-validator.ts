import fs from 'fs';
import path from 'path';
import { Question, QuestionDomain } from '../../types/question';

export interface CurriculumFile {
  filename: string;
  domain: QuestionDomain;
  title: string;
  sections: string[];
}

// Curriculum notes directory
export const CURRICULUM_DIR = path.resolve(process.cwd(), 'notes');

// Explicitly forbidden concepts per project restrictions
export const FORBIDDEN_CONCEPTS = [
  'javascript',
  'js syntax',
  'dom api',
  'event listener',
  'keyframes',
  'css animation',
  'box-sizing',
  'flex-grow',
  'flex-shrink',
  'flex-basis',
  'grid-template-rows',
  'grid-column',
  'grid-row',
  'regex',
  'regular expression',
  'mobile-first',
  'multiple breakpoints'
];

/**
 * Reads and caches the curriculum structure directly from 'notes copy/'
 */
let cachedCurriculum: CurriculumFile[] | null = null;

export function loadCurriculum(): CurriculumFile[] {
  if (cachedCurriculum) {
    return cachedCurriculum;
  }

  if (!fs.existsSync(CURRICULUM_DIR)) {
    throw new Error(`Curriculum notes directory not found at: ${CURRICULUM_DIR}`);
  }

  const files = (fs.readdirSync(CURRICULUM_DIR) as string[]).filter((file: string) => file.endsWith('.md')).sort();
  const curriculum: CurriculumFile[] = [];

  for (const file of files) {
    const fullPath = path.join(CURRICULUM_DIR, file);
    const content = fs.readFileSync(fullPath, 'utf-8');
    const lines = content.split('\n');

    let title = file;
    const sections: string[] = [];
    let isFirstH1 = true;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line.startsWith('# ')) {
        if (isFirstH1) {
          title = line.replace(/^#\s+/, '').trim();
          isFirstH1 = false;
        } else {
          const sectionTitle = line.replace(/^#\s+/, '').trim();
          sections.push(sectionTitle);
        }
      } else if (line.startsWith('## ') || line.startsWith('### ')) {
        const sectionTitle = line.replace(/^###?\s+/, '').trim();
        sections.push(sectionTitle);
      }
    }

    const domain: QuestionDomain = file.startsWith('day-00') ||
      file.startsWith('day-01') ||
      file.startsWith('day-02') ||
      file.startsWith('day-03') ||
      file.startsWith('day-04')
      ? 'html'
      : 'css';

    curriculum.push({
      filename: file,
      domain,
      title,
      sections
    });
  }

  cachedCurriculum = curriculum;
  return curriculum;
}

export interface ValidationIssue {
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

/**
 * Validates a Question for data integrity, curriculum bounds, and source traceability.
 */
export function validateQuestion(q: Partial<Question>): { isValid: boolean; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];

  // Required basic metadata
  if (!q.id || !/^(HTML|CSS)-D\d{2}-[SR]\d{2}-\d{3}$/.test(q.id)) {
    issues.push({
      field: 'id',
      message: `Question ID "${q.id}" must follow pattern {DOMAIN}-D{DAY}-S{SECTION}-{SEQ}, e.g. "HTML-D01-S08-001" or reference "CSS-D05-R01-001"`,
      severity: 'error'
    });
  }

  if (!q.domain || (q.domain !== 'html' && q.domain !== 'css')) {
    issues.push({
      field: 'domain',
      message: 'Domain must be strictly "html" or "css".',
      severity: 'error'
    });
  }

  if (!q.topic || q.topic.trim().length === 0) {
    issues.push({ field: 'topic', message: 'Topic is required.', severity: 'error' });
  }

  if (!q.concept || q.concept.trim().length === 0) {
    issues.push({ field: 'concept', message: 'Concept is required.', severity: 'error' });
  }

  if (!q.learningObjective || q.learningObjective.trim().length === 0) {
    issues.push({ field: 'learningObjective', message: 'Learning objective is required.', severity: 'error' });
  }

  if (!q.statement || q.statement.trim().length < 10) {
    issues.push({ field: 'statement', message: 'Question statement must be at least 10 characters.', severity: 'error' });
  }

  if (typeof q.marks !== 'number' || q.marks <= 0 || !Number.isInteger(q.marks)) {
    issues.push({ field: 'marks', message: 'Marks must be a positive integer.', severity: 'error' });
  }

  if (!q.explanation || q.explanation.trim().length === 0) {
    issues.push({ field: 'explanation', message: 'Explanation is required for feedback.', severity: 'error' });
  }

  // Source traceability validation
  const curriculum = loadCurriculum();
  if (!q.source || !q.source.file) {
    issues.push({ field: 'source.file', message: 'Source file reference is required.', severity: 'error' });
  } else {
    const curFile = curriculum.find(c => c.filename === q.source!.file);
    if (!curFile) {
      issues.push({
        field: 'source.file',
        message: `Source file "${q.source.file}" does not exist in teaching notes (${CURRICULUM_DIR}).`,
        severity: 'error'
      });
    } else {
      // Validate section
      if (!q.source.section) {
        issues.push({ field: 'source.section', message: 'Source section is required.', severity: 'error' });
      } else {
        const matchesSection = curFile.sections.some(
          s => s.toLowerCase() === q.source!.section.toLowerCase() ||
               s.toLowerCase().includes(q.source!.section.toLowerCase()) ||
               q.source!.section.toLowerCase().includes(s.toLowerCase())
        );
        if (!matchesSection) {
          issues.push({
            field: 'source.section',
            message: `Section "${q.source.section}" not found in notes file "${q.source.file}". Available sections: ${curFile.sections.join(' | ')}`,
            severity: 'warning'
          });
        }
      }

      // Check domain alignment
      if (q.domain && curFile.domain !== q.domain) {
        issues.push({
          field: 'domain',
          message: `Question domain "${q.domain}" does not match source file domain "${curFile.domain}".`,
          severity: 'error'
        });
      }
    }
  }

  // Check forbidden concept boundaries
  const combinedText = `${q.statement || ''} ${q.concept || ''} ${q.codeSnippet || ''} ${q.explanation || ''}`.toLowerCase();
  for (const forbidden of FORBIDDEN_CONCEPTS) {
    if (combinedText.includes(forbidden)) {
      issues.push({
        field: 'concept',
        message: `Question includes prohibited/untaught topic: "${forbidden}".`,
        severity: 'error'
      });
    }
  }

  // Check CSS reference file awareness rule
  if (q.source?.file === 'day-05-css-reference.md') {
    // Reference-only concepts must be awareness-level (easy or medium), not hard
    if (q.difficulty === 'hard') {
      issues.push({
        field: 'difficulty',
        message: 'Concepts from day-05-css-reference.md cannot be classified as "hard" (awareness-level only per project rules).',
        severity: 'error'
      });
    }
  }

  // Type-specific validation
  if (q.type === 'single-choice') {
    if (!q.options || q.options.length < 2) {
      issues.push({ field: 'options', message: 'Single-choice question must have at least 2 options.', severity: 'error' });
    } else {
      const correctOptions = q.options.filter(o => o.isCorrect);
      if (correctOptions.length !== 1) {
        issues.push({ field: 'options', message: `Single-choice must have exactly 1 correct option. Found: ${correctOptions.length}`, severity: 'error' });
      }
      if (typeof q.correctAnswer !== 'string' || !q.options.some(o => o.id === q.correctAnswer)) {
        issues.push({ field: 'correctAnswer', message: 'correctAnswer must match a valid option ID.', severity: 'error' });
      }
    }
  } else if (q.type === 'multi-select') {
    if (!q.options || q.options.length < 3) {
      issues.push({ field: 'options', message: 'Multi-select question must have at least 3 options.', severity: 'error' });
    } else {
      const correctOptions = q.options.filter(o => o.isCorrect);
      if (correctOptions.length < 1) {
        issues.push({ field: 'options', message: 'Multi-select must have at least 1 correct option.', severity: 'error' });
      }
      if (!Array.isArray(q.correctAnswer) || q.correctAnswer.length === 0) {
        issues.push({ field: 'correctAnswer', message: 'correctAnswer for multi-select must be an array of option IDs.', severity: 'error' });
      }
    }
  } else if (q.type === 'matching') {
    if (!q.matchingPairs || q.matchingPairs.length < 2) {
      issues.push({ field: 'matchingPairs', message: 'Matching question must have at least 2 pairs.', severity: 'error' });
    }
    if (typeof q.correctAnswer !== 'object' || Array.isArray(q.correctAnswer)) {
      issues.push({ field: 'correctAnswer', message: 'correctAnswer for matching must be a Record of left -> right keys.', severity: 'error' });
    }
  } else if (q.type === 'ordering') {
    if (!q.orderingItems || q.orderingItems.length < 2) {
      issues.push({ field: 'orderingItems', message: 'Ordering question must have at least 2 items to sequence.', severity: 'error' });
    }
    if (!Array.isArray(q.correctAnswer) || q.correctAnswer.length < 2) {
      issues.push({ field: 'correctAnswer', message: 'correctAnswer for ordering must be an array of item IDs in canonical sequence.', severity: 'error' });
    }
  } else if (q.type === 'practical') {
    if (!q.practicalCriteria || q.practicalCriteria.length === 0) {
      issues.push({ field: 'practicalCriteria', message: 'Practical question must have evaluation criteria with marks.', severity: 'error' });
    } else {
      const criteriaTotal = q.practicalCriteria.reduce((sum, c) => sum + c.marks, 0);
      if (criteriaTotal !== q.marks) {
        issues.push({
          field: 'practicalCriteria',
          message: `Criteria marks sum (${criteriaTotal}) must equal total question marks (${q.marks}).`,
          severity: 'error'
        });
      }
    }
  }

  const errors = issues.filter(i => i.severity === 'error');
  return {
    isValid: errors.length === 0,
    issues
  };
}
