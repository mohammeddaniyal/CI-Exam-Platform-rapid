import fs from 'fs';
import path from 'path';
import { ExamRepository } from '../src/lib/data/exam-repository';
import { resetDatabase } from './reset-test-db';
import { Question } from '@/types/question';

interface StudentSeedProfile {
  studentName: string;
  studentEmail: string;
  scenario: 'A' | 'B' | 'C' | 'D';
  scenarioDescription: string;
  objectiveAccuracy: number; // 0.0 - 1.0
  practicalAnswers: {
    q1Html: string;
    q1Css: string;
    q2Html: string;
    q2Css: string;
    q3Html: string;
    q3Css: string;
  };
  practicalGrades?: Record<string, {
    criteria: Record<string, number>;
    feedback: string;
  }>;
  shouldFinalize?: boolean;
  shouldPublish?: boolean;
}

export function seedTestDatabase() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed database in production environment.');
  }

  // 1. Reset database first to establish a clean, predictable state
  resetDatabase({ silent: true });

  const EXAM_ID = 'exam-html-css-foundations';
  const exam = ExamRepository.getExam(EXAM_ID);
  if (!exam) {
    throw new Error(`Default examination "${EXAM_ID}" could not be loaded.`);
  }

  // Fetch all canonical objective questions in the examination
  const allQIds = exam.sections.flatMap(s => s.questionIds);
  const objectiveQuestions: Question[] = [];
  const practicalQIds = exam.sections.find(s => s.order === 7 || s.title.includes('Practical'))?.questionIds || [
    'HTML-D04-S01-001',
    'CSS-D12-S02-001',
    'CSS-D09-S01-001'
  ];

  for (const qId of allQIds) {
    if (!practicalQIds.includes(qId)) {
      const q = ExamRepository.getQuestionById(qId);
      if (q) objectiveQuestions.push(q);
    }
  }

  // 2. Profiles for the 10 realistic Indian students across Scenarios A, B, C, D
  const studentProfiles: StudentSeedProfile[] = [
    // ------------------------------------------------------------------------
    // SCENARIO A: Awaiting Practical Evaluation (3 Students)
    // ------------------------------------------------------------------------
    {
      studentName: 'Aarav Sharma',
      studentEmail: 'aarav.sharma@example.com',
      scenario: 'A',
      scenarioDescription: 'Awaiting Practical Evaluation (Ungraded, 0 Practical Reviews)',
      objectiveAccuracy: 0.90, // ~76/85 objective marks
      practicalAnswers: {
        q1Html: `<form action="/submit" method="POST">\n  <label for="fullName">Full Name</label>\n  <input type="text" id="fullName" name="fullName" required>\n\n  <label for="userEmail">Email</label>\n  <input type="email" id="userEmail" name="email" placeholder="Enter your email">\n\n  <button type="submit">Submit Application</button>\n</form>`,
        q1Css: `form { display: flex; flex-direction: column; gap: 12px; max-width: 360px; font-family: sans-serif; }\ninput, button { padding: 8px 12px; border-radius: 4px; }\nbutton { background: #2563eb; color: #fff; border: none; cursor: pointer; }`,
        q2Html: `<div class="gallery">\n  <div class="item">Card 1</div>\n  <div class="item">Card 2</div>\n  <div class="item">Card 3</div>\n  <div class="item">Card 4</div>\n  <div class="item">Card 5</div>\n  <div class="item">Card 6</div>\n</div>`,
        q2Css: `.gallery {\n  display: grid;\n  grid-template-columns: 1fr 1fr 1fr;\n  gap: 16px;\n}\n.item {\n  background: #f1f5f9;\n  padding: 24px;\n  text-align: center;\n  border-radius: 8px;\n  font-family: sans-serif;\n}`,
        q3Html: `<header class="navbar">\n  <div class="logo"><strong>CodeImpact</strong></div>\n  <nav class="nav-links">\n    <a href="#">Home</a>\n    <a href="#">Courses</a>\n    <a href="#">Contact</a>\n  </nav>\n</header>`,
        q3Css: `.navbar {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n  padding: 12px 20px;\n  background: #0f172a;\n  color: #fff;\n}\n.nav-links {\n  display: flex;\n  gap: 16px;\n}\n.nav-links a { color: #94a3b8; text-decoration: none; }`
      }
    },
    {
      studentName: 'Aditi Verma',
      studentEmail: 'aditi.verma@example.com',
      scenario: 'A',
      scenarioDescription: 'Awaiting Practical Evaluation (Ungraded, 0 Practical Reviews)',
      objectiveAccuracy: 0.82, // ~70/85 objective marks
      practicalAnswers: {
        q1Html: `<form>\n  <label for="name">Full Name</label>\n  <input type="text" id="name" required>\n  <label for="email">Email</label>\n  <input type="email" id="email" placeholder="Enter your email">\n  <button>Submit Application</button>\n</form>`,
        q1Css: `form { display: grid; gap: 8px; max-width: 300px; }`,
        q2Html: `<div class="gallery">\n  <div>1</div><div>2</div><div>3</div><div>4</div>\n</div>`,
        q2Css: `.gallery {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 16px;\n}`,
        q3Html: `<nav class="navbar">\n  <span class="logo">Brand</span>\n  <div class="nav-links"><a href="#">Link 1</a><a href="#">Link 2</a></div>\n</nav>`,
        q3Css: `.navbar {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n}\n.nav-links {\n  display: flex;\n  gap: 16px;\n}`
      }
    },
    {
      studentName: 'Rahul Patel',
      studentEmail: 'rahul.patel@example.com',
      scenario: 'A',
      scenarioDescription: 'Awaiting Practical Evaluation (Ungraded, 0 Practical Reviews)',
      objectiveAccuracy: 0.65, // ~55/85 objective marks
      practicalAnswers: {
        q1Html: `<form>\n  <p>Full Name: <input type="text" name="name"></p>\n  <p>Email: <input type="text" placeholder="Enter your email"></p>\n  <input type="submit" value="Submit Application">\n</form>`,
        q1Css: `input { margin-bottom: 8px; }`,
        q2Html: `<div class="gallery">\n  <div class="box">Item A</div><div class="box">Item B</div><div class="box">Item C</div>\n</div>`,
        q2Css: `.gallery {\n  display: grid;\n  grid-template-columns: 33.3% 33.3% 33.3%;\n  gap: 16px;\n}`,
        q3Html: `<div class="navbar">\n  <div>LOGO</div>\n  <div class="nav-links"><a href="#">Home</a><a href="#">About</a></div>\n</div>`,
        q3Css: `.navbar {\n  display: flex;\n  justify-content: space-between;\n}\n.nav-links { display: flex; }`
      }
    },

    // ------------------------------------------------------------------------
    // SCENARIO B: Partially Graded (2 Students)
    // ------------------------------------------------------------------------
    {
      studentName: 'Priya Singh',
      studentEmail: 'priya.singh@example.com',
      scenario: 'B',
      scenarioDescription: 'Partially Graded (Task 1 Graded with 5/5, Tasks 2 & 3 Pending)',
      objectiveAccuracy: 0.88, // ~75/85 objective marks
      practicalAnswers: {
        q1Html: `<form method="POST">\n  <label for="applicantName">Full Name</label>\n  <input type="text" id="applicantName" name="applicantName" required>\n  <label for="applicantEmail">Email</label>\n  <input type="email" id="applicantEmail" name="applicantEmail" placeholder="Enter your email">\n  <button type="submit">Submit Application</button>\n</form>`,
        q1Css: `form { display: flex; flex-direction: column; gap: 10px; max-width: 320px; }\ninput { padding: 6px 10px; border: 1px solid #ccc; }\nbutton { background: #16a34a; color: white; padding: 8px; border: none; }`,
        q2Html: `<div class="gallery">\n  <div>Image 1</div><div>Image 2</div><div>Image 3</div>\n</div>`,
        q2Css: `.gallery {\n  display: grid;\n  grid-template-columns: 1fr 1fr 1fr;\n  gap: 16px;\n}`,
        q3Html: `<header class="navbar">\n  <span class="logo">Logo</span>\n  <nav class="nav-links"><a href="#">Home</a><a href="#">About</a></nav>\n</header>`,
        q3Css: `.navbar {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n}\n.nav-links { display: flex; gap: 16px; }`
      },
      practicalGrades: {
        'HTML-D04-S01-001': {
          criteria: { 'crit-1': 1, 'crit-2': 1, 'crit-3': 1, 'crit-4': 1, 'crit-5': 1 },
          feedback: 'Excellent semantic form layout. Proper label-for/id linkage and required attribute in place.'
        }
      }
    },
    {
      studentName: 'Arjun Mehta',
      studentEmail: 'arjun.mehta@example.com',
      scenario: 'B',
      scenarioDescription: 'Partially Graded (Tasks 1 & 2 Graded, Task 3 Pending)',
      objectiveAccuracy: 0.80, // ~68/85 objective marks
      practicalAnswers: {
        q1Html: `<form>\n  <label>Full Name</label>\n  <input type="text" id="fn" required>\n  <label for="em">Email</label>\n  <input type="email" id="em" placeholder="Enter your email">\n  <button type="submit">Submit Application</button>\n</form>`,
        q1Css: `form { display: flex; flex-direction: column; gap: 8px; }`,
        q2Html: `<div class="gallery">\n  <div class="col">1</div><div class="col">2</div><div class="col">3</div>\n</div>`,
        q2Css: `.gallery {\n  display: grid;\n  grid-template-columns: 1fr 1fr 1fr;\n  gap: 16px;\n}`,
        q3Html: `<div class="navbar">\n  <h2>CI</h2>\n  <div class="nav-links"><a href="#">A</a><a href="#">B</a></div>\n</div>`,
        q3Css: `.navbar {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n}\n.nav-links { display: flex; gap: 16px; }`
      },
      practicalGrades: {
        'HTML-D04-S01-001': {
          criteria: { 'crit-1': 1, 'crit-2': 0, 'crit-3': 1, 'crit-4': 1, 'crit-5': 1 },
          feedback: 'Label is missing "for" attribute matching the input id on the full name field.'
        },
        'CSS-D12-S02-001': {
          criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 1 },
          feedback: 'Clean CSS Grid layout with proper fr units and 16px gap spacing.'
        }
      }
    },

    // ------------------------------------------------------------------------
    // SCENARIO C: Fully Graded but Unpublished (2 Students)
    // ------------------------------------------------------------------------
    {
      studentName: 'Sneha Gupta',
      studentEmail: 'sneha.gupta@example.com',
      scenario: 'C',
      scenarioDescription: 'Fully Graded but Unpublished (Finalized, Ready to Publish)',
      objectiveAccuracy: 0.92, // ~78/85 objective marks
      practicalAnswers: {
        q1Html: `<form action="/submit" method="post">\n  <label for="full_name">Full Name</label>\n  <input type="text" id="full_name" name="name" required>\n  <label for="email_addr">Email</label>\n  <input type="email" id="email_addr" name="email" placeholder="Enter your email">\n  <button type="submit">Submit Application</button>\n</form>`,
        q1Css: `form { max-width: 320px; display: grid; gap: 10px; font-family: system-ui; }`,
        q2Html: `<div class="gallery">\n  <div class="card">Card 1</div><div class="card">Card 2</div><div class="card">Card 3</div>\n</div>`,
        q2Css: `.gallery {\n  display: grid;\n  grid-template-columns: 1fr 1fr 1fr;\n  gap: 16px;\n}\n.card { background: #f8fafc; border: 1px solid #e2e8f0; padding: 20px; border-radius: 6px; }`,
        q3Html: `<header class="navbar">\n  <div class="logo">Brand</div>\n  <nav class="nav-links"><a href="#">Home</a><a href="#">Docs</a></nav>\n</header>`,
        q3Css: `.navbar {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n  padding: 10px 16px;\n}\n.nav-links { display: flex; gap: 16px; }`
      },
      practicalGrades: {
        'HTML-D04-S01-001': {
          criteria: { 'crit-1': 1, 'crit-2': 1, 'crit-3': 1, 'crit-4': 1, 'crit-5': 1 },
          feedback: 'Flawless semantic markup and form accessibility standards.'
        },
        'CSS-D12-S02-001': {
          criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 1 },
          feedback: 'Precise CSS Grid columns and appropriate gap parameter.'
        },
        'CSS-D09-S01-001': {
          criteria: { 'crit-1': 1, 'crit-2': 2, 'crit-3': 1, 'crit-4': 1 },
          feedback: 'Well-structured flexbox navigation header with clean vertical centering.'
        }
      },
      shouldFinalize: true
    },
    {
      studentName: 'Rohan Jain',
      studentEmail: 'rohan.jain@example.com',
      scenario: 'C',
      scenarioDescription: 'Fully Graded but Unpublished (Finalized, Ready to Publish)',
      objectiveAccuracy: 0.74, // ~63/85 objective marks
      practicalAnswers: {
        q1Html: `<form>\n  <label for="name">Full Name</label>\n  <input type="text" id="name">\n  <label for="email">Email</label>\n  <input type="email" id="email" placeholder="Enter your email">\n  <button type="submit">Submit Application</button>\n</form>`,
        q1Css: `form { display: flex; flex-direction: column; gap: 8px; }`,
        q2Html: `<div class="gallery"><div>A</div><div>B</div><div>C</div></div>`,
        q2Css: `.gallery {\n  display: grid;\n  grid-template-columns: 1fr 1fr 1fr;\n}`,
        q3Html: `<div class="navbar">\n  <div>Logo</div>\n  <div class="nav-links"><a href="#">Link 1</a><a href="#">Link 2</a></div>\n</div>`,
        q3Css: `.navbar {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n}\n.nav-links { display: flex; }`
      },
      practicalGrades: {
        'HTML-D04-S01-001': {
          criteria: { 'crit-1': 1, 'crit-2': 1, 'crit-3': 1, 'crit-4': 0, 'crit-5': 1 },
          feedback: 'Omitted required attribute on the full name field.'
        },
        'CSS-D12-S02-001': {
          criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 0 },
          feedback: 'Missing the 16px gap specification between grid items.'
        },
        'CSS-D09-S01-001': {
          criteria: { 'crit-1': 1, 'crit-2': 2, 'crit-3': 1, 'crit-4': 0 },
          feedback: 'Nav-links missing gap between items.'
        }
      },
      shouldFinalize: true
    },

    // ------------------------------------------------------------------------
    // SCENARIO D: Published Results (3 Students: High, Average, Needs Revision)
    // ------------------------------------------------------------------------
    {
      studentName: 'Ananya Mishra',
      studentEmail: 'ananya.mishra@example.com',
      scenario: 'D',
      scenarioDescription: 'Published Result — High Score / Clear Pass (~95%)',
      objectiveAccuracy: 0.98, // ~83/85 objective marks
      practicalAnswers: {
        q1Html: `<form action="/apply" method="POST">\n  <div class="form-group">\n    <label for="applicant-name">Full Name</label>\n    <input type="text" id="applicant-name" name="name" required>\n  </div>\n  <div class="form-group">\n    <label for="applicant-email">Email</label>\n    <input type="email" id="applicant-email" name="email" placeholder="Enter your email">\n  </div>\n  <button type="submit">Submit Application</button>\n</form>`,
        q1Css: `form { display: flex; flex-direction: column; gap: 14px; max-width: 380px; }\nlabel { font-weight: 600; font-size: 13px; }\ninput { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 6px; }\nbutton { background: #2563eb; color: #fff; padding: 10px; border: none; border-radius: 6px; font-weight: 600; cursor: pointer; }`,
        q2Html: `<div class="gallery">\n  <div class="card">Card 1</div>\n  <div class="card">Card 2</div>\n  <div class="card">Card 3</div>\n  <div class="card">Card 4</div>\n  <div class="card">Card 5</div>\n  <div class="card">Card 6</div>\n</div>`,
        q2Css: `.gallery {\n  display: grid;\n  grid-template-columns: 1fr 1fr 1fr;\n  gap: 16px;\n}\n.card {\n  background: #f8fafc;\n  border: 1px solid #e2e8f0;\n  padding: 24px;\n  text-align: center;\n  border-radius: 8px;\n  font-family: sans-serif;\n}`,
        q3Html: `<header class="navbar">\n  <div class="brand"><strong>CodeImpact</strong></div>\n  <nav class="nav-links">\n    <a href="#about">About</a>\n    <a href="#curriculum">Curriculum</a>\n    <a href="#contact">Contact</a>\n  </nav>\n</header>`,
        q3Css: `.navbar {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n  padding: 14px 24px;\n  background: #0f172a;\n  color: #ffffff;\n}\n.nav-links {\n  display: flex;\n  gap: 16px;\n}\n.nav-links a {\n  color: #94a3b8;\n  text-decoration: none;\n  font-size: 14px;\n}`
      },
      practicalGrades: {
        'HTML-D04-S01-001': {
          criteria: { 'crit-1': 1, 'crit-2': 1, 'crit-3': 1, 'crit-4': 1, 'crit-5': 1 },
          feedback: 'Exceptional form architecture, proper semantic input types and accessible label associations.'
        },
        'CSS-D12-S02-001': {
          criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 1 },
          feedback: 'Perfect responsive grid layout using fractional units and clean spacing.'
        },
        'CSS-D09-S01-001': {
          criteria: { 'crit-1': 1, 'crit-2': 2, 'crit-3': 1, 'crit-4': 1 },
          feedback: 'Comprehensive flexbox navigation header with clean spacing and vertical centering.'
        }
      },
      shouldFinalize: true,
      shouldPublish: true
    },
    {
      studentName: 'Karan Yadav',
      studentEmail: 'karan.yadav@example.com',
      scenario: 'D',
      scenarioDescription: 'Published Result — Average Score / Clear Pass (~72%)',
      objectiveAccuracy: 0.73, // ~62/85 objective marks
      practicalAnswers: {
        q1Html: `<form>\n  <label for="name">Full Name</label>\n  <input type="text" id="name" required>\n  <label for="email">Email</label>\n  <input type="email" id="email">\n  <button type="submit">Submit Application</button>\n</form>`,
        q1Css: `form { display: flex; flex-direction: column; gap: 8px; }`,
        q2Html: `<div class="gallery"><div>1</div><div>2</div><div>3</div></div>`,
        q2Css: `.gallery {\n  display: grid;\n  grid-template-columns: 1fr 1fr 1fr;\n  gap: 16px;\n}`,
        q3Html: `<div class="navbar">\n  <span>Logo</span>\n  <div class="nav-links"><a href="#">Home</a><a href="#">About</a></div>\n</div>`,
        q3Css: `.navbar {\n  display: flex;\n  justify-content: space-between;\n}\n.nav-links { display: flex; gap: 16px; }`
      },
      practicalGrades: {
        'HTML-D04-S01-001': {
          criteria: { 'crit-1': 1, 'crit-2': 1, 'crit-3': 0, 'crit-4': 1, 'crit-5': 1 },
          feedback: 'Good form elements; remember to include the required placeholder attribute on the email input.'
        },
        'CSS-D12-S02-001': {
          criteria: { 'crit-1': 2, 'crit-2': 2, 'crit-3': 0 },
          feedback: 'Good 3-column grid structure; missed the 16px gap requirement.'
        },
        'CSS-D09-S01-001': {
          criteria: { 'crit-1': 1, 'crit-2': 2, 'crit-3': 0, 'crit-4': 1 },
          feedback: 'Used space-between correctly, but items are not vertically centered along the cross axis.'
        }
      },
      shouldFinalize: true,
      shouldPublish: true
    },
    {
      studentName: 'Neha Tiwari',
      studentEmail: 'neha.tiwari@example.com',
      scenario: 'D',
      scenarioDescription: 'Published Result — Lower Score / Needs Revision (~45%, < 60% Pass Mark)',
      objectiveAccuracy: 0.48, // ~41/85 objective marks
      practicalAnswers: {
        q1Html: `<form>\n  Full Name: <input type="text">\n  Email: <input type="text">\n  <input type="submit" value="Submit Application">\n</form>`,
        q1Css: `input { display: block; margin: 4px 0; }`,
        q2Html: `<div class="gallery">\n  <div class="item">A</div><div class="item">B</div><div class="item">C</div>\n</div>`,
        q2Css: `.gallery .item {\n  float: left;\n  width: 30%;\n  margin: 1%;\n}`,
        q3Html: `<div class="navbar">\n  <a href="#">Home</a>\n  <a href="#">About</a>\n</div>`,
        q3Css: `.navbar a {\n  margin-right: 10px;\n}`
      },
      practicalGrades: {
        'HTML-D04-S01-001': {
          criteria: { 'crit-1': 1, 'crit-2': 0, 'crit-3': 0, 'crit-4': 0, 'crit-5': 1 },
          feedback: 'Missing semantic label associations, email input type, and validation attributes.'
        },
        'CSS-D12-S02-001': {
          criteria: { 'crit-1': 0, 'crit-2': 0, 'crit-3': 0 },
          feedback: 'Did not use CSS Grid. Floats are deprecated for multi-column gallery layouts.'
        },
        'CSS-D09-S01-001': {
          criteria: { 'crit-1': 0, 'crit-2': 0, 'crit-3': 0, 'crit-4': 0 },
          feedback: 'Did not use display: flex. Missed justification and alignment properties.'
        }
      },
      shouldFinalize: true,
      shouldPublish: true
    }
  ];

  // 3. Seed submissions iteratively through the official repository abstraction
  const seededRecords: Array<{
    studentName: string;
    studentEmail: string;
    studentReference: string;
    accessCode: string;
    scenario: string;
    scenarioDescription: string;
    submissionId: string;
    evaluationStatus: string;
    marksObtained: number;
    totalMarks: number;
    percentage: number;
    passed?: boolean;
  }> = [];

  for (let idx = 0; idx < studentProfiles.length; idx++) {
    const profile = studentProfiles[idx];

    // Begin submission
    const startResult = ExamRepository.startSubmission(EXAM_ID, {
      studentName: profile.studentName,
      studentEmail: profile.studentEmail,
      clientAttemptKey: `seed-attempt-${idx + 1}-${profile.studentName.toLowerCase().replace(/\s+/g, '-')}`
    });

    const submissionId = startResult.id;
    const plaintextAccessCode = startResult.accessCode;
    const studentReference = startResult.studentReference;

    // Answer objective questions based on target accuracy
    for (let qIdx = 0; qIdx < objectiveQuestions.length; qIdx++) {
      const q = objectiveQuestions[qIdx];
      const isCorrect = (qIdx / objectiveQuestions.length) < profile.objectiveAccuracy;

      let studentVal: any = q.correctAnswer;
      if (!isCorrect) {
        // Intentionally provide realistic alternate/incorrect answer based on type
        if (q.options && q.options.length > 0) {
          const wrongOptions = q.options.filter(o => o.id !== q.correctAnswer);
          studentVal = wrongOptions[0]?.id || q.options[0].id;
        } else if (q.type === 'multi-select') {
          studentVal = Array.isArray(q.correctAnswer) ? [q.correctAnswer[0]] : ['A'];
        } else if (q.type === 'ordering') {
          studentVal = Array.isArray(q.correctAnswer) ? [...q.correctAnswer].reverse() : q.correctAnswer;
        } else if (q.type === 'matching') {
          studentVal = {};
        } else {
          studentVal = 'display: inline;';
        }
      }

      ExamRepository.saveAnswer(submissionId, {
        questionId: q.id,
        value: studentVal
      });
    }

    // Answer the 3 practical questions
    ExamRepository.saveAnswer(submissionId, {
      questionId: practicalQIds[0],
      value: {
        html: profile.practicalAnswers.q1Html,
        css: profile.practicalAnswers.q1Css
      }
    });

    ExamRepository.saveAnswer(submissionId, {
      questionId: practicalQIds[1],
      value: {
        html: profile.practicalAnswers.q2Html,
        css: profile.practicalAnswers.q2Css
      }
    });

    ExamRepository.saveAnswer(submissionId, {
      questionId: practicalQIds[2],
      value: {
        html: profile.practicalAnswers.q3Html,
        css: profile.practicalAnswers.q3Css
      }
    });

    // Finalize candidate submission
    ExamRepository.finalizeSubmission(submissionId);

    // Apply practical grades if specified in profile
    if (profile.practicalGrades) {
      for (const [qId, gradeData] of Object.entries(profile.practicalGrades)) {
        ExamRepository.gradePracticalQuestion(
          submissionId,
          qId,
          gradeData.criteria,
          gradeData.feedback
        );
      }
    }

    // Finalize evaluation if specified
    if (profile.shouldFinalize) {
      ExamRepository.finalizeGrading(submissionId);
    }

    // Publish result if specified
    if (profile.shouldPublish) {
      ExamRepository.publishResult(submissionId);
    }

    // Retrieve final calculated state
    const currentSub = ExamRepository.getSubmission(submissionId)!;

    seededRecords.push({
      studentName: currentSub.studentName,
      studentEmail: currentSub.studentEmail || profile.studentEmail,
      studentReference,
      accessCode: plaintextAccessCode,
      scenario: profile.scenario,
      scenarioDescription: profile.scenarioDescription,
      submissionId,
      evaluationStatus: currentSub.evaluationStatus || 'needs_manual_review',
      marksObtained: currentSub.marksObtained ?? 0,
      totalMarks: currentSub.totalMarks,
      percentage: currentSub.percentage ?? 0,
      passed: currentSub.passed
    });
  }

  // 4. Save local test credentials JSON file (git-ignored)
  const credsPath = path.resolve(process.cwd(), '.test-credentials.json');
  fs.writeFileSync(credsPath, JSON.stringify(seededRecords, null, 2), 'utf-8');

  // 5. Output beautiful verification table
  console.log('\n========================================================================================');
  console.log('🎉 REALISTIC TEST DATASET GENERATED SUCCESSFULLY');
  console.log('========================================================================================');
  console.log(`Examination: "${exam.title}" (${EXAM_ID})`);
  console.log(`Total Dummy Students Created: ${seededRecords.length}`);
  console.log('----------------------------------------------------------------------------------------');
  console.log(
    '| # | Student Name     | Reference No    | Access Code | Scenario | Status           | Score      |'
  );
  console.log('----------------------------------------------------------------------------------------');

  seededRecords.forEach((r, idx) => {
    const num = String(idx + 1).padEnd(2);
    const name = r.studentName.padEnd(16);
    const ref = r.studentReference.padEnd(15);
    const code = r.accessCode.padEnd(11);
    const scen = `Scenario ${r.scenario}`.padEnd(10);
    const stat = r.evaluationStatus.padEnd(16);
    const score = `${r.marksObtained}/${r.totalMarks} (${r.percentage}%)`.padEnd(10);
    console.log(`| ${num}| ${name} | ${ref} | ${code} | ${scen} | ${stat} | ${score} |`);
  });

  console.log('----------------------------------------------------------------------------------------');
  console.log('📁 Local credentials file saved to: .test-credentials.json (Git-ignored)');
  console.log('========================================================================================\n');

  return seededRecords;
}

// Direct execution from CLI
if (require.main === module || process.argv[1]?.endsWith('seed-test-db.ts')) {
  try {
    seedTestDatabase();
  } catch (err: any) {
    console.error('❌ Seeding failed:', err.message);
    process.exit(1);
  }
}
