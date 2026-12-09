import { SubmissionEvaluationReport, QuestionEvaluationResult, QuestionDomain } from '@/types/question';
import { Exam } from '@/types/exam';
import { SAMPLE_QUESTIONS } from '@/data/sample-questions';
import { ALL_BBA_QUESTIONS } from '@/data/bba-questions';
import { ALL_BCA_QUESTIONS } from '@/data/bca-questions';

export type CurriculumTopicGroup =
  | 'HTML Foundations'
  | 'Core CSS & Layout'
  | 'Interactive & Responsive CSS'
  | 'C Programming'
  | 'AI Foundations & Prompting'
  | 'AI in Business & Decision-Making'
  | 'Office Productivity, Planning & Reporting';

export interface GroupedTopicPerformance {
  topicKey: string;
  displayTitle: string;
  parentDescription: string;
  group: CurriculumTopicGroup;
  domain: QuestionDomain;
  lessonRef: string;
  sortOrder: number;
  questionsCount: number;
  marksAvailable: number;
  marksObtained: number;
  percentage: number;
  hasPendingPractical: boolean;
}

export interface DiagnosticHighlight {
  topicKey: string;
  displayTitle: string;
  scoreSummary: string;
  explanation: string;
}

export interface CurriculumRecommendation {
  topicTitle: string;
  lessonRef: string;
  actionText: string;
}

export interface StudentReportDiagnostics {
  overallNarrative: string;
  groupedTopics: GroupedTopicPerformance[];
  strengths: DiagnosticHighlight[];
  areasToImprove: DiagnosticHighlight[];
  recommendations: CurriculumRecommendation[];
}

interface CanonicalTopicProfile {
  canonicalKey: string;
  displayTitle: string;
  parentDescription: string;
  group: CurriculumTopicGroup;
  lessonRef: string;
  sortOrder: number;
  strengthText: string;
  improveText: string;
  recommendationText: string;
}

// Genuine duplicate/alias labels mapped cleanly onto unified curriculum topics from notes/
const TOPIC_ALIAS_MAP: Record<string, string> = {
  'Display Mechanics': 'Display & Normal Flow',
  'Flexbox': 'CSS Flexbox',
  'CSS Layout Systems': 'CSS Grid',
};

const TOPIC_PROFILES: Record<string, CanonicalTopicProfile> = {
  'HTML Basics': {
    canonicalKey: 'HTML Basics',
    displayTitle: 'HTML Basics & Document Structure',
    parentDescription: 'Page skeleton, headings & clean tag nesting',
    group: 'HTML Foundations',
    lessonRef: 'Day 0 & Day 1',
    sortOrder: 1,
    strengthText: 'Understands HTML page skeleton, proper heading order, and valid nesting.',
    improveText: 'Needs firmer grasp of HTML document tags and matching opening/closing tags.',
    recommendationText: 'Review Day 1 document skeleton tags (<!DOCTYPE html>, <head>, <body>) and practise keeping nested tags closed in reverse order (Day 0).',
  },
  'HTML Elements': {
    canonicalKey: 'HTML Elements',
    displayTitle: 'Links, Images & Lists',
    parentDescription: 'Clickable links, image descriptions & bulleted lists',
    group: 'HTML Foundations',
    lessonRef: 'Day 2',
    sortOrder: 2,
    strengthText: 'Builds structured lists and links elements cleanly using valid HTML attributes.',
    improveText: 'Review how links (href), image attributes (src, alt), and unordered lists work together.',
    recommendationText: 'Practise creating unordered lists (<ul> with <li>) that wrap valid <a href="..."> links, and verify <img> src/alt attributes from Day 2.',
  },
  'Semantic Structure': {
    canonicalKey: 'Semantic Structure',
    displayTitle: 'Semantic Page Sections',
    parentDescription: 'Meaningful layout regions & link vs button roles',
    group: 'HTML Foundations',
    lessonRef: 'Day 3',
    sortOrder: 3,
    strengthText: 'Chooses meaningful landmarks (header, nav, main, footer) and links vs buttons accurately.',
    improveText: 'Missed distinctions between semantic page sections or when to use a link vs button.',
    recommendationText: 'Review Day 3 section roles (<header>, <nav>, <main>, <footer>) and remember: use <a> to navigate pages and <button> to trigger actions.',
  },
  'HTML Forms': {
    canonicalKey: 'HTML Forms',
    displayTitle: 'HTML Forms & Accessibility',
    parentDescription: 'Labels, input fields, required checks & buttons',
    group: 'HTML Foundations',
    lessonRef: 'Day 4',
    sortOrder: 4,
    strengthText: 'Connects form labels to inputs properly and applies email validation and submit controls.',
    improveText: 'Lost marks connecting form labels to inputs or setting email input and required attributes.',
    recommendationText: 'Practise linking <label for="..."> to matching <input id="..."> with type="email", required, and <button type="submit"> from Day 4.',
  },
  'CSS Foundations': {
    canonicalKey: 'CSS Foundations',
    displayTitle: 'CSS Syntax & Selectors',
    parentDescription: 'Connecting styles & targeting tags, classes or IDs',
    group: 'Core CSS & Layout',
    lessonRef: 'Day 5',
    sortOrder: 5,
    strengthText: 'Applies CSS cleanly using valid declaration syntax and element, class, and ID selectors.',
    improveText: 'Review CSS rule syntax, linking external stylesheets, and choosing class vs ID selectors.',
    recommendationText: 'Review Day 5 selector rules (. for classes, # for unique IDs), check semicolons at the end of declarations, and practise attaching external CSS.',
  },
  'CSS Box Model': {
    canonicalKey: 'CSS Box Model',
    displayTitle: 'CSS Box Model & Borders',
    parentDescription: 'Inner padding, borders, rounded corners & outer margins',
    group: 'Core CSS & Layout',
    lessonRef: 'Day 6',
    sortOrder: 6,
    strengthText: 'Controls inner padding, outer margin, border shorthand, and rounded corners accurately.',
    improveText: 'Confused inner spacing (padding), outer spacing (margin), or border/corner properties.',
    recommendationText: 'Practise styling a card using Day 6 Box Model layers: inner padding, border, border-radius, and outer margin in clockwise TRBL order.',
  },
  'Display & Normal Flow': {
    canonicalKey: 'Display & Normal Flow',
    displayTitle: 'Display & Normal Flow',
    parentDescription: 'How block vs inline elements stack and size',
    group: 'Core CSS & Layout',
    lessonRef: 'Day 7',
    sortOrder: 7,
    strengthText: 'Predicts accurately how block and inline elements behave and accept dimensions.',
    improveText: 'Unclear how block and inline elements flow or why inline elements ignore width and height.',
    recommendationText: 'Review Day 7 block vs inline rules—especially why inline elements ignore width and height—and test display: block, inline, and inline-block.',
  },
  'Cascade & Specificity': {
    canonicalKey: 'Cascade & Specificity',
    displayTitle: 'Cascade, Specificity & Inheritance',
    parentDescription: 'Which CSS rule wins when multiple styles match',
    group: 'Core CSS & Layout',
    lessonRef: 'Day 8',
    sortOrder: 8,
    strengthText: 'Determines rule priority accurately and distinguishes inherited styles from box spacing.',
    improveText: 'Missed how CSS settles conflicting rules between ID, class, and tag selectors or inheritance.',
    recommendationText: 'Practise ranking selector priority from Day 8 (#id > .class > tag) and compare which text properties inherit vs spacing properties that do not.',
  },
  'CSS Flexbox': {
    canonicalKey: 'CSS Flexbox',
    displayTitle: 'CSS Flexbox Alignment',
    parentDescription: 'Aligning and spacing items in rows or columns',
    group: 'Core CSS & Layout',
    lessonRef: 'Day 9',
    sortOrder: 9,
    strengthText: 'Centers and spaces components cleanly across horizontal and vertical Flex axes.',
    improveText: 'Needs practice aligning items along main and cross axes or turning on gap spacing.',
    recommendationText: 'Practise centering elements using display: flex, justify-content, align-items, and gap, and trace how flex-direction: column swaps axes (Day 9).',
  },
  'CSS Positioning': {
    canonicalKey: 'CSS Positioning',
    displayTitle: 'CSS Positioning',
    parentDescription: 'Moving elements relative to normal flow or containers',
    group: 'Core CSS & Layout',
    lessonRef: 'Day 10',
    sortOrder: 10,
    strengthText: 'Understands relative flow shifts and containing blocks for positioned elements.',
    improveText: 'Needs practice distinguishing relative placement from absolute positioning offsets.',
    recommendationText: 'Practise the difference between relative and absolute positioning from Day 10 by placing an inner badge inside a non-static parent container.',
  },
  'CSS Grid': {
    canonicalKey: 'CSS Grid',
    displayTitle: 'CSS Grid & Layout Selection',
    parentDescription: 'Multi-column grids, fr sizing & choosing 1D vs 2D layout',
    group: 'Core CSS & Layout',
    lessonRef: 'Day 12',
    sortOrder: 11,
    strengthText: 'Constructs multi-column Grid layouts with fr units and selects Flexbox vs Grid accurately.',
    improveText: 'Needs practice defining proportional grid-template-columns tracks and grid gaps.',
    recommendationText: 'Practise building a two-column layout with display: grid, grid-template-columns (such as 2fr 1fr), and gap from Day 12.',
  },
  'Pseudo-Classes': {
    canonicalKey: 'Pseudo-Classes',
    displayTitle: 'CSS Pseudo-Classes',
    parentDescription: 'Interactive states (:hover) and item selectors',
    group: 'Interactive & Responsive CSS',
    lessonRef: 'Day 11',
    sortOrder: 12,
    strengthText: 'Targets interactive element states and structural siblings accurately.',
    improveText: 'Review structural pseudo-class selectors such as :nth-child(even) and :hover.',
    recommendationText: 'Review Day 11 structural and state pseudo-classes and practise styling alternating list items with :nth-child().',
  },
  'Responsive Design': {
    canonicalKey: 'Responsive Design',
    displayTitle: 'Responsive Media Queries',
    parentDescription: 'Adapting page layouts for smaller screens',
    group: 'Interactive & Responsive CSS',
    lessonRef: 'Day 13',
    sortOrder: 13,
    strengthText: 'Reads and applies max-width media queries for smaller screen widths cleanly.',
    improveText: 'Needs review on how @media (max-width: ...) conditions trigger layout changes.',
    recommendationText: 'Review Day 13 @media (max-width: ...) examples and practise stacking two columns into one column on mobile widths.',
  },
  'CSS Transitions': {
    canonicalKey: 'CSS Transitions',
    displayTitle: 'CSS Transitions',
    parentDescription: 'Smooth visual changes on hover',
    group: 'Interactive & Responsive CSS',
    lessonRef: 'Day 14',
    sortOrder: 14,
    strengthText: 'Knows where transition rules belong so hover animations stay smooth.',
    improveText: 'Review why transition properties belong on the base selector rather than only :hover.',
    recommendationText: 'Review Day 14 transition placement examples so animations work smoothly both on hover and when the cursor leaves.',
  },
  'CSS Variables': {
    canonicalKey: 'CSS Variables',
    displayTitle: 'CSS Variables',
    parentDescription: 'Storing & reusing theme values across styles',
    group: 'Interactive & Responsive CSS',
    lessonRef: 'Day 15',
    sortOrder: 15,
    strengthText: 'Declares custom CSS properties cleanly and retrieves values with var().',
    improveText: 'Needs practice defining custom properties and retrieving them via var().',
    recommendationText: 'Practise defining a custom property (such as --brand-color) in :root and applying it via var() from Day 15.',
  },
  'AI fundamentals': {
    canonicalKey: 'AI fundamentals',
    displayTitle: 'AI Fundamentals',
    parentDescription: 'AI vs traditional software, Generative AI, hallucinations & verification',
    group: 'AI Foundations & Prompting',
    lessonRef: 'Module 1',
    sortOrder: 101,
    strengthText: 'Understands core AI concepts, Generative AI capabilities, and why AI outputs must be verified.',
    improveText: 'Review how AI differs from rule-based software and why AI hallucinations require checking.',
    recommendationText: 'Review AI Fundamentals notes covering Generative AI vs traditional software and verification of AI responses.',
  },
  'Prompt engineering': {
    canonicalKey: 'Prompt engineering',
    displayTitle: 'Prompt Engineering',
    parentDescription: 'Writing clear prompts, context, SCOPE framework & iterative refinement',
    group: 'AI Foundations & Prompting',
    lessonRef: 'Module 2',
    sortOrder: 102,
    strengthText: 'Applies context, the SCOPE strategy, and follow-up prompting effectively.',
    improveText: 'Review how context, follow-up refinement, and the SCOPE prompting approach improve AI outputs.',
    recommendationText: 'Practise structuring prompts using SCOPE and refining responses with clear context and follow-up instructions.',
  },
  'AI in business': {
    canonicalKey: 'AI in business',
    displayTitle: 'AI in Business',
    parentDescription: 'HR, Marketing, Banking, Retail (Rufus), demand estimation & human ownership',
    group: 'AI in Business & Decision-Making',
    lessonRef: 'Module 3',
    sortOrder: 103,
    strengthText: 'Identifies practical AI applications across departments while maintaining human decision ownership.',
    improveText: 'Review department-specific AI use cases and the business owner’s responsibility for final decisions.',
    recommendationText: 'Review AI use cases across HR, Marketing, Banking, and Operations and practise evaluating human oversight.',
  },
  'Excel / Google Sheets and business decisions': {
    canonicalKey: 'Excel / Google Sheets and business decisions',
    displayTitle: 'Spreadsheets & Business Decisions',
    parentDescription: 'Revenue, profit, expenses, break-even, contribution margin & data verification',
    group: 'AI in Business & Decision-Making',
    lessonRef: 'Module 4',
    sortOrder: 104,
    strengthText: 'Interprets revenue, profit, break-even, contribution margin, and spreadsheet records accurately.',
    improveText: 'Review core business metrics (revenue, profit, break-even, contribution margin) and data checking.',
    recommendationText: 'Practise calculating profit, break-even, and contribution margin in Google Sheets and verifying AI insights.',
  },
  'AI for office productivity': {
    canonicalKey: 'AI for office productivity',
    displayTitle: 'AI for Office Productivity',
    parentDescription: 'Business emails, resume preparation, ATS systems & meeting summaries',
    group: 'Office Productivity, Planning & Reporting',
    lessonRef: 'Module 5',
    sortOrder: 105,
    strengthText: 'Uses AI responsibly for professional emails, resumes, ATS awareness, and meeting summaries.',
    improveText: 'Review email types, verification before sending, ethical resume drafting, and ATS workflows.',
    recommendationText: 'Review Office Productivity exercises on email verification, truthful resume organisation, and meeting action points.',
  },
  'AI for business planning and promotion': {
    canonicalKey: 'AI for business planning and promotion',
    displayTitle: 'Business Planning & Promotion',
    parentDescription: 'Target customers, business plans, targeted promotions, pricing & feasibility',
    group: 'Office Productivity, Planning & Reporting',
    lessonRef: 'Module 6',
    sortOrder: 106,
    strengthText: 'Evaluates target customers, pricing, promotions, and operational feasibility before acting on AI plans.',
    improveText: 'Review business plan essentials, cost-based pricing checks, and operational capacity checks.',
    recommendationText: 'Review Business Planning notes on validating AI pricing and order-capacity estimates against real constraints.',
  },
  'AI for business presentations': {
    canonicalKey: 'AI for business presentations',
    displayTitle: 'AI for Business Presentations',
    parentDescription: 'Presentation outlines, Gamma slide generation & clean slide design',
    group: 'Office Productivity, Planning & Reporting',
    lessonRef: 'Module 7',
    sortOrder: 107,
    strengthText: 'Structures clear presentation outlines, selects Gamma appropriately, and designs readable slides.',
    improveText: 'Review presentation outlining steps, Gamma use cases, and readable slide design principles.',
    recommendationText: 'Practise outlining key points first, turning outlines into decks with Gamma, and avoiding cluttered slides.',
  },
  'Practical AI toolkit and quick reference': {
    canonicalKey: 'Practical AI toolkit and quick reference',
    displayTitle: 'Practical AI Toolkit',
    parentDescription: 'Choosing Sheets + Gemini and verifying AI-drafted business reports',
    group: 'Office Productivity, Planning & Reporting',
    lessonRef: 'Module 8',
    sortOrder: 108,
    strengthText: 'Selects appropriate AI tool combinations and verifies figures before sharing reports.',
    improveText: 'Review when to combine Google Sheets with Gemini and why report figures must be verified.',
    recommendationText: 'Review the Practical AI Toolkit quick reference for pairing tools with tasks and auditing final outputs.',
  },
  'Internship learning report': {
    canonicalKey: 'Internship learning report',
    displayTitle: 'Internship Learning Report',
    parentDescription: 'Practical business explanation covering all five internship rubric areas',
    group: 'Office Productivity, Planning & Reporting',
    lessonRef: 'Challenge',
    sortOrder: 109,
    strengthText: 'Explains AI and digital skills clearly with practical business examples across all rubric areas.',
    improveText: 'Strengthen plain-language business explanations and concrete examples across all five toolkit areas.',
    recommendationText: 'Practise explaining AI, prompting (SCOPE), departmental value, Sheets + Gemini, and verification to a business owner.',
  },
};

const QUESTION_SOURCE_MAP = new Map(
  [...SAMPLE_QUESTIONS, ...ALL_BBA_QUESTIONS, ...ALL_BCA_QUESTIONS].map((q) => [q.id, q.source?.file || ''])
);

function normalizeTopicKey(rawTopic: string): string {
  return TOPIC_ALIAS_MAP[rawTopic] || rawTopic;
}

function resolveFallbackProfile(topicKey: string, domain: QuestionDomain, sourceFile?: string): CanonicalTopicProfile {
  const existing = TOPIC_PROFILES[topicKey];
  if (existing) return existing;

  const dayMatch = sourceFile?.match(/day-(\d+)/i);
  const lessonRef = dayMatch
    ? `Day ${Number(dayMatch[1])}`
    : domain === 'ai' || domain === 'c'
    ? 'BCA Internship Curriculum'
    : domain === 'business'
    ? 'Internship Curriculum'
    : 'Curriculum Notes';
  const group: CurriculumTopicGroup =
    domain === 'html'
      ? 'HTML Foundations'
      : domain === 'c'
      ? 'C Programming'
      : domain === 'ai'
      ? 'AI Foundations & Prompting'
      : domain === 'business'
      ? 'AI in Business & Decision-Making'
      : 'Core CSS & Layout';

  return {
    canonicalKey: topicKey,
    displayTitle: topicKey,
    parentDescription: `${domain.toUpperCase()} concepts assessed in this examination`,
    group,
    lessonRef,
    sortOrder:
      domain === 'html'
        ? 20
        : domain === 'c'
        ? 60
        : domain === 'ai'
        ? 100
        : domain === 'business'
        ? 120
        : 40,
    strengthText: `Demonstrated reliable understanding across ${topicKey} questions.`,
    improveText: `Needs further review on ${topicKey} concepts from ${lessonRef}.`,
    recommendationText: `Review ${topicKey} examples in ${sourceFile || 'your lesson notes'} and practise applying the concepts independently.`,
  };
}

function buildOverallNarrative(
  report: SubmissionEvaluationReport,
  exam: Exam,
  strengths: DiagnosticHighlight[],
  areasToImprove: DiagnosticHighlight[]
): string {
  const firstName = report.studentName.trim().split(/\s+/)[0] || report.studentName;
  const passingThreshold = exam.passingPercentage || 60;
  const obj = report.summary.objective;
  const prac = report.summary.practical;
  const desc = report.summary.descriptive;
  const hasDescOnly = Boolean(desc && desc.totalQuestions > 0 && (!prac || prac.totalChallenges === 0));

  if (report.isPendingReview) {
    const objText = obj
      ? `${obj.correctCount} of ${obj.totalQuestions} objective questions were answered correctly (${obj.marksObtained}/${obj.marksAvailable} marks)`
      : `auto-scored objective sections earned ${report.autoMarksObtained} marks`;
    const manualText = hasDescOnly
      ? `The written descriptive report (${desc!.marksAvailable} marks) is awaiting instructor review.`
      : prac && prac.totalChallenges > 0
      ? `All ${prac.submittedCount} of ${prac.totalChallenges} submitted practical coding challenges are awaiting instructor review.`
      : 'Manual rubric tasks are awaiting instructor review.';
    return `${firstName} has completed the assessment. So far, ${objText}. ${manualText} Final percentage and pass status will be published after instructor grading.`;
  }

  const isPass = report.passed ?? report.percentage >= passingThreshold;
  const topStrength = strengths[0]?.displayTitle;
  const mainGap = areasToImprove[0]?.displayTitle;

  const partSummary =
    obj && hasDescOnly && desc
      ? `Scoring combined objective questions (${obj.marksObtained}/${obj.marksAvailable}) and the instructor-graded descriptive report (${desc.marksObtained}/${desc.marksAvailable}).`
      : obj && prac && prac.totalChallenges > 0
      ? `Scoring was balanced across multiple-choice/objective theory (${obj.marksObtained}/${obj.marksAvailable}) and hands-on coding tasks (${prac.marksObtained}/${prac.marksAvailable}).`
      : `Final score stands at ${report.marksObtained} out of ${report.totalMarks} marks (${report.percentage}%).`;

  if (isPass) {
    const honorBand = report.percentage >= 85 ? 'with distinction above' : 'safely above';
    const focusClause = mainGap
      ? ` Focusing briefly on ${mainGap} will close remaining minor gaps.`
      : topStrength
      ? ` ${topStrength} stood out as a particular area of confidence.`
      : '';
    return `${firstName} achieved ${report.marksObtained} out of ${report.totalMarks} (${report.percentage}%), passing ${honorBand} the ${passingThreshold}% requirement. ${partSummary}${focusClause}`;
  }

  const boostClause = topStrength
    ? ` ${firstName} already shows encouraging accuracy in ${topStrength}.`
    : '';
  const targetClause = mainGap
    ? hasDescOnly
      ? ` Targeted revision on ${mainGap} and practical business examples will help reach the ${passingThreshold}% passing standard.`
      : ` Targeted revision on ${mainGap} and practical coding structure will help reach the ${passingThreshold}% passing standard.`
    : ` Additional revision will help bring total marks above the ${passingThreshold}% passing threshold.`;
  return `${firstName} scored ${report.marksObtained} out of ${report.totalMarks} (${report.percentage}%), below the ${passingThreshold}% passing requirement. ${partSummary}${boostClause}${targetClause}`;
}

export function buildStudentReportDiagnostics(
  report: SubmissionEvaluationReport,
  exam: Exam
): StudentReportDiagnostics {
  const bucketMap = new Map<
    string,
    {
      topicKey: string;
      domain: QuestionDomain;
      sourceFiles: string[];
      questionsCount: number;
      marksAvailable: number;
      marksObtained: number;
      evaluatedMarksAvailable: number;
      evaluatedMarksObtained: number;
      hasPendingPractical: boolean;
    }
  >();

  for (const qr of report.questionResults) {
    const topicKey = normalizeTopicKey(qr.topic);
    const existing = bucketMap.get(topicKey) || {
      topicKey,
      domain: qr.domain,
      sourceFiles: [],
      questionsCount: 0,
      marksAvailable: 0,
      marksObtained: 0,
      evaluatedMarksAvailable: 0,
      evaluatedMarksObtained: 0,
      hasPendingPractical: false,
    };

    const srcFile = QUESTION_SOURCE_MAP.get(qr.questionId);
    if (srcFile && !existing.sourceFiles.includes(srcFile)) {
      existing.sourceFiles.push(srcFile);
    }

    existing.questionsCount += 1;
    existing.marksAvailable += qr.marksAvailable;
    existing.marksObtained += qr.marksAwarded;

    if (qr.isPendingReview) {
      existing.hasPendingPractical = true;
    } else {
      existing.evaluatedMarksAvailable += qr.marksAvailable;
      existing.evaluatedMarksObtained += qr.marksAwarded;
    }

    bucketMap.set(topicKey, existing);
  }

  const groupedTopics: GroupedTopicPerformance[] = [];
  for (const bucket of bucketMap.values()) {
    const profile = resolveFallbackProfile(bucket.topicKey, bucket.domain, bucket.sourceFiles[0]);
    const denom = bucket.hasPendingPractical && bucket.evaluatedMarksAvailable === 0
      ? 0
      : bucket.hasPendingPractical
      ? bucket.evaluatedMarksAvailable
      : bucket.marksAvailable;
    const numer = bucket.hasPendingPractical ? bucket.evaluatedMarksObtained : bucket.marksObtained;
    const pct = denom > 0 ? Math.round((numer / denom) * 1000) / 10 : 0;

    groupedTopics.push({
      topicKey: bucket.topicKey,
      displayTitle: profile.displayTitle,
      parentDescription: profile.parentDescription,
      group: profile.group,
      domain: bucket.domain,
      lessonRef: profile.lessonRef,
      sortOrder: profile.sortOrder,
      questionsCount: bucket.questionsCount,
      marksAvailable: Math.round((bucket.hasPendingPractical ? bucket.evaluatedMarksAvailable : bucket.marksAvailable) * 100) / 100,
      marksObtained: Math.round(numer * 100) / 100,
      percentage: pct,
      hasPendingPractical: bucket.hasPendingPractical && bucket.evaluatedMarksAvailable === 0,
    });
  }

  // Order topics naturally following Day 0 -> Day 15 syllabus sequence
  groupedTopics.sort((a, b) => a.sortOrder - b.sortOrder || a.displayTitle.localeCompare(b.displayTitle));

  // Filter out pure-pending practical-only topics before computing strengths or weaknesses
  const evaluatedTopics = groupedTopics.filter((t) => t.marksAvailable > 0 && !t.hasPendingPractical);

  // Select Top 3-4 most meaningful strengths (>= 80%), prioritizing higher marks weight & higher score
  const strengthCandidates = evaluatedTopics
    .filter((t) => t.percentage >= 80)
    .sort((a, b) => b.marksObtained - a.marksObtained || b.percentage - a.percentage || a.sortOrder - b.sortOrder)
    .slice(0, 4);

  const strengthKeySet = new Set(strengthCandidates.map((s) => s.topicKey));

  const strengths: DiagnosticHighlight[] = strengthCandidates.map((t) => {
    const profile = resolveFallbackProfile(t.topicKey, t.domain);
    return {
      topicKey: t.topicKey,
      displayTitle: t.displayTitle,
      scoreSummary: `${t.marksObtained}/${t.marksAvailable} pts (${t.percentage}%)`,
      explanation: profile.strengthText,
    };
  });

  // Select genuine Areas to Improve (< 65%, strictly disjoint from Strengths, prioritizing largest marks lost & lowest %)
  const improveCandidates = evaluatedTopics
    .filter((t) => !strengthKeySet.has(t.topicKey) && t.percentage < 65)
    .sort((a, b) => {
      const lostA = a.marksAvailable - a.marksObtained;
      const lostB = b.marksAvailable - b.marksObtained;
      return a.percentage - b.percentage || lostB - lostA || a.sortOrder - b.sortOrder;
    })
    .slice(0, 4);

  const areasToImprove: DiagnosticHighlight[] = improveCandidates.map((t) => {
    const profile = resolveFallbackProfile(t.topicKey, t.domain);
    return {
      topicKey: t.topicKey,
      displayTitle: t.displayTitle,
      scoreSummary: `${t.marksObtained}/${t.marksAvailable} pts (${t.percentage}%)`,
      explanation: profile.improveText,
    };
  });

  // Build 2-3 specific curriculum-supported revision steps directly from genuine weak areas
  const recommendations: CurriculumRecommendation[] = improveCandidates.slice(0, 3).map((t) => {
    const profile = resolveFallbackProfile(t.topicKey, t.domain);
    return {
      topicTitle: t.displayTitle,
      lessonRef: profile.lessonRef,
      actionText: profile.recommendationText,
    };
  });

  const overallNarrative = buildOverallNarrative(report, exam, strengths, areasToImprove);

  return {
    overallNarrative,
    groupedTopics,
    strengths,
    areasToImprove,
    recommendations,
  };
}
