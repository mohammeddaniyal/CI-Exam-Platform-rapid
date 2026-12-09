import {
  Question,
  PracticalCriterion,
  StudentAnswer,
  QuestionEvaluationResult,
  SubmissionEvaluationReport,
  QuestionDomain
} from '../../types/question';
import { PracticalGradeRecord, ExamSection } from '../../types/exam';

function sanitizePracticalDisplayValue(value: StudentAnswer['value']): { html: string; css: string } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { html: '', css: '' };
  }
  const html = typeof (value as { html?: unknown }).html === 'string'
    ? (value as { html: string }).html
    : '';
  const css = typeof (value as { css?: unknown }).css === 'string'
    ? (value as { css: string }).css
    : '';
  return { html, css };
}

function isPracticalValueEmpty(value: StudentAnswer['value']): boolean {
  const { html, css } = sanitizePracticalDisplayValue(value);
  return !html.trim() && !css.trim();
}

function isStudentAnswerEmpty(answer?: StudentAnswer, questionType?: Question['type']): boolean {
  if (!answer || answer.value === undefined || answer.value === null || answer.value === '') {
    return true;
  }
  if (Array.isArray(answer.value)) {
    return answer.value.length === 0;
  }
  if (questionType === 'practical') {
    return isPracticalValueEmpty(answer.value);
  }
  if (questionType === 'descriptive') {
    return typeof answer.value !== 'string' || answer.value.trim().length === 0;
  }
  if (typeof answer.value === 'object') {
    return Object.keys(answer.value).length === 0;
  }
  return false;
}

function scorePracticalCriteria(
  criteriaList: PracticalCriterion[],
  criteriaAwardMap: Record<string, number>,
  marksAvailable: number
) {
  let totalAwarded = 0;
  const criterionResults = criteriaList.map(c => {
    const awarded = Math.min(c.marks, Math.max(0, criteriaAwardMap[c.id] ?? 0));
    totalAwarded += awarded;
    return {
      criterionId: c.id,
      ...(c.title ? { title: c.title } : {}),
      description: c.description,
      marksAwarded: awarded,
      maxMarks: c.marks
    };
  });
  totalAwarded = Math.min(marksAvailable, totalAwarded);
  return { totalAwarded, criterionResults };
}

/**
 * Normalizes text for code completion and predicted output string comparisons.
 * Trims, lowercases, standardizes quotes, collapses consecutive whitespace,
 * and strips trailing semicolons where appropriate.
 */
export function normalizeCodeText(input: string): string {
  if (!input) return '';
  return input
    .trim()
    .toLowerCase()
    .replace(/;+\s*$/, '')              // Strip trailing semicolons first
    .replace(/["']/g, '"')              // Standardize quotes
    .replace(/\s*([{}():;,=])\s*/g, '$1') // Standardize around brackets, parens, colons, commas
    .replace(/\s+/g, ' ')               // Collapse multiple whitespace
    .trim();
}

/**
 * Evaluates an individual question deterministically based on its approved type.
 */
export function evaluateAnswer(
  question: Question,
  answer?: StudentAnswer,
  practicalGrade?: PracticalGradeRecord
): QuestionEvaluationResult {
  const marksAvailable = question.marks;
  const isPractical = question.type === 'practical';
  const isDescriptive = question.type === 'descriptive';
  const isManual = isPractical || isDescriptive;
  const gradingType: 'auto' | 'manual' = isManual ? 'manual' : 'auto';

  // Handle unanswered / empty submissions cleanly while preserving manual review gate for practical & descriptive
  if (
    !answer ||
    answer.value === undefined ||
    answer.value === null ||
    answer.value === '' ||
    isStudentAnswerEmpty(answer, question.type)
  ) {
    if (!isManual) {
      return {
        questionId: question.id,
        type: question.type,
        domain: question.domain,
        topic: question.topic,
        concept: question.concept,
        gradingType,
        marksAvailable,
        marksAwarded: 0,
        autoMarksAwarded: 0,
        manualMarksAwarded: 0,
        isCorrect: false,
        isPartiallyCorrect: false,
        isPendingReview: false,
        studentAnswer: null,
        correctAnswer: question.correctAnswer,
        explanation: question.explanation,
        evaluationNotes: 'Question was left unanswered.'
      };
    }

    const criteriaList = question.practicalCriteria || [];
    if (practicalGrade) {
      const { totalAwarded, criterionResults } = scorePracticalCriteria(
        criteriaList,
        practicalGrade.criteriaMarks || {},
        marksAvailable
      );
      return {
        questionId: question.id,
        type: question.type,
        domain: question.domain,
        topic: question.topic,
        concept: question.concept,
        gradingType: 'manual',
        marksAvailable,
        marksAwarded: totalAwarded,
        autoMarksAwarded: 0,
        manualMarksAwarded: totalAwarded,
        isCorrect: totalAwarded === marksAvailable,
        isPartiallyCorrect: totalAwarded > 0 && totalAwarded < marksAvailable,
        isPendingReview: false,
        studentAnswer: null,
        correctAnswer: isDescriptive
          ? 'Evaluated against descriptive rubric criteria by instructor.'
          : 'Evaluated against practical rubric criteria by instructor.',
        explanation: question.explanation,
        instructorFeedback: practicalGrade.feedback,
        criterionResults,
        evaluationNotes: isDescriptive
          ? `Unattempted descriptive response reviewed: ${totalAwarded} of ${marksAvailable} marks awarded.`
          : `Unattempted practical challenge reviewed: ${totalAwarded} of ${marksAvailable} marks awarded.`
      };
    }

    return {
      questionId: question.id,
      type: question.type,
      domain: question.domain,
      topic: question.topic,
      concept: question.concept,
      gradingType: 'manual',
      marksAvailable,
      marksAwarded: 0,
      autoMarksAwarded: 0,
      manualMarksAwarded: 0,
      isCorrect: false,
      isPartiallyCorrect: false,
      isPendingReview: true,
      studentAnswer: null,
      correctAnswer: isDescriptive
        ? 'Pending instructor review for unattempted descriptive response.'
        : 'Pending instructor review for unattempted practical challenge.',
      explanation: question.explanation,
      criterionResults: criteriaList.map(c => ({
        criterionId: c.id,
        ...(c.title ? { title: c.title } : {}),
        description: c.description,
        marksAwarded: 0,
        maxMarks: c.marks
      })),
      evaluationNotes: isDescriptive
        ? 'Descriptive response left unattempted; awaiting instructor confirmation.'
        : 'Practical challenge left unattempted; awaiting instructor confirmation.'
    };
  }

  switch (question.type) {
    case 'single-choice': {
      const studentVal = String(answer.value).trim().toUpperCase();
      const correctVal = String(question.correctAnswer).trim().toUpperCase();
      const isCorrect = studentVal === correctVal;
      const marksAwarded = isCorrect ? marksAvailable : 0;

      return {
        questionId: question.id,
        type: question.type,
        domain: question.domain,
        topic: question.topic,
        concept: question.concept,
        gradingType: 'auto',
        marksAvailable,
        marksAwarded,
        autoMarksAwarded: marksAwarded,
        manualMarksAwarded: 0,
        isCorrect,
        isPartiallyCorrect: false,
        isPendingReview: false,
        studentAnswer: studentVal,
        correctAnswer: correctVal,
        explanation: question.explanation
      };
    }

    case 'multi-select': {
      // User decision #6: All-or-nothing scoring for MVP
      const studentSet = new Set(
        Array.isArray(answer.value)
          ? answer.value.map(v => String(v).trim().toUpperCase())
          : [String(answer.value).trim().toUpperCase()]
      );

      const canonicalArr = Array.isArray(question.correctAnswer)
        ? question.correctAnswer
        : [String(question.correctAnswer)];
      const correctSet = new Set(canonicalArr.map(v => String(v).trim().toUpperCase()));

      const hasExactMatch =
        studentSet.size === correctSet.size &&
        [...studentSet].every(item => correctSet.has(item));
      const marksAwarded = hasExactMatch ? marksAvailable : 0;

      return {
        questionId: question.id,
        type: question.type,
        domain: question.domain,
        topic: question.topic,
        concept: question.concept,
        gradingType: 'auto',
        marksAvailable,
        marksAwarded,
        autoMarksAwarded: marksAwarded,
        manualMarksAwarded: 0,
        isCorrect: hasExactMatch,
        isPartiallyCorrect: false,
        isPendingReview: false,
        studentAnswer: Array.from(studentSet).sort(),
        correctAnswer: Array.from(correctSet).sort(),
        explanation: question.explanation
      };
    }

    case 'predict-output':
    case 'find-error': {
      if (question.options && question.options.length > 0) {
        const studentVal = String(answer.value).trim().toUpperCase();
        const correctVal = String(question.correctAnswer).trim().toUpperCase();
        const isCorrect = studentVal === correctVal;
        const marksAwarded = isCorrect ? marksAvailable : 0;
        return {
          questionId: question.id,
          type: question.type,
          domain: question.domain,
          topic: question.topic,
          concept: question.concept,
          gradingType: 'auto',
          marksAvailable,
          marksAwarded,
          autoMarksAwarded: marksAwarded,
          manualMarksAwarded: 0,
          isCorrect,
          isPartiallyCorrect: false,
          isPendingReview: false,
          studentAnswer: studentVal,
          correctAnswer: correctVal,
          explanation: question.explanation
        };
      } else {
        const studentNorm = normalizeCodeText(String(answer.value));
        const acceptable = [
          String(question.correctAnswer),
          ...(question.acceptedAnswers || [])
        ].map(normalizeCodeText);

        const isCorrect = acceptable.includes(studentNorm);
        const marksAwarded = isCorrect ? marksAvailable : 0;
        return {
          questionId: question.id,
          type: question.type,
          domain: question.domain,
          topic: question.topic,
          concept: question.concept,
          gradingType: 'auto',
          marksAvailable,
          marksAwarded,
          autoMarksAwarded: marksAwarded,
          manualMarksAwarded: 0,
          isCorrect,
          isPartiallyCorrect: false,
          isPendingReview: false,
          studentAnswer: String(answer.value),
          correctAnswer: question.correctAnswer,
          explanation: question.explanation
        };
      }
    }

    case 'code-completion': {
      const studentNorm = normalizeCodeText(String(answer.value));
      const acceptable = [
        String(question.correctAnswer),
        ...(question.acceptedAnswers || [])
      ].map(normalizeCodeText);

      const isCorrect = acceptable.includes(studentNorm);
      const marksAwarded = isCorrect ? marksAvailable : 0;
      return {
        questionId: question.id,
        type: question.type,
        domain: question.domain,
        topic: question.topic,
        concept: question.concept,
        gradingType: 'auto',
        marksAvailable,
        marksAwarded,
        autoMarksAwarded: marksAwarded,
        manualMarksAwarded: 0,
        isCorrect,
        isPartiallyCorrect: false,
        isPendingReview: false,
        studentAnswer: String(answer.value),
        correctAnswer: question.correctAnswer,
        explanation: question.explanation
      };
    }

    case 'matching': {
      const studentMap = (typeof answer.value === 'object' && !Array.isArray(answer.value))
        ? (answer.value as Record<string, string>)
        : {};

      const correctMap = (typeof question.correctAnswer === 'object' && !Array.isArray(question.correctAnswer))
        ? (question.correctAnswer as Record<string, string>)
        : {};

      const keys = Object.keys(correctMap);
      const totalPairs = keys.length;

      if (totalPairs === 0) {
        return {
          questionId: question.id,
          type: question.type,
          domain: question.domain,
          topic: question.topic,
          concept: question.concept,
          gradingType: 'auto',
          marksAvailable,
          marksAwarded: 0,
          autoMarksAwarded: 0,
          manualMarksAwarded: 0,
          isCorrect: false,
          isPartiallyCorrect: false,
          isPendingReview: false,
          studentAnswer: studentMap,
          correctAnswer: correctMap,
          explanation: question.explanation
        };
      }

      let correctPairsCount = 0;
      for (const k of keys) {
        if (studentMap[k] && studentMap[k].trim() === correctMap[k].trim()) {
          correctPairsCount++;
        }
      }

      const marksAwarded = Math.round((correctPairsCount / totalPairs) * marksAvailable * 100) / 100;
      const isCorrect = correctPairsCount === totalPairs;
      const isPartiallyCorrect = correctPairsCount > 0 && !isCorrect;

      return {
        questionId: question.id,
        type: question.type,
        domain: question.domain,
        topic: question.topic,
        concept: question.concept,
        gradingType: 'auto',
        marksAvailable,
        marksAwarded,
        autoMarksAwarded: marksAwarded,
        manualMarksAwarded: 0,
        isCorrect,
        isPartiallyCorrect,
        isPendingReview: false,
        studentAnswer: studentMap,
        correctAnswer: correctMap,
        explanation: question.explanation,
        evaluationNotes: `${correctPairsCount} of ${totalPairs} pairs correctly matched.`
      };
    }

    case 'ordering': {
      // Deterministic all-or-nothing scoring for ordering questions
      const studentSeq = Array.isArray(answer.value)
        ? answer.value.map(v => String(v).trim())
        : [];

      const correctSeq = Array.isArray(question.correctAnswer)
        ? question.correctAnswer.map(v => String(v).trim())
        : [String(question.correctAnswer).trim()];

      const hasExactSequence =
        studentSeq.length === correctSeq.length &&
        studentSeq.length > 0 &&
        studentSeq.every((item, idx) => item === correctSeq[idx]);

      const marksAwarded = hasExactSequence ? marksAvailable : 0;

      return {
        questionId: question.id,
        type: question.type,
        domain: question.domain,
        topic: question.topic,
        concept: question.concept,
        gradingType: 'auto',
        marksAvailable,
        marksAwarded,
        autoMarksAwarded: marksAwarded,
        manualMarksAwarded: 0,
        isCorrect: hasExactSequence,
        isPartiallyCorrect: false,
        isPendingReview: false,
        studentAnswer: studentSeq,
        correctAnswer: correctSeq,
        explanation: question.explanation,
        evaluationNotes: hasExactSequence
          ? 'Items ordered correctly in canonical sequence.'
          : 'Items were not ordered in the required canonical sequence.'
      };
    }

    case 'practical': {
      // Practical challenges are strictly instructor-evaluated via explicit PracticalGradeRecord.
      // Never derive marks or review completion from student answer payload fields.
      const effectiveGrade = practicalGrade;
      const sanitizedStudentValue = sanitizePracticalDisplayValue(answer.value);
      const criteriaList = question.practicalCriteria || [];

      if (effectiveGrade) {
        const { totalAwarded, criterionResults } = scorePracticalCriteria(
          criteriaList,
          effectiveGrade.criteriaMarks || {},
          marksAvailable
        );
        const isCorrect = totalAwarded === marksAvailable;
        const isPartiallyCorrect = totalAwarded > 0 && !isCorrect;

        return {
          questionId: question.id,
          type: question.type,
          domain: question.domain,
          topic: question.topic,
          concept: question.concept,
          gradingType: 'manual',
          marksAvailable,
          marksAwarded: totalAwarded,
          autoMarksAwarded: 0,
          manualMarksAwarded: totalAwarded,
          isCorrect,
          isPartiallyCorrect,
          isPendingReview: false,
          studentAnswer: sanitizedStudentValue,
          correctAnswer: 'Evaluated against practical rubric criteria by instructor.',
          explanation: question.explanation,
          instructorFeedback: effectiveGrade.feedback,
          criterionResults,
          evaluationNotes: `Manually evaluated: ${totalAwarded} of ${marksAvailable} marks awarded.`
        };
      }

      // No manual grade yet -> pending evaluation with 0 marks
      const criterionResults = criteriaList.map(c => ({
        criterionId: c.id,
        description: c.description,
        marksAwarded: 0,
        maxMarks: c.marks
      }));

      return {
        questionId: question.id,
        type: question.type,
        domain: question.domain,
        topic: question.topic,
        concept: question.concept,
        gradingType: 'manual',
        marksAvailable,
        marksAwarded: 0,
        autoMarksAwarded: 0,
        manualMarksAwarded: 0,
        isCorrect: false,
        isPartiallyCorrect: false,
        isPendingReview: true,
        studentAnswer: sanitizedStudentValue,
        correctAnswer: 'Pending instructor evaluation against practical rubric criteria.',
        explanation: question.explanation,
        criterionResults,
        evaluationNotes: 'Practical challenge pending instructor review.'
      };
    }

    case 'descriptive': {
      const effectiveGrade = practicalGrade;
      const submittedText = typeof answer.value === 'string' ? answer.value : String(answer.value ?? '');
      const criteriaList = question.practicalCriteria || [];

      if (effectiveGrade) {
        const { totalAwarded, criterionResults } = scorePracticalCriteria(
          criteriaList,
          effectiveGrade.criteriaMarks || {},
          marksAvailable
        );
        const isCorrect = totalAwarded === marksAvailable;
        const isPartiallyCorrect = totalAwarded > 0 && !isCorrect;

        return {
          questionId: question.id,
          type: question.type,
          domain: question.domain,
          topic: question.topic,
          concept: question.concept,
          gradingType: 'manual',
          marksAvailable,
          marksAwarded: totalAwarded,
          autoMarksAwarded: 0,
          manualMarksAwarded: totalAwarded,
          isCorrect,
          isPartiallyCorrect,
          isPendingReview: false,
          studentAnswer: submittedText,
          correctAnswer: 'Evaluated against descriptive rubric criteria by instructor.',
          explanation: question.explanation,
          instructorFeedback: effectiveGrade.feedback,
          criterionResults,
          evaluationNotes: `Manually evaluated: ${totalAwarded} of ${marksAvailable} marks awarded.`
        };
      }

      const criterionResults = criteriaList.map(c => ({
        criterionId: c.id,
        ...(c.title ? { title: c.title } : {}),
        description: c.description,
        marksAwarded: 0,
        maxMarks: c.marks
      }));

      return {
        questionId: question.id,
        type: question.type,
        domain: question.domain,
        topic: question.topic,
        concept: question.concept,
        gradingType: 'manual',
        marksAvailable,
        marksAwarded: 0,
        autoMarksAwarded: 0,
        manualMarksAwarded: 0,
        isCorrect: false,
        isPartiallyCorrect: false,
        isPendingReview: true,
        studentAnswer: submittedText,
        correctAnswer: 'Pending instructor evaluation against descriptive rubric criteria.',
        explanation: question.explanation,
        criterionResults,
        evaluationNotes: 'Descriptive response pending instructor review.'
      };
    }

    default:
      throw new Error(`Unsupported question type: ${(question as any).type}`);
  }
}

/**
 * Evaluates an entire student submission across all examination questions.
 * Produces deterministic score calculations, separates auto and manual scores,
 * detects pending review states, and builds topic diagnostics.
 */
export function evaluateSubmission(
  questions: Question[],
  answers: StudentAnswer[],
  meta: {
    submissionId: string;
    examId: string;
    studentName: string;
    studentEmail?: string;
    studentId?: string;
    studentReference?: string;
    passingPercentage?: number;
    practicalGrades?: Record<string, PracticalGradeRecord>;
    overallFeedback?: string;
    sections?: ExamSection[];
  }
): SubmissionEvaluationReport {
  const answerMap = new Map<string, StudentAnswer>();
  for (const a of answers) {
    answerMap.set(a.questionId, a);
  }

  const questionResults: QuestionEvaluationResult[] = [];
  let totalMarks = 0;
  let marksObtained = 0;
  let autoMarksObtained = 0;
  let manualMarksObtained = 0;
  let correctCount = 0;
  let partiallyCorrectCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  let pendingCount = 0;

  let objTotal = 0;
  let objAttempted = 0;
  let objCorrect = 0;
  let objPartial = 0;
  let objIncorrect = 0;
  let objUnanswered = 0;
  let objMarksObtained = 0;
  let objMarksAvailable = 0;

  let pracTotal = 0;
  let pracSubmitted = 0;
  let pracUnattempted = 0;
  let pracGraded = 0;
  let pracPending = 0;
  let pracFullMarks = 0;
  let pracPartialMarks = 0;
  let pracZeroMarks = 0;
  let pracMarksObtained = 0;
  let pracMarksAvailable = 0;

  let descTotal = 0;
  let descSubmitted = 0;
  let descUnattempted = 0;
  let descGraded = 0;
  let descPending = 0;
  let descFullMarks = 0;
  let descPartialMarks = 0;
  let descZeroMarks = 0;
  let descMarksObtained = 0;
  let descMarksAvailable = 0;

  const topicMap: Record<string, {
    domain: QuestionDomain;
    questionsCount: number;
    marksAvailable: number;
    marksObtained: number;
    sourceFiles: Set<string>;
  }> = {};

  for (const q of questions) {
    totalMarks += q.marks;
    const a = answerMap.get(q.id);
    const pGrade = meta.practicalGrades ? meta.practicalGrades[q.id] : undefined;
    const result = evaluateAnswer(q, a, pGrade);
    result.statement = q.statement;
    questionResults.push(result);

    marksObtained += result.marksAwarded;
    autoMarksObtained += result.autoMarksAwarded;
    manualMarksObtained += result.manualMarksAwarded;

    const isAnswerEmpty = isStudentAnswerEmpty(a, q.type);

    if (q.type === 'practical') {
      pracTotal++;
      pracMarksAvailable += q.marks;
      if (isAnswerEmpty) {
        pracUnattempted++;
      } else {
        pracSubmitted++;
      }
      if (result.isPendingReview) {
        pracPending++;
      } else {
        pracGraded++;
        pracMarksObtained += result.marksAwarded;
        if (result.marksAwarded >= q.marks && q.marks > 0) {
          pracFullMarks++;
        } else if (result.marksAwarded > 0) {
          pracPartialMarks++;
        } else {
          pracZeroMarks++;
        }
      }
    } else if (q.type === 'descriptive') {
      descTotal++;
      descMarksAvailable += q.marks;
      if (isAnswerEmpty) {
        descUnattempted++;
      } else {
        descSubmitted++;
      }
      if (result.isPendingReview) {
        descPending++;
      } else {
        descGraded++;
        descMarksObtained += result.marksAwarded;
        if (result.marksAwarded >= q.marks && q.marks > 0) {
          descFullMarks++;
        } else if (result.marksAwarded > 0) {
          descPartialMarks++;
        } else {
          descZeroMarks++;
        }
      }
    } else {
      objTotal++;
      objMarksAvailable += q.marks;
      if (isAnswerEmpty) {
        objUnanswered++;
      } else {
        objAttempted++;
        objMarksObtained += result.marksAwarded;
        if (result.isCorrect) {
          objCorrect++;
        } else if (result.isPartiallyCorrect) {
          objPartial++;
        } else {
          objIncorrect++;
        }
      }
    }

    if (result.isPendingReview) {
      pendingCount++;
      if (isAnswerEmpty) {
        unansweredCount++;
      }
    } else if (isAnswerEmpty) {
      unansweredCount++;
    } else if (result.isCorrect) {
      correctCount++;
    } else if (result.isPartiallyCorrect) {
      partiallyCorrectCount++;
    } else {
      incorrectCount++;
    }

    // Accumulate topic statistics
    if (!topicMap[q.topic]) {
      topicMap[q.topic] = {
        domain: q.domain,
        questionsCount: 0,
        marksAvailable: 0,
        marksObtained: 0,
        sourceFiles: new Set<string>()
      };
    }
    topicMap[q.topic].questionsCount++;
    topicMap[q.topic].marksAvailable += q.marks;
    topicMap[q.topic].marksObtained += result.marksAwarded;
    if (q.source?.file) {
      topicMap[q.topic].sourceFiles.add(q.source.file);
    }
  }

  const percentage = totalMarks > 0 ? Math.round((marksObtained / totalMarks) * 1000) / 10 : 0;
  const isPendingReview = pendingCount > 0;
  const passed = !isPendingReview && meta.passingPercentage !== undefined
    ? percentage >= meta.passingPercentage
    : undefined;

  const evaluationStatus = isPendingReview
    ? 'needs_manual_review'
    : pracTotal > 0 || descTotal > 0 || manualMarksObtained > 0
    ? 'finalized'
    : 'auto_graded';

  // Build topic breakdown
  const topicBreakdown: SubmissionEvaluationReport['topicBreakdown'] = {};
  const strengths: string[] = [];
  const weakAreas: string[] = [];
  const recommendations: SubmissionEvaluationReport['recommendations'] = [];

  for (const [topic, data] of Object.entries(topicMap)) {
    const topicPct = data.marksAvailable > 0
      ? Math.round((data.marksObtained / data.marksAvailable) * 1000) / 10
      : 0;

    topicBreakdown[topic] = {
      domain: data.domain,
      questionsCount: data.questionsCount,
      marksAvailable: data.marksAvailable,
      marksObtained: data.marksObtained,
      percentage: topicPct
    };

    if (topicPct >= 80) {
      strengths.push(topic);
    } else if (topicPct < 50 && !isPendingReview) {
      weakAreas.push(topic);
      const primaryFile = Array.from(data.sourceFiles)[0] || 'notes';
      recommendations.push({
        topic,
        sourceFile: primaryFile,
        recommendation: `Review ${topic} in ${primaryFile}. Focus on understanding core syntax and practical examples.`
      });
    }
  }

  // Build dynamic section breakdown if exam sections are provided
  const sectionBreakdown: SubmissionEvaluationReport['sectionBreakdown'] = meta.sections
    ? {}
    : undefined;

  if (meta.sections && sectionBreakdown) {
    const qResultMap = new Map(questionResults.map(r => [r.questionId, r]));
    for (const sec of meta.sections) {
      let secAvailable = 0;
      let secObtained = 0;
      let count = 0;
      let attempted = 0;
      let unanswered = 0;
      let correct = 0;
      let incorrect = 0;
      let partial = 0;
      let pending = 0;
      let hasPractical = false;
      let hasDescriptive = false;

      for (const qId of sec.questionIds) {
        const qr = qResultMap.get(qId);
        if (qr) {
          count++;
          secAvailable += qr.marksAvailable;
          secObtained += qr.marksAwarded;
          if (qr.type === 'practical') {
            hasPractical = true;
          } else if (qr.type === 'descriptive') {
            hasDescriptive = true;
          }

          const a = answerMap.get(qId);
          const isAnswerEmpty = isStudentAnswerEmpty(a, qr.type);

          if (qr.isPendingReview) {
            pending++;
            if (!isAnswerEmpty) {
              attempted++;
            } else {
              unanswered++;
            }
          } else if (isAnswerEmpty) {
            unanswered++;
          } else {
            attempted++;
            if (qr.isCorrect) {
              correct++;
            } else if (qr.isPartiallyCorrect) {
              partial++;
            } else {
              incorrect++;
            }
          }
        }
      }
      const secPct = secAvailable > 0 ? Math.round((secObtained / secAvailable) * 1000) / 10 : 0;
      sectionBreakdown[sec.id] = {
        sectionId: sec.id,
        title: sec.title,
        order: sec.order,
        totalQuestions: count,
        questionsCount: count,
        attemptedCount: attempted,
        unansweredCount: unanswered,
        correctCount: correct,
        incorrectCount: incorrect,
        partiallyCorrectCount: partial,
        pendingCount: pending,
        marksAvailable: secAvailable,
        marksObtained: Math.round(secObtained * 100) / 100,
        marksAwarded: Math.round(secObtained * 100) / 100,
        percentage: secPct,
        isPractical: hasPractical,
        ...(hasDescriptive ? { isDescriptive: true } : {}),
      };
    }
  }

  const sectionSummaries = sectionBreakdown
    ? Object.values(sectionBreakdown).sort((a, b) => a.order - b.order)
    : [];

  return {
    submissionId: meta.submissionId,
    examId: meta.examId,
    studentName: meta.studentName,
    studentEmail: meta.studentEmail,
    studentId: meta.studentId,
    studentReference: meta.studentReference,
    totalMarks,
    marksObtained: Math.round(marksObtained * 100) / 100,
    autoMarksObtained: Math.round(autoMarksObtained * 100) / 100,
    manualMarksObtained: Math.round(manualMarksObtained * 100) / 100,
    percentage,
    passed,
    evaluationStatus,
    isPendingReview,
    ...(typeof meta.overallFeedback === 'string' && meta.overallFeedback.trim().length > 0
      ? { overallFeedback: meta.overallFeedback.trim() }
      : {}),
    questionResults,
    summary: {
      totalQuestions: questions.length,
      correctCount,
      partiallyCorrectCount,
      incorrectCount,
      unansweredCount,
      pendingCount,
      objective: {
        totalQuestions: objTotal,
        attemptedCount: objAttempted,
        correctCount: objCorrect,
        partiallyCorrectCount: objPartial,
        incorrectCount: objIncorrect,
        unansweredCount: objUnanswered,
        marksObtained: Math.round(objMarksObtained * 100) / 100,
        marksAvailable: objMarksAvailable,
      },
      practical: {
        totalChallenges: pracTotal,
        submittedCount: pracSubmitted,
        unattemptedCount: pracUnattempted,
        gradedCount: pracGraded,
        pendingCount: pracPending,
        fullMarksCount: pracFullMarks,
        partialMarksCount: pracPartialMarks,
        zeroMarksCount: pracZeroMarks,
        marksObtained: Math.round(pracMarksObtained * 100) / 100,
        marksAvailable: pracMarksAvailable,
      },
      ...(descTotal > 0
        ? {
            descriptive: {
              totalQuestions: descTotal,
              submittedCount: descSubmitted,
              unattemptedCount: descUnattempted,
              gradedCount: descGraded,
              pendingCount: descPending,
              fullMarksCount: descFullMarks,
              partialMarksCount: descPartialMarks,
              zeroMarksCount: descZeroMarks,
              marksObtained: Math.round(descMarksObtained * 100) / 100,
              marksAvailable: descMarksAvailable,
            },
          }
        : {}),
    },
    topicBreakdown,
    sectionBreakdown,
    sectionSummaries,
    strengths,
    weakAreas,
    recommendations
  };
}
