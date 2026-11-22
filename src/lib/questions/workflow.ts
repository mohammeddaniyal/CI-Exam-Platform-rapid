import { Question, QuestionStatus, QuestionCreator } from '../../types/question';
import { validateQuestion } from '../curriculum/curriculum-validator';

/**
 * Question State Transitions and Approval Workflow.
 * 
 * Rules:
 * 1. AI-generated questions always start in 'draft' status.
 * 2. Only 'approved' questions can be assigned to an examination.
 * 3. Rejection requires a mandatory reason.
 * 4. Approval requires curriculum validation to pass with zero errors.
 */

export function createDraftQuestion(
  data: Omit<Question, 'status' | 'createdAt' | 'updatedAt' | 'version' | 'createdBy'>,
  createdBy: QuestionCreator = 'manual'
): Question {
  const now = new Date().toISOString();
  return {
    ...data,
    version: 1,
    status: 'draft',
    createdBy,
    createdAt: now,
    updatedAt: now
  };
}

export function approveQuestion(question: Question): Question {
  const validation = validateQuestion(question);
  if (!validation.isValid) {
    const errorMsgs = validation.issues
      .filter(i => i.severity === 'error')
      .map(i => `${i.field}: ${i.message}`)
      .join('; ');
    throw new Error(`Cannot approve invalid question: ${errorMsgs}`);
  }

  const now = new Date().toISOString();
  return {
    ...question,
    status: 'approved',
    approvedAt: now,
    updatedAt: now,
    rejectionReason: undefined
  };
}

export function rejectQuestion(question: Question, reason: string): Question {
  if (!reason || reason.trim().length === 0) {
    throw new Error('A rejection reason is mandatory when rejecting a question.');
  }

  const now = new Date().toISOString();
  return {
    ...question,
    status: 'rejected',
    rejectionReason: reason.trim(),
    updatedAt: now
  };
}

export function archiveQuestion(question: Question): Question {
  const now = new Date().toISOString();
  return {
    ...question,
    status: 'archived',
    updatedAt: now
  };
}

export function canAssignToExam(question: Question): boolean {
  return question.status === 'approved';
}
