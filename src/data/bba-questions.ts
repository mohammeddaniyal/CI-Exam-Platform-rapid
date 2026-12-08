import type { Question } from '@/types/question';

/**
 * Active BBA AI and Digital Skills Internship Question Bank (45 Questions, 90 Marks).
 * Comprises 40 objective MCQs (60 marks) and 5 focused descriptive questions (30 marks).
 * Historical single-essay Q41 (BBA-041) is preserved in BBA_LEGACY_QUESTIONS.
 */
export const BBA_QUESTIONS: Question[] = [
  {
    "id": "BBA-001",
    "version": 1,
    "domain": "business",
    "topic": "AI fundamentals",
    "concept": "The purpose of AI",
    "learningObjective": "Demonstrate understanding of the purpose of ai.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q1"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "What is the main purpose of Artificial Intelligence (AI)?",
    "options": [
      {
        "id": "A",
        "text": "To connect computers to the internet.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "To enable computers to perform tasks that normally require human intelligence.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "To increase the physical storage capacity of computers.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "To replace all computer software.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Correct answer is B (To enable computers to perform tasks that normally require human intelligence.) — Concept: The purpose of AI.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-002",
    "version": 1,
    "domain": "business",
    "topic": "AI fundamentals",
    "concept": "Traditional software and AI",
    "learningObjective": "Demonstrate understanding of traditional software and ai.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q2"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "What is the key difference between traditional software and AI-based systems?",
    "options": [
      {
        "id": "A",
        "text": "AI systems cannot process data.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "There is no difference between them.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Traditional software follows predefined instructions, while AI systems can learn patterns and generate responses.",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "Traditional software always requires the internet, while AI never does.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Correct answer is C (Traditional software follows predefined instructions, while AI systems can learn patterns and generate responses.) — Concept: Traditional software and AI.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-003",
    "version": 1,
    "domain": "business",
    "topic": "AI fundamentals",
    "concept": "Generative AI",
    "learningObjective": "Demonstrate understanding of generative ai.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q3"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "Which of the following best describes Generative AI?",
    "options": [
      {
        "id": "A",
        "text": "Technology used only to store files.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Technology used only for calculating numbers.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Technology that repairs computer hardware.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Technology that generates new content such as text, images, and other media.",
        "isCorrect": true
      }
    ],
    "correctAnswer": "D",
    "explanation": "Correct answer is D (Technology that generates new content such as text, images, and other media.) — Concept: Generative AI.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-004",
    "version": 1,
    "domain": "business",
    "topic": "AI fundamentals",
    "concept": "AI hallucinations",
    "learningObjective": "Demonstrate understanding of ai hallucinations.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q4"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "What is a hallucination in AI?",
    "options": [
      {
        "id": "A",
        "text": "When AI generates information that sounds convincing but is incorrect or made up.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "When AI stops working because the computer is switched off.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "When AI creates a backup of its data.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "When AI improves the internet connection.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (When AI generates information that sounds convincing but is incorrect or made up.) — Concept: AI hallucinations.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-005",
    "version": 1,
    "domain": "business",
    "topic": "AI fundamentals",
    "concept": "Verification of AI output",
    "learningObjective": "Demonstrate understanding of verification of ai output.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q5"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "Why should AI-generated information be checked before using it?",
    "options": [
      {
        "id": "A",
        "text": "AI only works with mathematical information.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "AI can sometimes produce incorrect, biased, or misleading information.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "AI always provides incomplete answers.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "AI cannot understand any questions.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Correct answer is B (AI can sometimes produce incorrect, biased, or misleading information.) — Concept: Verification of AI output.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-006",
    "version": 1,
    "domain": "business",
    "topic": "Prompt engineering",
    "concept": "Meaning of a prompt",
    "learningObjective": "Demonstrate understanding of meaning of a prompt.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q6"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "What is a prompt in AI?",
    "options": [
      {
        "id": "A",
        "text": "A type of computer hardware.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "A method of storing files.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "An instruction or message given to an AI tool.",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "A computer programming language.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Correct answer is C (An instruction or message given to an AI tool.) — Concept: Meaning of a prompt.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-007",
    "version": 1,
    "domain": "business",
    "topic": "Prompt engineering",
    "concept": "Importance of context",
    "learningObjective": "Demonstrate understanding of importance of context.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q7"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "Why is providing context important when writing a prompt?",
    "options": [
      {
        "id": "A",
        "text": "It guarantees that every AI response will be correct.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "It prevents AI from generating long answers.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "It removes the need to review AI responses.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "It helps AI understand the situation and provide a more relevant response.",
        "isCorrect": true
      }
    ],
    "correctAnswer": "D",
    "explanation": "Correct answer is D (It helps AI understand the situation and provide a more relevant response.) — Concept: Importance of context.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-008",
    "version": 1,
    "domain": "business",
    "topic": "Prompt engineering",
    "concept": "SCOPE prompting strategy",
    "learningObjective": "Demonstrate understanding of scope prompting strategy.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q8"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "In the SCOPE prompting strategy, what does the letter 'O' represent?",
    "options": [
      {
        "id": "A",
        "text": "Objective",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "Output",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Operation",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Organisation",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (Objective) — Concept: SCOPE prompting strategy.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-009",
    "version": 1,
    "domain": "business",
    "topic": "Prompt engineering",
    "concept": "Improving an AI response",
    "learningObjective": "Demonstrate understanding of improving an ai response.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q9"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "What should you do if an AI response does not fully meet your requirements?",
    "options": [
      {
        "id": "A",
        "text": "Delete the original prompt.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Ask a follow-up question to improve or clarify the response.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Accept the response without checking it.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Stop using AI permanently.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Correct answer is B (Ask a follow-up question to improve or clarify the response.) — Concept: Improving an AI response.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-010",
    "version": 1,
    "domain": "business",
    "topic": "Prompt engineering",
    "concept": "AI as a thinking partner",
    "learningObjective": "Demonstrate understanding of ai as a thinking partner.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q10"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "How should we use AI as a thinking partner?",
    "options": [
      {
        "id": "A",
        "text": "Allow it to make every business decision.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Use it only for entertainment.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Ask it to explore alternatives, identify weaknesses, and challenge our assumptions.",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "Accept every suggestion without thinking.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Correct answer is C (Ask it to explore alternatives, identify weaknesses, and challenge our assumptions.) — Concept: AI as a thinking partner.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-011",
    "version": 1,
    "domain": "business",
    "topic": "Prompt engineering",
    "concept": "Responsible AI use",
    "learningObjective": "Demonstrate understanding of responsible ai use.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q11"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "What is the best approach when using AI for an important task?",
    "options": [
      {
        "id": "A",
        "text": "Write a very short prompt without context.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Trust every answer without checking.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Avoid asking follow-up questions.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Clearly explain the requirement, review the response, and verify important information.",
        "isCorrect": true
      }
    ],
    "correctAnswer": "D",
    "explanation": "Correct answer is D (Clearly explain the requirement, review the response, and verify important information.) — Concept: Responsible AI use.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-012",
    "version": 1,
    "domain": "business",
    "topic": "AI in business",
    "concept": "AI in human resources",
    "learningObjective": "Demonstrate understanding of ai in human resources.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q12"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "A company wants to use AI to organise job applications and prepare interview questions. Which department would benefit most?",
    "options": [
      {
        "id": "A",
        "text": "Human Resources (HR)",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "Finance",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Marketing",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Operations",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (Human Resources (HR)) — Concept: AI in human resources.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-013",
    "version": 1,
    "domain": "business",
    "topic": "AI in business",
    "concept": "AI in marketing",
    "learningObjective": "Demonstrate understanding of ai in marketing.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q13"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A business wants to understand customer preferences and generate social media advertisements for a new product. Which department can use AI for this purpose?",
    "options": [
      {
        "id": "A",
        "text": "Operations",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Finance",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Marketing",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "Human Resources",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Correct answer is C (Marketing) — Concept: AI in marketing.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-014",
    "version": 1,
    "domain": "business",
    "topic": "AI in business",
    "concept": "AI in banking",
    "learningObjective": "Demonstrate understanding of ai in banking.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q14"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "Which of the following is an example of AI being used in the banking industry?",
    "options": [
      {
        "id": "A",
        "text": "Medical image analysis",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Study material creation",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Product recommendations",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Fraud detection and transaction monitoring",
        "isCorrect": true
      }
    ],
    "correctAnswer": "D",
    "explanation": "Correct answer is D (Fraud detection and transaction monitoring) — Concept: AI in banking.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-015",
    "version": 1,
    "domain": "business",
    "topic": "AI in business",
    "concept": "Amazon Rufus",
    "learningObjective": "Demonstrate understanding of amazon rufus.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q15"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "What is Amazon Rufus?",
    "options": [
      {
        "id": "A",
        "text": "A payment system used by Amazon employees.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "An inventory management system for warehouse workers.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "A tool used to create advertisements for sellers.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "An AI-powered shopping assistant that helps customers explore and compare products.",
        "isCorrect": true
      }
    ],
    "correctAnswer": "D",
    "explanation": "Correct answer is D (An AI-powered shopping assistant that helps customers explore and compare products.) — Concept: Amazon Rufus.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-016",
    "version": 1,
    "domain": "business",
    "topic": "AI in business",
    "concept": "Demand estimation",
    "learningObjective": "Demonstrate understanding of demand estimation.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q16"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A small food business wants to estimate how much stock it should prepare for the next day. How can AI help?",
    "options": [
      {
        "id": "A",
        "text": "By analysing previous sales data and estimating future demand.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "By automatically deciding the final selling price without any review.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "By physically preparing the food products.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "By replacing all employees in the business.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (By analysing previous sales data and estimating future demand.) — Concept: Demand estimation.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-017",
    "version": 1,
    "domain": "business",
    "topic": "AI in business",
    "concept": "Human responsibility in decisions",
    "learningObjective": "Demonstrate understanding of human responsibility in decisions.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q17"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A business uses AI to analyse sales and suggest ways to improve performance. Who is responsible for checking the calculations and making the final business decision?",
    "options": [
      {
        "id": "A",
        "text": "The software developer alone.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "The AI system alone.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "The business owner or responsible people.",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "The customers.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Correct answer is C (The business owner or responsible people.) — Concept: Human responsibility in decisions.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-018",
    "version": 1,
    "domain": "business",
    "topic": "Excel / Google Sheets and business decisions",
    "concept": "Organising business records",
    "learningObjective": "Demonstrate understanding of organising business records.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q18"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "A clothing store records its daily sales, expenses and stock details in Google Sheets. What is the main benefit of maintaining this information in one spreadsheet?",
    "options": [
      {
        "id": "A",
        "text": "It removes the need to maintain financial records.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "It automatically increases the number of customers.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "It helps organise business information and monitor performance.",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "It guarantees that the business will earn a profit.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Correct answer is C (It helps organise business information and monitor performance.) — Concept: Organising business records.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-019",
    "version": 1,
    "domain": "business",
    "topic": "Excel / Google Sheets and business decisions",
    "concept": "Revenue",
    "learningObjective": "Demonstrate understanding of revenue.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q19"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "A retail shop sells products worth ₹25,000 during a day. This amount represents:",
    "options": [
      {
        "id": "A",
        "text": "Total expenses",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Revenue",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Break-even",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Net profit",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Correct answer is B (Revenue) — Concept: Revenue.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-020",
    "version": 1,
    "domain": "business",
    "topic": "Excel / Google Sheets and business decisions",
    "concept": "Profit calculation",
    "learningObjective": "Demonstrate understanding of profit calculation.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q20"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "A small business earns ₹15,000 from sales and spends ₹12,000 on its expenses. What is its profit?",
    "options": [
      {
        "id": "A",
        "text": "₹27,000",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "₹3,000",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "₹12,000",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "₹15,000",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Correct answer is B (₹3,000) — Concept: Profit calculation.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-021",
    "version": 1,
    "domain": "business",
    "topic": "Excel / Google Sheets and business decisions",
    "concept": "Recording expenses",
    "learningObjective": "Demonstrate understanding of recording expenses.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q21"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "Why should a business record expenses such as employee wages, raw materials, packaging and wastage along with its sales?",
    "options": [
      {
        "id": "A",
        "text": "To understand the actual cost of running the business and its profitability.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "To identify which employees sell the most products.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "To increase the selling price of every product.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "To avoid recording daily sales.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (To understand the actual cost of running the business and its profitability.) — Concept: Recording expenses.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-022",
    "version": 1,
    "domain": "business",
    "topic": "Excel / Google Sheets and business decisions",
    "concept": "Break-even point",
    "learningObjective": "Demonstrate understanding of break-even point.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q22"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "A business owner wants to know the minimum sales revenue required to cover all business expenses without making a profit or loss. Which concept should they understand?",
    "options": [
      {
        "id": "A",
        "text": "Product demand",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Revenue growth",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Break-even point",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "Sales volume",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Correct answer is C (Break-even point) — Concept: Break-even point.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-023",
    "version": 1,
    "domain": "business",
    "topic": "Excel / Google Sheets and business decisions",
    "concept": "Demand and inventory planning",
    "learningObjective": "Demonstrate understanding of demand and inventory planning.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q23"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A supermarket notices that several products remain unsold and expire regularly. How can analysing its historical sales and inventory data help?",
    "options": [
      {
        "id": "A",
        "text": "It can help estimate demand and improve stock planning to reduce wastage.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "It can eliminate all operating expenses.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "It can automatically increase product prices.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "It can guarantee that every product will be sold.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (It can help estimate demand and improve stock planning to reduce wastage.) — Concept: Demand and inventory planning.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-024",
    "version": 1,
    "domain": "business",
    "topic": "Excel / Google Sheets and business decisions",
    "concept": "Contribution margin",
    "learningObjective": "Demonstrate understanding of contribution margin.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q24"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A business compares the contribution margins of different products. What does contribution margin help it understand?",
    "options": [
      {
        "id": "A",
        "text": "The total number of employees required.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "The total revenue earned by the entire business.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "How much revenue remains after deducting the included variable costs of a product.",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "The total amount spent on advertising.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Correct answer is C (How much revenue remains after deducting the included variable costs of a product.) — Concept: Contribution margin.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-025",
    "version": 1,
    "domain": "business",
    "topic": "Excel / Google Sheets and business decisions",
    "concept": "Reviewing AI analysis",
    "learningObjective": "Demonstrate understanding of reviewing ai analysis.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q25"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A business owner asks Gemini to analyse sales data and recommend ways to improve profit. What should the owner do before acting on the recommendations?",
    "options": [
      {
        "id": "A",
        "text": "Check the data, calculations and assumptions, and evaluate whether the suggestions are practical.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "Accept every recommendation because AI has analysed the data.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Ignore the original business records.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Implement all suggestions immediately.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (Check the data, calculations and assumptions, and evaluate whether the suggestions are practical.) — Concept: Reviewing AI analysis.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-026",
    "version": 1,
    "domain": "business",
    "topic": "AI for office productivity",
    "concept": "Enquiry email",
    "learningObjective": "Demonstrate understanding of enquiry email.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q26"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "A company wants to ask a new supplier about product prices, minimum order quantity and delivery time. Which type of email should it send?",
    "options": [
      {
        "id": "A",
        "text": "Enquiry email",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "Follow-up email",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Complaint email",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Confirmation email",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (Enquiry email) — Concept: Enquiry email.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-027",
    "version": 1,
    "domain": "business",
    "topic": "AI for office productivity",
    "concept": "Reviewing AI-written emails",
    "learningObjective": "Demonstrate understanding of reviewing ai-written emails.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q27"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "An employee uses AI to draft an email to a customer. Before sending it, what should the employee do?",
    "options": [
      {
        "id": "A",
        "text": "Send it immediately because AI has written it professionally.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Remove all details from the email.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Ask AI to send the email without reviewing it.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Check names, dates, prices and other important details.",
        "isCorrect": true
      }
    ],
    "correctAnswer": "D",
    "explanation": "Correct answer is D (Check names, dates, prices and other important details.) — Concept: Reviewing AI-written emails.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-028",
    "version": 1,
    "domain": "business",
    "topic": "AI for office productivity",
    "concept": "Resume preparation",
    "learningObjective": "Demonstrate understanding of resume preparation.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q28"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A fresh graduate has limited work experience but has completed academic projects, internships and certifications. How can AI help prepare their resume?",
    "options": [
      {
        "id": "A",
        "text": "Add imaginary work experience to make the resume stronger.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Replace their actual qualifications with general information.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Guarantee that they will get selected for the job.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Organise their genuine education, skills, projects and experience professionally.",
        "isCorrect": true
      }
    ],
    "correctAnswer": "D",
    "explanation": "Correct answer is D (Organise their genuine education, skills, projects and experience professionally.) — Concept: Resume preparation.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-029",
    "version": 1,
    "domain": "business",
    "topic": "AI for office productivity",
    "concept": "Applicant Tracking System",
    "learningObjective": "Demonstrate understanding of applicant tracking system.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q29"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "A company receives hundreds of job applications and wants software to organise candidate information, search resumes and track applicants. Which system can help?",
    "options": [
      {
        "id": "A",
        "text": "Content Management System (CMS)",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Customer Relationship Management (CRM)",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Applicant Tracking System (ATS)",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "Spreadsheet Chart System",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Correct answer is C (Applicant Tracking System (ATS)) — Concept: Applicant Tracking System.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-030",
    "version": 1,
    "domain": "business",
    "topic": "AI for office productivity",
    "concept": "Meeting summaries",
    "learningObjective": "Demonstrate understanding of meeting summaries.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q30"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "A manager has several pages of meeting notes and wants to prepare a short summary containing important decisions and action points. How can AI help?",
    "options": [
      {
        "id": "A",
        "text": "Organise the notes into a clear meeting summary with key action points.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "Create unrelated information to make the summary longer.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Automatically make all business decisions.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Replace the need for the original meeting records.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (Organise the notes into a clear meeting summary with key action points.) — Concept: Meeting summaries.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-031",
    "version": 1,
    "domain": "business",
    "topic": "AI for business planning and promotion",
    "concept": "Target customers",
    "learningObjective": "Demonstrate understanding of target customers.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q31"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A person wants to start a home-based bakery. Before preparing a business plan, what should they understand first?",
    "options": [
      {
        "id": "A",
        "text": "The target customers, their needs and the product or service to offer.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "How many social media followers they can gain.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Which AI tool can guarantee business success.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Which font to use in advertisements.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (The target customers, their needs and the product or service to offer.) — Concept: Target customers.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-032",
    "version": 1,
    "domain": "business",
    "topic": "AI for business planning and promotion",
    "concept": "Business plan components",
    "learningObjective": "Demonstrate understanding of business plan components.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q32"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A business owner asks AI to prepare a business plan for a new clothing store. Which of the following is an important part of that plan?",
    "options": [
      {
        "id": "A",
        "text": "Only the store's name and logo.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Only the number of social media posts.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Only the owner's personal preferences.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Target customers, competitors, pricing, costs, operations and possible risks.",
        "isCorrect": true
      }
    ],
    "correctAnswer": "D",
    "explanation": "Correct answer is D (Target customers, competitors, pricing, costs, operations and possible risks.) — Concept: Business plan components.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-033",
    "version": 1,
    "domain": "business",
    "topic": "AI for business planning and promotion",
    "concept": "Targeted promotion",
    "learningObjective": "Demonstrate understanding of targeted promotion.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q33"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A restaurant wants to promote its new meal subscription to nearby office employees. Which AI-assisted activity would be most suitable?",
    "options": [
      {
        "id": "A",
        "text": "Increase menu prices without analysing costs or customers.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Generate Instagram content ideas and WhatsApp promotional messages for office employees.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Prepare unrelated advertisements for school students.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Create a list of employees' personal passwords.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Correct answer is B (Generate Instagram content ideas and WhatsApp promotional messages for office employees.) — Concept: Targeted promotion.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-034",
    "version": 1,
    "domain": "business",
    "topic": "AI for business planning and promotion",
    "concept": "Pricing decisions",
    "learningObjective": "Demonstrate understanding of pricing decisions.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q34"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A business receives an AI-generated suggestion to sell a product at ₹99. What should the owner check before deciding the selling price?",
    "options": [
      {
        "id": "A",
        "text": "Whether the price covers costs and is reasonable for the target customers.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "Whether AI has suggested the same price to another business.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Whether the price looks attractive in an advertisement.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Whether competitors use the same colour in their packaging.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (Whether the price covers costs and is reasonable for the target customers.) — Concept: Pricing decisions.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-035",
    "version": 1,
    "domain": "business",
    "topic": "AI for business planning and promotion",
    "concept": "Operational feasibility",
    "learningObjective": "Demonstrate understanding of operational feasibility.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q35"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "AI generates a business plan suggesting that a company can handle 100 customer orders per hour. What should the business owner do before accepting this suggestion?",
    "options": [
      {
        "id": "A",
        "text": "Check staff availability, supplier capacity, preparation time and other operational requirements.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "Immediately advertise that the company can handle unlimited orders.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Ignore the costs involved in fulfilling the orders.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Assume the estimate is correct because AI generated it.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (Check staff availability, supplier capacity, preparation time and other operational requirements.) — Concept: Operational feasibility.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-036",
    "version": 1,
    "domain": "business",
    "topic": "AI for business presentations",
    "concept": "Presentation outline",
    "learningObjective": "Demonstrate understanding of presentation outline.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q36"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A company needs to present its quarterly business performance to management. Before creating the slides, what is a useful first step?",
    "options": [
      {
        "id": "A",
        "text": "Add animations and transitions to every slide.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Select random images for the presentation.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Prepare a clear outline of the main topics and key points to be presented.",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "Choose a background colour without reviewing the content.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Correct answer is C (Prepare a clear outline of the main topics and key points to be presented.) — Concept: Presentation outline.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-037",
    "version": 1,
    "domain": "business",
    "topic": "AI for business presentations",
    "concept": "Gamma",
    "learningObjective": "Demonstrate understanding of gamma.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q37"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "A student has prepared a presentation outline and wants an AI tool to turn it into a structured slide deck with layouts and designs. Which tool is most suitable?",
    "options": [
      {
        "id": "A",
        "text": "Google Maps",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Gamma",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Google Sheets",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Applicant Tracking System (ATS)",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Correct answer is B (Gamma) — Concept: Gamma.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-038",
    "version": 1,
    "domain": "business",
    "topic": "AI for business presentations",
    "concept": "Presentation design",
    "learningObjective": "Demonstrate understanding of presentation design.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q38"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "A business presentation contains too much text, small fonts and unrelated images. What would be the best way to improve it?",
    "options": [
      {
        "id": "A",
        "text": "Keep all information on a single slide.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Use short key points, readable text and relevant visuals.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Add more paragraphs to every slide.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Use larger amounts of decorative text.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Correct answer is B (Use short key points, readable text and relevant visuals.) — Concept: Presentation design.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-039",
    "version": 1,
    "domain": "business",
    "topic": "Practical AI toolkit and quick reference",
    "concept": "Google Sheets and Gemini",
    "learningObjective": "Demonstrate understanding of google sheets and gemini.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q39"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 2,
    "statement": "A business owner wants to organise sales records, perform calculations and understand business performance with AI assistance. Which combination would be most suitable?",
    "options": [
      {
        "id": "A",
        "text": "Google Sheets and Gemini",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "ChatGPT and Gamma",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Canva and Google Maps",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Gamma and Canva",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Correct answer is A (Google Sheets and Gemini) — Concept: Google Sheets and Gemini.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-040",
    "version": 1,
    "domain": "business",
    "topic": "Practical AI toolkit and quick reference",
    "concept": "Verifying business reports",
    "learningObjective": "Demonstrate understanding of verifying business reports.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q40"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "statement": "An employee uses AI to prepare a business report containing important figures and information. What should the employee do before sharing the report?",
    "options": [
      {
        "id": "A",
        "text": "Share it immediately without reviewing the content.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Assume all AI-generated information is accurate.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Remove all original business records.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Verify important information and review the report before sharing it.",
        "isCorrect": true
      }
    ],
    "correctAnswer": "D",
    "explanation": "Correct answer is D (Verify important information and review the report before sharing it.) — Concept: Verifying business reports.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-D41",
    "version": 1,
    "domain": "business",
    "topic": "AI fundamentals",
    "concept": "Understanding AI and Generative AI",
    "shortTitle": "Understanding AI",
    "learningObjective": "Explain Artificial Intelligence and Generative AI in plain language with an everyday business example.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q41"
    },
    "type": "descriptive",
    "difficulty": "medium",
    "marks": 5,
    "statement": "A small business owner asks what Artificial Intelligence and Generative AI mean in simple terms. Explain both in plain language and give one practical example of how AI can help in everyday business work.",
    "instructions": [
      "Explain regular AI and Generative AI in everyday, non-technical language.",
      "Give one clear everyday business example (such as drafting replies, sorting feedback, or summarizing bills)."
    ],
    "responsePlaceholder": "Explain AI and Generative AI in simple words with one business example...",
    "suggestedWords": "80–120",
    "maxCharacters": 1200,
    "practicalCriteria": [
      {
        "id": "BBA-D41-R1",
        "title": "Understanding Artificial Intelligence",
        "description": "Explains AI and Generative AI clearly in simple language and provides one practical everyday business example.",
        "marks": 5
      }
    ],
    "correctAnswer": "Evaluated manually by instructor against clear explanation of AI, Generative AI, and one everyday business example.",
    "explanation": "Instructor rubric evaluation for Q41: Understanding AI (5 marks).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-D42",
    "version": 1,
    "domain": "business",
    "topic": "Prompt engineering",
    "concept": "Effective prompting and SCOPE approach",
    "shortTitle": "Communicating with AI",
    "learningObjective": "Explain how clear prompts and the SCOPE approach improve AI outputs in business.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q42"
    },
    "type": "descriptive",
    "difficulty": "medium",
    "marks": 5,
    "statement": "Why do vague instructions often produce weak AI responses? Explain what makes a prompt clear and useful, and briefly describe how you would structure a prompt using the SCOPE approach (where O stands for Objective) with a simple business example.",
    "instructions": [
      "Explain why context and clear details improve AI responses.",
      "Show how the SCOPE prompting approach (including Objective) shapes a practical business prompt."
    ],
    "responsePlaceholder": "Explain clear prompting, the SCOPE approach, and a simple business prompt example...",
    "suggestedWords": "80–120",
    "maxCharacters": 1200,
    "practicalCriteria": [
      {
        "id": "BBA-D42-R1",
        "title": "Communicating Effectively with AI",
        "description": "Explains what makes an effective prompt, covers the SCOPE approach, and gives a clear business example.",
        "marks": 5
      }
    ],
    "correctAnswer": "Evaluated manually by instructor against clear explanation of prompt quality, SCOPE structure, and example.",
    "explanation": "Instructor rubric evaluation for Q42: Communicating with AI (5 marks).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-D43",
    "version": 1,
    "domain": "business",
    "topic": "AI in business",
    "concept": "AI value across business departments",
    "shortTitle": "AI in Business",
    "learningObjective": "Explain practical AI applications across two business departments while keeping human ownership.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q43"
    },
    "type": "descriptive",
    "difficulty": "medium",
    "marks": 5,
    "statement": "Choose any two business departments (such as HR, Marketing, Finance, Sales, or Customer Support) and explain how AI can assist daily work in each department while the business team stays responsible for final decisions.",
    "instructions": [
      "Pick two distinct business departments.",
      "Describe one practical AI task per department and note why human review remains necessary."
    ],
    "responsePlaceholder": "Choose two departments and explain how AI helps each...",
    "suggestedWords": "100–150",
    "maxCharacters": 1500,
    "practicalCriteria": [
      {
        "id": "BBA-D43-R1",
        "title": "AI in Business",
        "description": "Selects two business departments and clearly explains practical AI uses alongside human decision ownership.",
        "marks": 5
      }
    ],
    "correctAnswer": "Evaluated manually by instructor across two selected business departments and human oversight.",
    "explanation": "Instructor rubric evaluation for Q43: AI in Business (5 marks).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-D44",
    "version": 1,
    "domain": "business",
    "topic": "Excel / Google Sheets and business decisions",
    "concept": "Google Sheets and Gemini decision support",
    "shortTitle": "Data Analysis",
    "learningObjective": "Explain how Google Sheets and Gemini help organise sales/expenses and support business decisions.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q44"
    },
    "type": "descriptive",
    "difficulty": "medium",
    "marks": 5,
    "statement": "Explain how a business can combine Google Sheets and Gemini to organise sales or expense data and understand performance. Give a simple example of one business decision this could help support.",
    "instructions": [
      "Explain how clean tables/formulas in Google Sheets pair with Gemini analysis.",
      "Provide one concrete example (e.g., spotting slow stock, tracking expenses, or comparing monthly profit)."
    ],
    "responsePlaceholder": "Explain how Google Sheets and Gemini work together with a decision example...",
    "suggestedWords": "80–120",
    "maxCharacters": 1200,
    "practicalCriteria": [
      {
        "id": "BBA-D44-R1",
        "title": "Data Analysis and Business Decision-Making",
        "description": "Explains pairing Google Sheets with Gemini for sales/expense analysis and supports it with a practical business example.",
        "marks": 5
      }
    ],
    "correctAnswer": "Evaluated manually by instructor against Google Sheets + Gemini explanation and business decision example.",
    "explanation": "Instructor rubric evaluation for Q44: Data Analysis (5 marks).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  },
  {
    "id": "BBA-D45",
    "version": 1,
    "domain": "business",
    "topic": "Practical AI toolkit and quick reference",
    "concept": "Practical digital toolkit and AI verification",
    "shortTitle": "Digital Toolkit",
    "learningObjective": "Explain four internship digital tools for business use and why AI outputs must be verified.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q45"
    },
    "type": "descriptive",
    "difficulty": "medium",
    "marks": 10,
    "statement": "Explain how any four AI or digital tools covered during the internship can help a small business, and explain why AI-generated figures, drafts, and claims must always be reviewed and verified before sharing or acting on them.",
    "instructions": [
      "Describe practical business uses for four distinct tools (e.g., ChatGPT/Gemini, Google Sheets, Gamma presentations, professional email/resume tools).",
      "Clearly explain the risks of skipping verification and what a business owner should check before using AI outputs."
    ],
    "responsePlaceholder": "Cover four practical tools for a business and explain why verification matters...",
    "suggestedWords": "150–220",
    "maxCharacters": 2200,
    "practicalCriteria": [
      {
        "id": "BBA-D45-R1",
        "title": "Your Digital Toolkit & Verification",
        "description": "Covers four internship tools with clear business applications and explains why human verification of AI outputs is essential.",
        "marks": 10
      }
    ],
    "correctAnswer": "Evaluated manually by instructor across four practical tools (8 marks) and verification discipline (2 marks).",
    "explanation": "Instructor rubric evaluation for Q45: Digital Toolkit (10 marks).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  }
];

/**
 * Legacy single-essay Q41 retained read-only for existing historical submissions/exams.
 */
export const BBA_LEGACY_QUESTIONS: Question[] = [
  {
    "id": "BBA-041",
    "version": 1,
    "domain": "business",
    "topic": "Internship learning report",
    "concept": "Applying AI and digital skills to a small business",
    "learningObjective": "Explain internship learning in practical language and show how AI and digital tools can create value for a business.",
    "source": {
      "file": "BBA Internship Final Question Paper",
      "section": "Q41"
    },
    "type": "descriptive",
    "difficulty": "medium",
    "marks": 30,
    "statement": "You have successfully completed your 15-day AI and Digital Skills Internship. Imagine that a small business owner approaches you and asks: \"I've heard a lot about AI, ChatGPT, Gemini and other digital tools. But I don't understand how they can actually help my business. You have recently completed an AI and Digital Skills internship. Can you explain what you've learned and how I could use it?\" Prepare a short report for the business owner using the knowledge you gained during your internship. Cover the five areas in the grading rubric.",
    "instructions": [
      "Write in your own words and use simple language.",
      "Use practical business examples wherever possible.",
      "Organise your answer with headings.",
      "You do not need complicated technical definitions.",
      "Focus on explaining what you understood and how the knowledge can be useful to a business.",
      "Imagine you are explaining these concepts to a business owner who has never used AI. Your goal is to make them understand how these tools can create value for their business."
    ],
    "responsePlaceholder": "Write your report here...",
    "practicalCriteria": [
      {
        "id": "BBA-041-R1",
        "title": "Understanding Artificial Intelligence",
        "description": "Explain AI and Generative AI in simple language and give one example of how AI can help in everyday business activities.",
        "marks": 5
      },
      {
        "id": "BBA-041-R2",
        "title": "Communicating Effectively with AI",
        "description": "Explain how to give useful instructions to AI, what makes a good prompt, and briefly explain the SCOPE approach.",
        "marks": 5
      },
      {
        "id": "BBA-041-R3",
        "title": "AI in Business",
        "description": "Choose any two business departments, such as HR, Marketing, Finance, Sales or Customer Support, and explain how AI can help them.",
        "marks": 5
      },
      {
        "id": "BBA-041-R4",
        "title": "Data Analysis and Business Decision-Making",
        "description": "Explain how Google Sheets and Gemini can help organise sales information, understand expenses and analyse performance. Give a simple business example.",
        "marks": 5
      },
      {
        "id": "BBA-041-R5",
        "title": "Your Digital Toolkit",
        "description": "Explain how any four tools introduced during the internship can help a business, and mention why AI-generated information should be reviewed and verified.",
        "marks": 10
      }
    ],
    "correctAnswer": "Evaluated manually by instructor using the five-criterion descriptive grading rubric.",
    "explanation": "Instructor rubric evaluation across five internship report criteria totaling 30 marks.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-12-08T00:00:00.000Z",
    "updatedAt": "2026-12-08T00:00:00.000Z",
    "approvedAt": "2026-12-08T00:00:00.000Z"
  }
];

export const ALL_BBA_QUESTIONS: Question[] = [...BBA_QUESTIONS, ...BBA_LEGACY_QUESTIONS];
