import {
  Question,
  StudentAnswer,
  QuestionEvaluationResult,
  SubmissionEvaluationReport,
  QuestionDomain
} from '../../types/question';
import { PracticalGradeRecord, ExamSection } from '../../types/exam';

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
  const gradingType: 'auto' | 'manual' = isPractical ? 'manual' : 'auto';

  // If unanswered
  if (!answer || answer.value === undefined || answer.value === null || answer.value === '') {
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
      // Practical questions must NOT receive fabricated automatic marks.
      // Support both explicit practicalGrade object and criteria passed in answer harness
      const effectiveGrade = practicalGrade || (
        typeof answer.value === 'object' && answer.value !== null && (answer.value as any).criteria
          ? { criteriaMarks: (answer.value as any).criteria }
          : undefined
      );
      const criteriaList = question.practicalCriteria || [];

      if (effectiveGrade) {
        const criteriaAwardMap = effectiveGrade.criteriaMarks || {};
        let totalAwarded = 0;
        const criterionResults = criteriaList.map(c => {
          const awarded = Math.min(c.marks, Math.max(0, criteriaAwardMap[c.id] ?? 0));
          totalAwarded += awarded;
          return {
            criterionId: c.id,
            description: c.description,
            marksAwarded: awarded,
            maxMarks: c.marks
          };
        });

        // Cap awarded marks by total question marks
        totalAwarded = Math.min(marksAvailable, totalAwarded);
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
          studentAnswer: answer.value,
          correctAnswer: 'Evaluated against practical rubric criteria by instructor.',
          explanation: question.explanation,
          instructorFeedback: 'feedback' in effectiveGrade ? (effectiveGrade as any).feedback : undefined,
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
        studentAnswer: answer.value,
        correctAnswer: 'Pending instructor evaluation against practical rubric criteria.',
        explanation: question.explanation,
        criterionResults,
        evaluationNotes: 'Practical challenge pending instructor review.'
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
  let incorrectCount = 0;
  let unansweredCount = 0;
  let pendingCount = 0;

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

    if (result.isPendingReview) {
      pendingCount++;
    } else if (!a || a.value === undefined || a.value === null || a.value === '') {
      unansweredCount++;
    } else if (result.isCorrect) {
      correctCount++;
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
    : manualMarksObtained > 0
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
      for (const qId of sec.questionIds) {
        const qr = qResultMap.get(qId);
        if (qr) {
          count++;
          secAvailable += qr.marksAvailable;
          secObtained += qr.marksAwarded;
        }
      }
      const secPct = secAvailable > 0 ? Math.round((secObtained / secAvailable) * 1000) / 10 : 0;
      sectionBreakdown[sec.id] = {
        sectionId: sec.id,
        title: sec.title,
        order: sec.order,
        questionsCount: count,
        marksAvailable: secAvailable,
        marksObtained: Math.round(secObtained * 100) / 100,
        percentage: secPct
      };
    }
  }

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
    questionResults,
    summary: {
      totalQuestions: questions.length,
      correctCount,
      incorrectCount,
      unansweredCount,
      pendingCount
    },
    topicBreakdown,
    sectionBreakdown,
    strengths,
    weakAreas,
    recommendations
  };
}
