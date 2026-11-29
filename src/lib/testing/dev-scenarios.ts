import { ExamRepository } from '@/lib/data/exam-repository';
import { Question } from '@/types/question';

export interface SeededScenarioSummary {
  studentName: string;
  studentEmail: string;
  studentReference: string;
  accessCode: string;
  scenario: 'A' | 'B' | 'C';
  scenarioLabel: string;
  scenarioDescription: string;
  submissionId: string;
  evaluationStatus: string;
  objectiveAnswered: number;
  objectiveCorrect: number;
  objectiveUnanswered: number;
  autoMarksObtained: number;
  manualMarksObtained?: number;
  marksObtained: number;
  totalMarks: number;
  percentage: number;
  passed?: boolean;
}

const COMPLETED_PRACTICAL_ANSWERS: Record<string, { html: string; css: string }> = {
  'HTML-D02-S04-001': {
    html: `<section class="resource-box">\n  <h2>Study Links</h2>\n  <ul>\n    <li><a href="html.html">HTML Guide</a></li>\n    <li><a href="css.html">CSS Guide</a></li>\n  </ul>\n</section>`,
    css: `.resource-box {\n  font-family: sans-serif;\n  padding: 16px;\n  border: 1px solid #cbd5e1;\n  max-width: 320px;\n}`,
  },
  'HTML-D04-S02-002': {
    html: `<form class="newsletter-form">\n  <h3>Join Batch Updates</h3>\n  <label for="student-email">Email Address</label>\n  <input id="student-email" type="email" placeholder="Enter email" required>\n  <button type="submit">Subscribe</button>\n</form>`,
    css: `.newsletter-form {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  max-width: 280px;\n  font-family: sans-serif;\n}\n\ninput, button {\n  padding: 8px;\n  font-size: 14px;\n}`,
  },
  'CSS-D06-S03-003': {
    html: `<div class="notice-card">\n  <h3>Exam Reminder</h3>\n  <p>Check your HTML tags and CSS selectors carefully.</p>\n</div>`,
    css: `.notice-card {\n  background-color: #f1f5f9;\n  width: 280px;\n  font-family: sans-serif;\n  padding: 20px;\n  border: 2px solid black;\n  border-radius: 12px;\n  margin: 16px;\n}`,
  },
  'CSS-D09-S04-003': {
    html: `<div class="action-bar">\n  <button class="btn">Save</button>\n  <button class="btn">Preview</button>\n</div>`,
    css: `.action-bar {\n  height: 120px;\n  border: 1px dashed #94a3b8;\n  display: flex;\n  justify-content: center;\n  align-items: center;\n  gap: 16px;\n}\n\n.btn {\n  padding: 8px 16px;\n}`,
  },
  'CSS-D12-S02-002': {
    html: `<div class="layout">\n  <div class="main">Main Content</div>\n  <div class="sidebar">Sidebar</div>\n</div>`,
    css: `.layout {\n  font-family: sans-serif;\n  display: grid;\n  grid-template-columns: 2fr 1fr;\n  gap: 16px;\n}\n\n.main {\n  background-color: #dbeafe;\n  padding: 20px;\n}\n\n.sidebar {\n  background-color: #dcfce7;\n  padding: 20px;\n}`,
  },
};

const PENDING_PRACTICAL_ANSWERS: Record<string, { html: string; css: string }> = {
  'HTML-D02-S04-001': COMPLETED_PRACTICAL_ANSWERS['HTML-D02-S04-001'],
  'HTML-D04-S02-002': {
    html: `<form class="newsletter-form">\n  <h3>Join Batch Updates</h3>\n  <label for="student-email">Email Address</label>\n  <input id="student-email" type="email" placeholder="Enter email">\n  <button type="submit">Subscribe</button>\n</form>`,
    css: COMPLETED_PRACTICAL_ANSWERS['HTML-D04-S02-002'].css,
  },
  'CSS-D06-S03-003': COMPLETED_PRACTICAL_ANSWERS['CSS-D06-S03-003'],
  'CSS-D09-S04-003': {
    html: COMPLETED_PRACTICAL_ANSWERS['CSS-D09-S04-003'].html,
    css: `.action-bar {\n  height: 120px;\n  border: 1px dashed #94a3b8;\n  display: flex;\n  justify-content: center;\n  gap: 16px;\n}\n\n.btn {\n  padding: 8px 16px;\n}`,
  },
  'CSS-D12-S02-002': COMPLETED_PRACTICAL_ANSWERS['CSS-D12-S02-002'],
};

const MIXED_PRACTICAL_ANSWERS: Record<string, { html: string; css: string }> = {
  'HTML-D02-S04-001': {
    html: `<section class="resource-box">\n  <h2>Study Links</h2>\n  <ul>\n    <li><a href="html.html">HTML Guide</a></li>\n    <li>CSS Guide</li>\n  </ul>\n</section>`,
    css: COMPLETED_PRACTICAL_ANSWERS['HTML-D02-S04-001'].css,
  },
  'HTML-D04-S02-002': {
    html: `<form class="newsletter-form">\n  <h3>Join Batch Updates</h3>\n  <label>Email Address</label>\n  <input type="text" placeholder="Enter email">\n  <button>Subscribe</button>\n</form>`,
    css: COMPLETED_PRACTICAL_ANSWERS['HTML-D04-S02-002'].css,
  },
  'CSS-D06-S03-003': {
    html: `<div class="notice-card">\n  <h3>Exam Reminder</h3>\n  <p>Check your HTML tags and CSS selectors carefully.</p>\n</div>`,
    css: `.notice-card {\n  background-color: #f1f5f9;\n  width: 280px;\n  font-family: sans-serif;\n  padding: 20px;\n  border: 2px solid black;\n}`,
  },
  'CSS-D09-S04-003': {
    html: `<div class="action-bar">\n  <button class="btn">Save</button>\n  <button class="btn">Preview</button>\n</div>`,
    css: `.action-bar {\n  height: 120px;\n  border: 1px dashed #94a3b8;\n  display: flex;\n  justify-content: center;\n}\n\n.btn {\n  padding: 8px 16px;\n}`,
  },
  'CSS-D12-S02-002': {
    html: `<div class="layout">\n  <div class="main">Main Content</div>\n  <div class="sidebar">Sidebar</div>\n</div>`,
    css: `.layout {\n  font-family: sans-serif;\n  display: grid;\n  grid-template-columns: 1fr 1fr;\n}\n\n.main {\n  background-color: #dbeafe;\n  padding: 20px;\n}\n\n.sidebar {\n  background-color: #dcfce7;\n  padding: 20px;\n}`,
  },
};

function buildWrongObjectiveValue(question: Question): unknown {
  if (question.options && question.options.length > 0) {
    if (question.type === 'multi-select' && Array.isArray(question.correctAnswer)) {
      const wrongOpt = question.options.find(
        (opt) => !(question.correctAnswer as string[]).includes(opt.id)
      );
      return [wrongOpt ? wrongOpt.id : question.options[0].id];
    }
    const wrong = question.options.find((opt) => opt.id !== question.correctAnswer);
    return wrong ? wrong.id : question.options[0].id;
  }

  if (question.type === 'ordering' && Array.isArray(question.correctAnswer)) {
    return [...question.correctAnswer].reverse();
  }

  if (question.type === 'matching') {
    return {};
  }

  return 'span { display: inline; }';
}

interface ScenarioDefinition {
  studentName: string;
  studentEmail: string;
  scenario: 'A' | 'B' | 'C';
  scenarioLabel: string;
  scenarioDescription: string;
  incorrectIndices: number[];
  unansweredIndices: number[];
  practicalAnswers: Record<string, { html: string; css: string }>;
  practicalGrades?: Record<string, { criteria: Record<string, number>; feedback: string }>;
  shouldFinalize?: boolean;
  shouldPublish?: boolean;
}

const SCENARIO_DEFINITIONS: ScenarioDefinition[] = [
  {
    studentName: 'Aarav Sharma',
    studentEmail: 'aarav.sharma@example.com',
    scenario: 'A',
    scenarioLabel: 'Completed Student',
    scenarioDescription: 'Completed exam with strong objective mix, all 5 practicals graded, and published result.',
    // 26/30 objective correct, 4 incorrect, 0 unanswered
    incorrectIndices: [4, 11, 18, 25],
    unansweredIndices: [],
    practicalAnswers: COMPLETED_PRACTICAL_ANSWERS,
    practicalGrades: {
      'HTML-D02-S04-001': {
        criteria: { 'crit-1': 1, 'crit-2': 2, 'crit-3': 2 },
        feedback: 'Clean semantic <ul> list with exact HTML Guide and CSS Guide anchors.',
      },
      'HTML-D04-S02-002': {
        criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 2 },
        feedback: 'Proper label-for/input-id binding, email input attributes, and submit button.',
      },
      'CSS-D06-S03-003': {
        criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 1, 'crit-4': 1 },
        feedback: 'Accurate padding, border, border-radius, and margin on .notice-card.',
      },
      'CSS-D09-S04-003': {
        criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 2 },
        feedback: 'Proper Flexbox dual-axis centering with 16px button gap.',
      },
      'CSS-D12-S02-002': {
        criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 2 },
        feedback: 'Strong Grid structure using 2fr 1fr columns and 16px gap.',
      },
    },
    shouldFinalize: true,
    shouldPublish: true,
  },
  {
    studentName: 'Priya Nair',
    studentEmail: 'priya.nair@example.com',
    scenario: 'B',
    scenarioLabel: 'Pending Practical Evaluation',
    scenarioDescription: 'Mixed objective answers (including 5 unanswered) and submitted practicals awaiting instructor evaluation.',
    // 17/30 correct, 8 incorrect, 5 unanswered
    incorrectIndices: [2, 6, 9, 13, 17, 20, 23, 27],
    unansweredIndices: [5, 12, 19, 24, 29],
    practicalAnswers: PENDING_PRACTICAL_ANSWERS,
  },
  {
    studentName: 'Rohan Verma',
    studentEmail: 'rohan.verma@example.com',
    scenario: 'C',
    scenarioLabel: 'Mixed Performance',
    scenarioDescription: 'Realistic mixed objective accuracy with partial practical rubric marks and published feedback.',
    // 18/30 correct, 10 incorrect, 2 unanswered
    incorrectIndices: [1, 3, 7, 10, 14, 16, 21, 22, 26, 28],
    unansweredIndices: [8, 15],
    practicalAnswers: MIXED_PRACTICAL_ANSWERS,
    practicalGrades: {
      'HTML-D02-S04-001': {
        criteria: { 'crit-1': 1, 'crit-2': 1, 'crit-3': 1 },
        feedback: 'Used <ul> and <li> tags, but second list item was missing an <a> link tag.',
      },
      'HTML-D04-S02-002': {
        criteria: { 'crit-1': 0, 'crit-2': 1, 'crit-3': 2 },
        feedback: 'Submitted placeholder button works, but omitted label for/id binding and type="email" required.',
      },
      'CSS-D06-S03-003': {
        criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 0, 'crit-4': 0 },
        feedback: 'Padding and solid black border applied; missing border-radius and outer margin.',
      },
      'CSS-D09-S04-003': {
        criteria: { 'crit-1': 2, 'crit-2': 1, 'crit-3': 0 },
        feedback: 'Enabled Flexbox and centered horizontally, but omitted align-items: center and 16px gap.',
      },
      'CSS-D12-S02-002': {
        criteria: { 'crit-1': 2, 'crit-2': 1, 'crit-3': 0 },
        feedback: 'Grid enabled cleanly, but used 1fr 1fr columns instead of 2fr 1fr and omitted gap.',
      },
    },
    shouldFinalize: true,
    shouldPublish: true,
  },
];

/**
 * Seeds exactly three realistic development scenarios into ExamRepository.
 * Refuses to run in production environments (`NODE_ENV === 'production'`).
 */
export async function seedThreeDevelopmentScenarios(): Promise<SeededScenarioSummary[]> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed development test scenarios in production environment.');
  }

  await ExamRepository.resetSubmissions();
  await ExamRepository.resetExamsToDefault();

  const EXAM_ID = 'exam-html-css-foundations';
  const exam = await ExamRepository.getExam(EXAM_ID);
  if (!exam) {
    throw new Error(`Default examination "${EXAM_ID}" could not be loaded.`);
  }

  const allQIds = exam.sections.flatMap((s) => s.questionIds);
  const practicalSection = exam.sections.find((s) => s.order === 7 || s.title.includes('Practical'));
  const practicalQIds = practicalSection?.questionIds || [
    'HTML-D02-S04-001',
    'HTML-D04-S02-002',
    'CSS-D06-S03-003',
    'CSS-D09-S04-003',
    'CSS-D12-S02-002',
  ];

  const objectiveQuestions: Question[] = [];
  for (const qId of allQIds) {
    if (!practicalQIds.includes(qId)) {
      const q = await ExamRepository.getQuestionById(qId);
      if (q) objectiveQuestions.push(q);
    }
  }

  const summaries: SeededScenarioSummary[] = [];

  for (let idx = 0; idx < SCENARIO_DEFINITIONS.length; idx++) {
    const def = SCENARIO_DEFINITIONS[idx];
    const startResult = await ExamRepository.startSubmission(EXAM_ID, {
      studentName: def.studentName,
      studentEmail: def.studentEmail,
      clientAttemptKey: `dev-scenario-${def.scenario.toLowerCase()}-${idx + 1}`,
    });

    const submissionId = startResult.id;
    const wrongSet = new Set(def.incorrectIndices);
    const skipSet = new Set(def.unansweredIndices);

    let objectiveAnswered = 0;
    let objectiveCorrect = 0;
    let objectiveUnanswered = 0;

    for (let qIdx = 0; qIdx < objectiveQuestions.length; qIdx++) {
      const q = objectiveQuestions[qIdx];
      if (skipSet.has(qIdx)) {
        objectiveUnanswered++;
        continue;
      }

      objectiveAnswered++;
      const isCorrect = !wrongSet.has(qIdx);
      if (isCorrect) objectiveCorrect++;

      await ExamRepository.saveAnswer(submissionId, {
        questionId: q.id,
        value: isCorrect ? q.correctAnswer : buildWrongObjectiveValue(q),
      });
    }

    for (const pId of practicalQIds) {
      const pAns = def.practicalAnswers[pId] ?? { html: '', css: '' };
      await ExamRepository.saveAnswer(submissionId, {
        questionId: pId,
        value: pAns,
      });
    }

    await ExamRepository.finalizeSubmission(submissionId);

    if (def.practicalGrades) {
      for (const [qId, gradeData] of Object.entries(def.practicalGrades)) {
        await ExamRepository.gradePracticalQuestion(
          submissionId,
          qId,
          gradeData.criteria,
          gradeData.feedback
        );
      }
    }

    if (def.shouldFinalize) {
      await ExamRepository.finalizeGrading(submissionId);
    }

    if (def.shouldPublish) {
      await ExamRepository.publishResult(submissionId);
    }

    const currentSub = (await ExamRepository.getSubmission(submissionId))!;

    summaries.push({
      studentName: currentSub.studentName,
      studentEmail: currentSub.studentEmail || def.studentEmail,
      studentReference: startResult.studentReference || '',
      accessCode: startResult.accessCode,
      scenario: def.scenario,
      scenarioLabel: def.scenarioLabel,
      scenarioDescription: def.scenarioDescription,
      submissionId,
      evaluationStatus: currentSub.evaluationStatus || 'needs_manual_review',
      objectiveAnswered,
      objectiveCorrect,
      objectiveUnanswered,
      autoMarksObtained: currentSub.autoMarksObtained ?? 0,
      manualMarksObtained: currentSub.manualMarksObtained,
      marksObtained: currentSub.marksObtained ?? 0,
      totalMarks: currentSub.totalMarks,
      percentage: currentSub.percentage ?? 0,
      passed: currentSub.passed,
    });
  }

  return summaries;
}
