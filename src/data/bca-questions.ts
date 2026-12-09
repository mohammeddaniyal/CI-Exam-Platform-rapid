import rawBcaBank from '../../question-banks/bca-internship-question-bank-v1.json';
import { validateAndMapBcaQuestionBank } from '@/lib/questions/bca-bank';
import type { Question } from '@/types/question';

export const BCA_VALIDATED_BANK = validateAndMapBcaQuestionBank(rawBcaBank);
export const BCA_MCQ_POOL: Question[] = BCA_VALIDATED_BANK.mcqs;
export const BCA_PRACTICAL_QUESTIONS: Question[] = BCA_VALIDATED_BANK.practicalTasks;
export const ALL_BCA_QUESTIONS: Question[] = BCA_VALIDATED_BANK.allQuestions;
