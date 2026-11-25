import fs from 'fs';
import path from 'path';
import { Question } from '@/types/question';
import {
  Exam,
  ExamSection,
  SanitizedQuestion,
  StudentExamSession,
  ExamSubmission,
  StudentDetails,
  getAllQuestionIds
} from '@/types/exam';
import { SAMPLE_QUESTIONS } from '@/data/sample-questions';
import { evaluateSubmission } from '@/lib/evaluation/evaluator';
import {
  generateStudentReference,
  generatePrivateAccessCode,
  hashAccessCode,
  normalizeStudentReference,
} from '@/lib/security/credentials';

/**
 * Clean In-Memory / File-backed Repository Abstraction for Examinations and Submissions.
 * 
 * Provides globalThis caching and local JSON file persistence so that
 * submissions survive Next.js module re-evaluations, route worker transitions,
 * and development server restarts.
 */

interface GlobalStores {
  questionsStore: Map<string, Question>;
  examsStore: Map<string, Exam>;
  submissionsStore: Map<string, ExamSubmission>;
  initialized: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var __codeImpactExamStores: GlobalStores | undefined;
}

if (!global.__codeImpactExamStores) {
  global.__codeImpactExamStores = {
    questionsStore: new Map(),
    examsStore: new Map(),
    submissionsStore: new Map(),
    initialized: false
  };
}

const questionsStore = global.__codeImpactExamStores.questionsStore;
const examsStore = global.__codeImpactExamStores.examsStore;
const submissionsStore = global.__codeImpactExamStores.submissionsStore;

// Persistence file paths
const DATA_DIR = path.resolve(process.cwd(), '.data');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');
const EXAMS_FILE = path.join(DATA_DIR, 'exams.json');

function ensureDataDir(): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    return true;
  } catch {
    return false;
  }
}

function persistSubmissions() {
  if (process.env.VITEST) return;
  try {
    if (ensureDataDir()) {
      const data = JSON.stringify(Array.from(submissionsStore.entries()));
      fs.writeFileSync(SUBMISSIONS_FILE, data, 'utf-8');
    }
  } catch {
    // Graceful in-memory fallback
  }
}

function persistExams() {
  if (process.env.VITEST) return;
  try {
    if (ensureDataDir()) {
      const data = JSON.stringify(Array.from(examsStore.entries()));
      fs.writeFileSync(EXAMS_FILE, data, 'utf-8');
    }
  } catch {
    // Graceful in-memory fallback
  }
}

function loadPersistedData() {
  try {
    if (fs.existsSync(SUBMISSIONS_FILE)) {
      const data = fs.readFileSync(SUBMISSIONS_FILE, 'utf-8');
      const entries: [string, ExamSubmission][] = JSON.parse(data);
      for (const [k, v] of entries) {
        if (!v.studentReference) {
          v.studentReference = v.studentId || generateStudentReference();
        }
        submissionsStore.set(k, v);
      }
    }
  } catch {
    // Ignore invalid or empty file
  }

  try {
    if (fs.existsSync(EXAMS_FILE)) {
      const data = fs.readFileSync(EXAMS_FILE, 'utf-8');
      const entries: [string, Exam][] = JSON.parse(data);
      for (const [k, v] of entries) {
        examsStore.set(k, v);
      }
    }
  } catch {
    // Ignore invalid or empty file
  }
}

// Initialize repository with sample questions and pre-seeded dynamic exam
function seedData() {
  if (questionsStore.size === 0) {
    for (const q of SAMPLE_QUESTIONS) {
      questionsStore.set(q.id, { ...q });
    }
  }

  if (!global.__codeImpactExamStores?.initialized) {
    loadPersistedData();
    if (global.__codeImpactExamStores) {
      global.__codeImpactExamStores.initialized = true;
    }
  }

  // Pre-seed default comprehensive examination if none exists or if outdated (< 54 questions)
  const sampleExamId = 'exam-html-css-foundations';
  const existingDefaultExam = examsStore.get(sampleExamId);
  const existingDefaultQCount = existingDefaultExam?.sections?.reduce((sum, s) => sum + s.questionIds.length, 0) ?? 0;

  if (!existingDefaultExam || existingDefaultQCount < 54 || !existingDefaultExam.sections?.[0]?.marks) {
    
    // Group all 54 approved questions into the 7 authoritative dynamic sections
    const sec1Questions = [
      'HTML-D00-S08-001',
      'HTML-D00-S13-001',
      'HTML-D01-S02-001',
      'HTML-D01-S08-001',
      'HTML-D01-S10-001',
      'HTML-D02-S01-001',
      'HTML-D02-S03-001',
      'HTML-D02-S05-001'
    ].filter(id => questionsStore.has(id));

    const sec2Questions = [
      'HTML-D03-S01-001',
      'HTML-D03-S07-001',
      'HTML-D03-S08-001',
      'HTML-D04-S02-001',
      'HTML-D04-S04-001',
      'HTML-D04-S05-001',
      'HTML-D04-S06-001',
      'HTML-D04-S09-001'
    ].filter(id => questionsStore.has(id));

    const sec3Questions = [
      'CSS-D05-S01-001',
      'CSS-D05-S02-001',
      'CSS-D05-S03-001',
      'CSS-D05-S04-001',
      'CSS-D05-S04-002',
      'CSS-D05-R01-001',
      'CSS-D05-R05-001'
    ].filter(id => questionsStore.has(id));

    const sec4Questions = [
      'CSS-D06-S01-001',
      'CSS-D06-S03-001',
      'CSS-D06-S05-001',
      'CSS-D06-S03-002',
      'CSS-D06-S02-001',
      'CSS-D07-S04-001',
      'CSS-D07-S05-001',
      'CSS-D07-S06-001'
    ].filter(id => questionsStore.has(id));

    const sec5Questions = [
      'CSS-D08-S03-001',
      'CSS-D08-S04-001',
      'CSS-D08-S05-001',
      'CSS-D08-S08-001',
      'CSS-D09-S02-001',
      'CSS-D09-S04-001',
      'CSS-D09-S04-002',
      'CSS-D09-S05-001',
      'CSS-D12-S01-001',
      'CSS-D12-S04-001'
    ].filter(id => questionsStore.has(id));

    const sec6Questions = [
      'CSS-D10-S01-001',
      'CSS-D10-S02-001',
      'CSS-D10-S04-001',
      'CSS-D10-S05-001',
      'CSS-D11-S00-001',
      'CSS-D11-S04-001',
      'CSS-D13-S02-001',
      'CSS-D14-S02-001',
      'CSS-D15-S01-001',
      'CSS-D15-S02-001'
    ].filter(id => questionsStore.has(id));

    const sec7Questions = [
      'HTML-D04-S01-001',
      'CSS-D12-S02-001',
      'CSS-D09-S01-001'
    ].filter(id => questionsStore.has(id));

    const sections: ExamSection[] = [
      {
        id: 'sec-1',
        title: 'Section 1: HTML Fundamentals',
        description: 'Doctype declarations, heading hierarchies, document structure, and basic media elements.',
        instructions: 'Answer all single-choice and multi-select questions. You may navigate freely.',
        questionIds: sec1Questions,
        order: 1
      },
      {
        id: 'sec-2',
        title: 'Section 2: HTML Semantics & Forms',
        description: 'Semantic landmarks, form inputs, label binding, and submit mechanics.',
        instructions: 'Inspect the code snippets and identify binding and semantic roles.',
        questionIds: sec2Questions,
        order: 2
      },
      {
        id: 'sec-3',
        title: 'Section 3: CSS Foundations & Selectors',
        description: 'CSS syntax, external stylesheets, class vs ID selectors, and basic properties.',
        instructions: 'Choose the most accurate selector rules.',
        questionIds: sec3Questions,
        order: 3
      },
      {
        id: 'sec-4',
        title: 'Section 4: Box Model & Display Mechanics',
        description: 'Border-radius, padding vs margin, and block vs inline flow mechanics.',
        instructions: 'Analyze visual outcomes and box calculations.',
        questionIds: sec4Questions,
        order: 4
      },
      {
        id: 'sec-5',
        title: 'Section 5: CSS Layout Systems (Flex & Grid)',
        description: 'Flexbox axes, alignment properties, and inheritance.',
        instructions: 'Determine main vs cross axis behavior and computed styles.',
        questionIds: sec5Questions,
        order: 5
      },
      {
        id: 'sec-6',
        title: 'Section 6: Positioning, Pseudo-Classes & Modern Features',
        description: 'Positioning offsets, focus outlines, and CSS custom properties.',
        instructions: 'Evaluate syntax rules and browser rendering behavior.',
        questionIds: sec6Questions,
        order: 6
      },
      {
        id: 'sec-7',
        title: 'Section 7: Practical Coding Challenges',
        description: 'Interactive HTML/CSS implementation challenges.',
        instructions: 'Write clean semantic HTML and CSS. Use the live sandboxed preview to verify your work before submission.',
        questionIds: sec7Questions,
        order: 7
      }
    ];

    // Populate section marks
    sections.forEach(s => {
      s.marks = s.questionIds.reduce((sum, qId) => {
        const q = questionsStore.get(qId);
        return sum + (q ? q.marks : 0);
      }, 0);
    });

    const allApprovedQIds = sections.flatMap(s => s.questionIds);
    const totalMarks = allApprovedQIds.reduce((sum, qId) => {
      const q = questionsStore.get(qId);
      return sum + (q ? q.marks : 0);
    }, 0);

    const defaultExam: Exam = {
      id: sampleExamId,
      title: 'Code Impact — Frontend Development Assessment (Test)',
      description: 'Comprehensive assessment across 7 dynamically managed sections: HTML fundamentals, semantics, forms, CSS box model, cascade, flexbox, grid, and practical coding challenges.',
      instructions: 'Answer all questions carefully. You may navigate between questions and sections in any order. For practical challenges, use the dual code editors and live preview. Ensure you finalize before the timer expires.',
      durationMinutes: 110,
      passingPercentage: 60,
      allowPartialCredit: false,
      status: 'published',
      sections,
      questionIds: allApprovedQIds,
      totalMarks,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      publishedAt: new Date().toISOString()
    };

    examsStore.set(sampleExamId, defaultExam);
    persistExams();
  }
}

seedData();

export interface CreateExamInput {
  title: string;
  description: string;
  instructions: string;
  durationMinutes: number;
  passingPercentage?: number;
  allowPartialCredit?: boolean;
  status: Exam['status'];
  sections?: ExamSection[];
  questionIds?: string[];
}

export const ExamRepository = {
  // Questions
  getAllQuestions(): Question[] {
    seedData();
    return Array.from(questionsStore.values());
  },

  getApprovedQuestions(): Question[] {
    seedData();
    return Array.from(questionsStore.values()).filter(q => q.status === 'approved');
  },

  getQuestionById(id: string): Question | undefined {
    seedData();
    return questionsStore.get(id);
  },

  // Examinations
  listExams(): Exam[] {
    seedData();
    return Array.from(examsStore.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  getExamById(id: string): Exam | undefined {
    seedData();
    return examsStore.get(id);
  },

  getExam(id: string): Exam | undefined {
    return this.getExamById(id);
  },

  createExam(data: CreateExamInput): Exam {
    seedData();
    const id = `exam-${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    let sections: ExamSection[];
    let allQuestionIds: string[];

    if (data.sections && Array.isArray(data.sections) && data.sections.length > 0) {
      sections = data.sections;
      allQuestionIds = sections.flatMap(s => s.questionIds);
    } else if (data.questionIds && Array.isArray(data.questionIds)) {
      allQuestionIds = data.questionIds;
      sections = [
        {
          id: 'sec-general',
          title: 'General Assessment',
          order: 1,
          questionIds: data.questionIds
        }
      ];
    } else {
      throw new Error('Examination must contain at least one section or question list.');
    }

    // Verify all question IDs exist and are approved
    for (const qId of allQuestionIds) {
      const q = questionsStore.get(qId);
      if (!q) {
        throw new Error(`Question ${qId} does not exist.`);
      }
      if (q.status !== 'approved') {
        throw new Error(`Question ${qId} is not approved and cannot be added to an exam.`);
      }
    }

    const totalMarks = allQuestionIds.reduce((sum, qId) => {
      const q = questionsStore.get(qId);
      return sum + (q ? q.marks : 0);
    }, 0);

    const populatedSections: ExamSection[] = sections.map((s, idx) => ({
      ...s,
      order: s.order ?? (idx + 1),
      marks: s.marks !== undefined ? s.marks : s.questionIds.reduce((sum, qId) => {
        const q = questionsStore.get(qId);
        return sum + (q ? q.marks : 0);
      }, 0)
    }));

    const exam: Exam = {
      id,
      title: data.title,
      description: data.description,
      instructions: data.instructions,
      durationMinutes: data.durationMinutes,
      passingPercentage: data.passingPercentage,
      allowPartialCredit: data.allowPartialCredit ?? false,
      status: data.status,
      sections: populatedSections,
      questionIds: allQuestionIds,
      totalMarks,
      createdAt: now,
      updatedAt: now,
      publishedAt: data.status === 'published' ? now : undefined
    };

    examsStore.set(id, exam);
    persistExams();
    return exam;
  },

  publishExam(id: string): Exam {
    seedData();
    const exam = examsStore.get(id);
    if (!exam) {
      throw new Error(`Examination ${id} not found.`);
    }
    const qIds = getAllQuestionIds(exam);
    if (qIds.length === 0) {
      throw new Error('Cannot publish an examination with no questions.');
    }

    const updated: Exam = {
      ...exam,
      status: 'published',
      publishedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    examsStore.set(id, updated);
    persistExams();
    return updated;
  },

  /**
   * Returns sanitized student session payload for an active exam.
   * STRICT SECURITY: correctAnswer, explanation, and option isCorrect are stripped.
   * For 'ordering' questions, canonical sequence is stripped and items are scrambled.
   */
  getStudentExamPayload(examId: string): StudentExamSession | null {
    seedData();
    const exam = examsStore.get(examId);
    if (!exam || exam.status !== 'published') {
      return null;
    }

    const allQIds = getAllQuestionIds(exam);
    const sanitizedQuestions: SanitizedQuestion[] = [];
    for (const qId of allQIds) {
      const q = questionsStore.get(qId);
      if (!q) continue;

      // Scramble ordering items so initial sequence is never the canonical answer
      let sanitizedOrdering: Array<{ id: string; text: string }> | undefined;
      if (q.orderingItems && q.orderingItems.length > 0) {
        sanitizedOrdering = [...q.orderingItems].reverse().map(item => ({
          id: item.id,
          text: item.text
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
        options: q.options?.map(o => ({ id: o.id, text: o.text })), // isCorrect stripped
        matchingPairs: q.matchingPairs?.map(m => ({ id: m.id, left: m.left, right: m.right })),
        orderingItems: sanitizedOrdering,
        starterCode: q.starterCode,
        practicalCriteria: q.practicalCriteria?.map(c => ({ id: c.id, description: c.description, marks: c.marks }))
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
      questions: sanitizedQuestions
    };
  },

  // Student Submissions & State
  startSubmission(examId: string, details: StudentDetails): ExamSubmission & { accessCode: string; isExistingAttempt?: boolean } {
    seedData();
    const exam = examsStore.get(examId);
    if (!exam || exam.status !== 'published') {
      throw new Error('Examination is not available for submission.');
    }

    if (!details.studentName || details.studentName.trim().length === 0) {
      throw new Error('Student name is required to begin the examination.');
    }

    // Idempotent retry check: if clientAttemptKey provided, return active attempt to prevent duplicate attempts
    if (details.clientAttemptKey) {
      for (const existing of submissionsStore.values()) {
        if (
          existing.examId === examId &&
          existing.clientAttemptKey === details.clientAttemptKey &&
          existing.status === 'in_progress'
        ) {
          return {
            ...existing,
            accessCode: '',
            isExistingAttempt: true,
          };
        }
      }
    }

    // Cryptographically secure Student Reference Number generation with collision retry
    let studentReference = '';
    const MAX_COLLISION_RETRIES = 15;
    for (let i = 0; i < MAX_COLLISION_RETRIES; i++) {
      const candidate = generateStudentReference();
      let collision = false;
      for (const s of submissionsStore.values()) {
        if (s.studentReference === candidate) {
          collision = true;
          break;
        }
      }
      if (!collision) {
        studentReference = candidate;
        break;
      }
    }

    if (!studentReference) {
      throw new Error('Failed to generate unique Student Reference Number. Please retry.');
    }

    // Cryptographically secure Private Access Code and memory-hard scrypt hash
    const accessCode = generatePrivateAccessCode();
    const { hash: accessCodeHash, salt: accessCodeSalt } = hashAccessCode(accessCode);

    const submissionId = `sub-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date();
    const deadline = new Date(now.getTime() + exam.durationMinutes * 60 * 1000);

    const submission: ExamSubmission = {
      id: submissionId,
      examId,
      studentReference,
      studentName: details.studentName.trim(),
      studentEmail: details.studentEmail?.trim(),
      studentId: studentReference, // mirrored for report backward compatibility
      clientAttemptKey: details.clientAttemptKey,
      accessCodeHash,
      accessCodeSalt,
      startedAt: now.toISOString(),
      deadlineAt: deadline.toISOString(),
      answers: {},
      status: 'in_progress',
      totalMarks: exam.totalMarks
    };

    submissionsStore.set(submissionId, submission);
    persistSubmissions();

    // Plaintext accessCode is returned strictly in the ephemeral response for one-time candidate display.
    // It is NEVER stored in submissionsStore or persisted files.
    return {
      ...submission,
      accessCode,
    };
  },

  getSubmissionByReference(studentReference: string): ExamSubmission | undefined {
    seedData();
    const normalized = normalizeStudentReference(studentReference);
    for (const sub of submissionsStore.values()) {
      if (normalizeStudentReference(sub.studentReference || sub.studentId || '') === normalized) {
        return sub;
      }
    }
    return undefined;
  },

  getSubmission(submissionId: string): ExamSubmission | undefined {
    let sub = submissionsStore.get(submissionId);
    if (!sub) {
      loadPersistedData();
      sub = submissionsStore.get(submissionId);
    }
    return sub;
  },

  saveAnswer(submissionId: string, answer: { questionId: string; value: any; markedForReview?: boolean }): ExamSubmission {
    let sub = submissionsStore.get(submissionId);
    if (!sub) {
      loadPersistedData();
      sub = submissionsStore.get(submissionId);
    }
    if (!sub) {
      throw new Error(`Submission ${submissionId} not found.`);
    }

    if (sub.status !== 'in_progress') {
      throw new Error('Cannot update answers for an already submitted examination.');
    }

    // Check server authoritative deadline (with 60s network grace period)
    const now = new Date();
    const deadline = new Date(sub.deadlineAt);
    if (now.getTime() > deadline.getTime() + 60 * 1000) {
      throw new Error('Examination submission deadline has elapsed.');
    }

    sub.answers[answer.questionId] = {
      questionId: answer.questionId,
      value: answer.value,
      markedForReview: answer.markedForReview
    };

    submissionsStore.set(submissionId, sub);
    persistSubmissions();
    return sub;
  },

  finalizeSubmission(submissionId: string): { submission: ExamSubmission; report: any } {
    seedData();
    let sub = submissionsStore.get(submissionId);
    if (!sub) {
      loadPersistedData();
      sub = submissionsStore.get(submissionId);
    }
    if (!sub) {
      throw new Error(`Submission ${submissionId} not found.`);
    }

    if (sub.status === 'submitted' || sub.status === 'evaluated') {
      throw new Error('This examination has already been submitted.');
    }

    const exam = examsStore.get(sub.examId);
    if (!exam) {
      throw new Error(`Examination ${sub.examId} not found.`);
    }

    const now = new Date();
    const started = new Date(sub.startedAt);
    const timeUsedSeconds = Math.max(1, Math.round((now.getTime() - started.getTime()) / 1000));

    // Retrieve original canonical questions with answers across all sections
    const allQIds = getAllQuestionIds(exam);
    const canonicalQuestions: Question[] = [];
    for (const qId of allQIds) {
      const q = questionsStore.get(qId);
      if (q) canonicalQuestions.push(q);
    }

    // Evaluate answers deterministically using Question Engine
    const studentAnswersList = Object.values(sub.answers);
    const report = evaluateSubmission(canonicalQuestions, studentAnswersList, {
      submissionId,
      examId: exam.id,
      studentName: sub.studentName,
      studentEmail: sub.studentEmail,
      studentId: sub.studentId,
      studentReference: sub.studentReference,
      passingPercentage: exam.passingPercentage,
      practicalGrades: sub.practicalGrades,
      sections: exam.sections
    });

    sub.submittedAt = now.toISOString();
    sub.status = 'evaluated';
    sub.evaluationStatus = report.evaluationStatus;
    sub.isPendingReview = report.isPendingReview;
    sub.timeUsedSeconds = timeUsedSeconds;
    sub.marksObtained = report.marksObtained;
    sub.autoMarksObtained = report.autoMarksObtained;
    sub.manualMarksObtained = report.manualMarksObtained;
    sub.percentage = report.percentage;
    sub.passed = report.passed;

    submissionsStore.set(submissionId, sub);
    persistSubmissions();
    return { submission: sub, report };
  },

  gradePracticalQuestion(
    submissionId: string,
    questionId: string,
    criteriaMarks: Record<string, number>,
    feedback?: string
  ): { submission: ExamSubmission; report: any } {
    seedData();
    let sub = submissionsStore.get(submissionId);
    if (!sub) {
      loadPersistedData();
      sub = submissionsStore.get(submissionId);
    }
    if (!sub) {
      throw new Error(`Submission ${submissionId} not found.`);
    }

    const q = questionsStore.get(questionId);
    if (!q || q.type !== 'practical') {
      throw new Error(`Question ${questionId} is not a practical question.`);
    }

    // Validate marks against criteria limits
    const criteriaList = q.practicalCriteria || [];
    let totalAwarded = 0;

    for (const c of criteriaList) {
      const awarded = criteriaMarks[c.id] ?? 0;
      if (typeof awarded !== 'number' || isNaN(awarded) || awarded < 0) {
        throw new Error(`Invalid mark for criterion "${c.description}". Must be a non-negative number.`);
      }
      if (awarded > c.marks) {
        throw new Error(`Awarded mark (${awarded}) exceeds maximum criterion marks (${c.marks}) for "${c.description}".`);
      }
      totalAwarded += awarded;
    }

    if (totalAwarded > q.marks) {
      throw new Error(`Total awarded marks (${totalAwarded}) exceed question marks (${q.marks}).`);
    }

    if (!sub.practicalGrades) {
      sub.practicalGrades = {};
    }

    sub.practicalGrades[questionId] = {
      questionId,
      criteriaMarks,
      marksAwarded: totalAwarded,
      maxMarks: q.marks,
      feedback: feedback?.trim() || undefined,
      gradedAt: new Date().toISOString()
    };

    // Re-evaluate submission with updated manual grade
    const exam = examsStore.get(sub.examId)!;
    const allQIds = getAllQuestionIds(exam);
    const canonicalQuestions: Question[] = [];
    for (const qId of allQIds) {
      const examQ = questionsStore.get(qId);
      if (examQ) canonicalQuestions.push(examQ);
    }

    const report = evaluateSubmission(canonicalQuestions, Object.values(sub.answers), {
      submissionId,
      examId: exam.id,
      studentName: sub.studentName,
      studentEmail: sub.studentEmail,
      studentId: sub.studentId,
      studentReference: sub.studentReference,
      passingPercentage: exam.passingPercentage,
      practicalGrades: sub.practicalGrades,
      sections: exam.sections
    });

    sub.marksObtained = report.marksObtained;
    sub.autoMarksObtained = report.autoMarksObtained;
    sub.manualMarksObtained = report.manualMarksObtained;
    sub.percentage = report.percentage;
    sub.passed = report.passed;
    sub.evaluationStatus = report.evaluationStatus;
    sub.isPendingReview = report.isPendingReview;

    submissionsStore.set(submissionId, sub);
    persistSubmissions();
    return { submission: sub, report };
  },

  finalizeGrading(submissionId: string): ExamSubmission {
    seedData();
    let sub = submissionsStore.get(submissionId);
    if (!sub) {
      loadPersistedData();
      sub = submissionsStore.get(submissionId);
    }
    if (!sub) {
      throw new Error(`Submission ${submissionId} not found.`);
    }

    const exam = examsStore.get(sub.examId);
    if (!exam) {
      throw new Error(`Examination ${sub.examId} not found.`);
    }

    // Verify all practical questions in the exam have been reviewed
    const allQIds = getAllQuestionIds(exam);
    const practicalQuestions = allQIds
      .map(id => questionsStore.get(id))
      .filter((q): q is Question => q?.type === 'practical');

    const gradedQuestionIds = Object.keys(sub.practicalGrades || {});
    const unreviewed = practicalQuestions.filter(q => !gradedQuestionIds.includes(q.id));

    if (unreviewed.length > 0) {
      throw new Error(`Cannot finalize evaluation. ${unreviewed.length} practical challenge(s) remain unreviewed.`);
    }

    sub.evaluationStatus = 'ready_to_publish';
    sub.isPendingReview = false;
    sub.finalizedAt = new Date().toISOString();
    submissionsStore.set(submissionId, sub);
    persistSubmissions();
    return sub;
  },

  publishResult(submissionId: string): ExamSubmission {
    seedData();
    let sub = submissionsStore.get(submissionId);
    if (!sub) {
      loadPersistedData();
      sub = submissionsStore.get(submissionId);
    }
    if (!sub) {
      throw new Error(`Submission ${submissionId} not found.`);
    }

    if (sub.isPendingReview) {
      throw new Error('Cannot publish result while practical questions are pending review.');
    }

    const exam = examsStore.get(sub.examId);
    if (!exam) {
      throw new Error(`Examination ${sub.examId} not found.`);
    }

    const allQIds = getAllQuestionIds(exam);
    const practicalQuestions = allQIds
      .map(id => questionsStore.get(id))
      .filter((q): q is Question => q?.type === 'practical');

    if (
      practicalQuestions.length > 0 &&
      sub.evaluationStatus !== 'ready_to_publish' &&
      sub.evaluationStatus !== 'published' &&
      sub.evaluationStatus !== 'finalized'
    ) {
      throw new Error('Practical evaluation must be finalized before publishing.');
    }

    sub.evaluationStatus = 'published';
    sub.publishedAt = new Date().toISOString();
    sub.resultVersion = sub.resultVersion || 1;
    submissionsStore.set(submissionId, sub);
    persistSubmissions();
    return sub;
  },

  reopenResult(submissionId: string, reason?: string): ExamSubmission {
    seedData();
    let sub = submissionsStore.get(submissionId);
    if (!sub) {
      loadPersistedData();
      sub = submissionsStore.get(submissionId);
    }
    if (!sub) {
      throw new Error(`Submission ${submissionId} not found.`);
    }

    sub.evaluationStatus = 'under_review';
    sub.resultVersion = (sub.resultVersion || 1) + 1;
    submissionsStore.set(submissionId, sub);
    persistSubmissions();
    return sub;
  },

  regenerateAccessCode(submissionId: string): { submission: ExamSubmission; newAccessCode: string } {
    seedData();
    let sub = submissionsStore.get(submissionId);
    if (!sub) {
      loadPersistedData();
      sub = submissionsStore.get(submissionId);
    }
    if (!sub) {
      throw new Error(`Submission ${submissionId} not found.`);
    }

    const newAccessCode = generatePrivateAccessCode();
    const { hash, salt } = hashAccessCode(newAccessCode);
    sub.accessCodeHash = hash;
    sub.accessCodeSalt = salt;

    submissionsStore.set(submissionId, sub);
    persistSubmissions();

    return {
      submission: sub,
      newAccessCode,
    };
  },

  getEvaluationReport(submissionId: string): any {
    seedData();
    let sub = submissionsStore.get(submissionId);
    if (!sub) {
      loadPersistedData();
      sub = submissionsStore.get(submissionId);
    }
    if (!sub) {
      throw new Error(`Submission ${submissionId} not found.`);
    }

    const exam = examsStore.get(sub.examId)!;
    const allQIds = getAllQuestionIds(exam);
    const canonicalQuestions: Question[] = [];
    for (const qId of allQIds) {
      const q = questionsStore.get(qId);
      if (q) canonicalQuestions.push(q);
    }

    return evaluateSubmission(canonicalQuestions, Object.values(sub.answers), {
      submissionId,
      examId: exam.id,
      studentName: sub.studentName,
      studentEmail: sub.studentEmail,
      studentId: sub.studentId,
      studentReference: sub.studentReference,
      passingPercentage: exam.passingPercentage,
      practicalGrades: sub.practicalGrades,
      sections: exam.sections
    });
  },

  listAllSubmissions(): ExamSubmission[] {
    seedData();
    return Array.from(submissionsStore.values()).sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  },

  listSubmissionsForExam(examId: string): ExamSubmission[] {
    seedData();
    return Array.from(submissionsStore.values()).filter(s => s.examId === examId);
  },

  resetSubmissions(): void {
    submissionsStore.clear();
    persistSubmissions();
  },

  resetExamsToDefault(): void {
    seedData();
    const defaultExam = examsStore.get('exam-html-css-foundations');
    examsStore.clear();
    if (defaultExam) {
      defaultExam.title = 'Code Impact — Frontend Development Assessment (Test)';
      examsStore.set('exam-html-css-foundations', defaultExam);
    }
    persistExams();
  }
};
