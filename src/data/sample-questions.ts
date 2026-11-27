import { Question } from '../types/question';

/**
 * Authoritative 59-Question Reusable Bank for Code Impact Exam
 *
 * Full curriculum bank covering HTML (Days 00–04) and CSS (Days 05–15).
 * Active 60-Minute Examination Selection (`src/data/exam-blueprint.ts`, 100 Marks Total):
 * - Objective Sections (Sections 1–6): 30 selected questions | 70 marks | ~35 min
 *   - Section 1: HTML Fundamentals (5 Qs, 10 Marks, ~6.0 min)
 *   - Section 2: HTML Semantics & Forms (4 Qs, 11 Marks, ~5.0 min)
 *   - Section 3: CSS Foundations & Selectors (4 Qs, 10 Marks, ~4.5 min)
 *   - Section 4: Box Model & Display Mechanics (5 Qs, 13 Marks, ~6.25 min)
 *   - Section 5: CSS Layout Systems (Flex & Grid) (6 Qs, 13 Marks, ~6.5 min)
 *   - Section 6: Positioning, Pseudo-Classes & Modern Features (6 Qs, 13 Marks, ~6.75 min)
 * - Practical Section (Section 7): 5 beginner concept-based coding challenges | 30 marks | ~25 min
 * - Reusable / Replaced Bank: 21 unused objective items + 3 retired legacy practicals preserved
 *   for backward compatibility and custom instructor quizzes.
 *
 * Strict Brand Rule: "Code Impact" only (never "Academy").
 */

export const SAMPLE_QUESTIONS: Question[] = [
  {
    "id": "HTML-D01-S02-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Basics",
    "concept": "<!DOCTYPE html>",
    "learningObjective": "Understand the purpose of the HTML5 doctype declaration.",
    "source": {
      "file": "day-01.md",
      "section": "2. `<!DOCTYPE html>`"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "What is the primary purpose of the `<!DOCTYPE html>` declaration at the top of an HTML file?",
    "options": [
      {
        "id": "A",
        "text": "It creates the main heading of the web page.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "It tells the browser that this is an HTML document using the modern HTML standard.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "It links the external CSS stylesheet to the document.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "It specifies the background color and font size for the page.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "According to Day 1 notes (Section 2), `<!DOCTYPE html>` declares that the document is an HTML document and tells the browser to use the modern HTML standard.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "HTML-D01-S08-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Basics",
    "concept": "Headings hierarchy",
    "learningObjective": "Recognize that headings reflect content structure rather than visual styling.",
    "source": {
      "file": "day-01.md",
      "section": "8. Headings"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 60,
    "statement": "Which statement accurately describes the recommended use of HTML headings (`<h1>` through `<h6>`)?",
    "options": [
      {
        "id": "A",
        "text": "Headings should be chosen strictly to make text bigger or smaller without CSS.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "`<h6>` represents the highest importance heading and `<h1>` represents the lowest.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Headings should be used according to the structure and importance of content, not simply to change text size.",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "Only one heading level can be used on any HTML page.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Day 1 Section 8 states: \"Headings should be used according to the structure and importance of the content, not simply to make text bigger or smaller.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "HTML-D02-S03-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Elements",
    "concept": "<img> attributes",
    "learningObjective": "Identify essential attributes of the <img> element and their purposes.",
    "source": {
      "file": "day-02.md",
      "section": "3. Images"
    },
    "type": "multi-select",
    "difficulty": "easy",
    "marks": 2,
    "timeEstimateSeconds": 60,
    "statement": "Which of the following attributes are taught as essential attributes for the `<img>` element? (Select all that apply)",
    "options": [
      {
        "id": "A",
        "text": "`src` — specifies the location or URL of the image",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "`href` — defines the hyperlink destination for the image",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "`alt` — provides alternative text describing the image",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "`type` — defines whether the image is JPEG or PNG",
        "isCorrect": false
      }
    ],
    "correctAnswer": [
      "A",
      "C"
    ],
    "explanation": "Day 2 Section 3 explains: `src` specifies the image location, and `alt` provides alternative text describing the image. `href` belongs to `<a>`.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "HTML-D03-S08-001",
    "version": 1,
    "domain": "html",
    "topic": "Semantic Structure",
    "concept": "Link vs Button",
    "learningObjective": "Differentiate between navigation (link) and action (button).",
    "source": {
      "file": "day-03.md",
      "section": "8. Link vs Button"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "According to semantic HTML guidelines taught in Day 3, when should you use an `<a>` element instead of a `<button>` element?",
    "options": [
      {
        "id": "A",
        "text": "When the user needs to perform an in-page action like submitting a form.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "When the user needs to go somewhere (navigate to another page or resource).",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Only when you want a blue rectangular box.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Only inside the `<header>` element.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 3 Section 8 explicitly states: \"A link is used when the user needs to go somewhere. A button is used when the user needs to perform an action.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "HTML-D04-S02-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Forms",
    "concept": "Label for and input id connection",
    "learningObjective": "Identify incorrect attribute associations between label and input.",
    "source": {
      "file": "day-04.md",
      "section": "2. Label"
    },
    "type": "find-error",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 75,
    "statement": "Inspect the form markup below. Why is the `<label>` not properly connected to the `<input>` for accessibility and browser behavior?",
    "codeSnippet": "<label for=\"user-email\">Email Address</label>\n<input type=\"email\" id=\"email\" name=\"user-email\">",
    "codeLanguage": "html",
    "options": [
      {
        "id": "A",
        "text": "The input type must be \"text\" instead of \"email\".",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "The label's `for` attribute value (\"user-email\") does not match the input's `id` (\"email\").",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "The `name` attribute cannot contain a hyphen.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "`<label>` elements cannot be placed before `<input>` elements.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 4 Section 2 explains: \"The `for` attribute connects the label to the element whose `id` matches it.\" Here, `for=\"user-email\"` but `id=\"email\"`, so they do not connect.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "HTML-D04-S09-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Forms",
    "concept": "<fieldset> and <legend>",
    "learningObjective": "Complete markup to provide a descriptive caption for a fieldset.",
    "source": {
      "file": "day-04.md",
      "section": "9. Legend"
    },
    "type": "code-completion",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 60,
    "statement": "Fill in the missing opening and closing tags to provide a caption for the `<fieldset>` grouping below.",
    "codeSnippet": "<fieldset>\n    <___>Contact Information</___>\n    <label for=\"name\">Name</label>\n    <input type=\"text\" id=\"name\" name=\"name\">\n</fieldset>",
    "codeLanguage": "html",
    "correctAnswer": "legend",
    "acceptedAnswers": [
      "<legend>",
      "<legend>Contact Information</legend>",
      "legend"
    ],
    "starterCode": "<___>Contact Information</___>",
    "explanation": "Day 4 Section 9 notes: \"`<legend>` gives a name to a `<fieldset>`.\" The tag name is `legend`.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "HTML-D03-S01-001",
    "version": 1,
    "domain": "html",
    "topic": "Semantic Structure",
    "concept": "Semantic elements purpose",
    "learningObjective": "Match semantic HTML tags to their specific structural purposes.",
    "source": {
      "file": "day-03.md",
      "section": "1. Semantic Structure"
    },
    "type": "matching",
    "difficulty": "medium",
    "marks": 4,
    "timeEstimateSeconds": 90,
    "statement": "Match each semantic HTML element to its primary role as taught in Day 3.",
    "matchingPairs": [
      {
        "id": "p1",
        "left": "<header>",
        "right": "Introductory content for a page or section"
      },
      {
        "id": "p2",
        "left": "<nav>",
        "right": "Important navigation links"
      },
      {
        "id": "p3",
        "left": "<main>",
        "right": "Primary content of the page"
      },
      {
        "id": "p4",
        "left": "<footer>",
        "right": "Information belonging to the bottom of a page or section"
      }
    ],
    "correctAnswer": {
      "<header>": "Introductory content for a page or section",
      "<nav>": "Important navigation links",
      "<main>": "Primary content of the page",
      "<footer>": "Information belonging to the bottom of a page or section"
    },
    "explanation": "Day 3 covers: `<header>` = introductory content, `<nav>` = navigation links, `<main>` = primary content, `<footer>` = bottom content.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "HTML-D04-S01-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Forms",
    "concept": "Form with label, input, and submit button",
    "learningObjective": "Write a basic semantic form with connected labels and required fields.",
    "source": {
      "file": "day-04.md",
      "section": "1. Form"
    },
    "type": "practical",
    "difficulty": "hard",
    "marks": 5,
    "timeEstimateSeconds": 300,
    "statement": "Write a `<form>` containing:\n1. A text input for \"Full Name\" connected to its `<label>` via `for` and `id`, marked as `required`.\n2. An email input for \"Email\" connected to its `<label>`, with `placeholder=\"Enter your email\"`.\n3. A submit button with text \"Submit Application\".",
    "starterCode": "<form>\n  <!-- Add form controls here -->\n</form>",
    "codeLanguage": "html",
    "practicalCriteria": [
      {
        "id": "crit-1",
        "description": "Form wraps inputs and button correctly",
        "marks": 1
      },
      {
        "id": "crit-2",
        "description": "Text input connected to label via matching for and id",
        "marks": 1
      },
      {
        "id": "crit-3",
        "description": "Email input has type=\"email\" and placeholder attribute",
        "marks": 1
      },
      {
        "id": "crit-4",
        "description": "Name field has required attribute",
        "marks": 1
      },
      {
        "id": "crit-5",
        "description": "Button has type=\"submit\" or behaves as submit button with correct label",
        "marks": 1
      }
    ],
    "correctAnswer": "Evaluated against practical rubric criteria.",
    "explanation": "Demonstrates proper form nesting, label associations, input types (text, email), input attributes (required, placeholder), and submit buttons.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D05-S03-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Foundations",
    "concept": "Class vs ID selectors",
    "learningObjective": "Distinguish between the purpose and syntax of class and ID selectors.",
    "source": {
      "file": "day-05.md",
      "section": "3. CSS Selectors"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "Which statement correctly compares CSS class and ID selectors?",
    "options": [
      {
        "id": "A",
        "text": "Class selectors start with `#` and ID selectors start with `.`.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "A class starts with `.` and can style multiple elements; an ID starts with `#` and targets one specific element.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "An ID can be repeated on many elements on the same page, but a class cannot.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Class selectors always override ID selectors regardless of order.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 5 Section 3 explicitly notes: \"Class: Starts with `.`, can be used on multiple elements. ID: Starts with `#`, intended for one specific element.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D06-S03-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Box Model",
    "concept": "border-radius 50% circle",
    "learningObjective": "Predict the geometric shape produced by border-radius: 50% on equal dimensions.",
    "source": {
      "file": "day-06-border-radius.md",
      "section": "3. Creating a Circle"
    },
    "type": "predict-output",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 50,
    "statement": "What visual shape is rendered by the following CSS applied to a `<div>` element?",
    "codeSnippet": ".avatar {\n    width: 120px;\n    height: 120px;\n    border-radius: 50%;\n    background-color: blue;\n}",
    "codeLanguage": "css",
    "options": [
      {
        "id": "A",
        "text": "A sharp rectangle with 120px width and height",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "A circle with a diameter of 120px",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "An oval stretched horizontally",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "A square with only the top-left corner rounded",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 6 (border-radius) Section 3 states: \"When the width and height are equal, `border-radius: 50%` creates a circle.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D06-S05-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Box Model",
    "concept": "Padding vs Margin",
    "learningObjective": "Distinguish between space inside the border (padding) and outside the border (margin).",
    "source": {
      "file": "day-06-css-box-model.md",
      "section": "5. Padding vs Margin"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "A developer notices that the text inside a card is touching its border. Which CSS property should be adjusted to create space between the text content and the border?",
    "options": [
      {
        "id": "A",
        "text": "`margin`",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "`padding`",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "`z-index`",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "`font-weight`",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 6 Box Model Section 5 & 9 teaches: \"Content touching the border? Try: padding. Padding creates space inside the element between content and border.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D07-S04-001",
    "version": 1,
    "domain": "css",
    "topic": "Display & Normal Flow",
    "concept": "Block elements behavior",
    "learningObjective": "Identify the default layout behaviors of block-level elements.",
    "source": {
      "file": "day-07.md",
      "section": "2. Block Elements"
    },
    "type": "multi-select",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 70,
    "statement": "Which of the following are standard default behaviors of a block element in normal flow? (Select all that apply)",
    "options": [
      {
        "id": "A",
        "text": "Normally starts on a new line",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "Takes the available width of its container",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Causes the next block element to appear below it",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "Ignores explicit width and height CSS properties",
        "isCorrect": false
      }
    ],
    "correctAnswer": [
      "A",
      "B",
      "C"
    ],
    "explanation": "Day 7 Section 2 states: \"A block element normally: Starts on a new line, Takes the available width, Causes the next block element to appear below it.\" Block elements can have width and height.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D08-S05-001",
    "version": 1,
    "domain": "css",
    "topic": "Cascade & Specificity",
    "concept": "Element < Class < ID specificity",
    "learningObjective": "Determine winning declaration when element, class, and ID rules conflict.",
    "source": {
      "file": "day-08.md",
      "section": "5. Simple Specificity Experiment"
    },
    "type": "predict-output",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 60,
    "statement": "Given the following HTML and CSS, what color will the text inside the paragraph be rendered?",
    "codeSnippet": "<!-- HTML -->\n<p id=\"message\" class=\"important\">Hello Code Impact</p>\n\n/* CSS */\np {\n    color: blue;\n}\n.important {\n    color: red;\n}\n#message {\n    color: green;\n}",
    "codeLanguage": "html-css",
    "options": [
      {
        "id": "A",
        "text": "blue",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "red",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "green",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "black (default)",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Day 8 Section 5 explains that ID selector (#message) is more specific than class (.important) and element (p). Therefore green wins.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D08-S08-001",
    "version": 1,
    "domain": "css",
    "topic": "Cascade & Specificity",
    "concept": "CSS Inheritance",
    "learningObjective": "Identify which CSS properties naturally inherit from parent elements.",
    "source": {
      "file": "day-08.md",
      "section": "8. Not Everything Inherits"
    },
    "type": "multi-select",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 60,
    "statement": "Based on Day 8 notes, which of the following CSS properties are commonly inherited by child elements from their parent? (Select all that apply)",
    "options": [
      {
        "id": "A",
        "text": "`color`",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "`font-family`",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "`margin`",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "`border`",
        "isCorrect": false
      }
    ],
    "correctAnswer": [
      "A",
      "B"
    ],
    "explanation": "Day 8 Section 8 highlights: \"Properties such as color and font-family can commonly be inherited. But properties such as margin, padding, and border do not simply get passed down to children.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D09-S04-001",
    "version": 1,
    "domain": "css",
    "topic": "Flexbox",
    "concept": "Main axis and cross axis alignment",
    "learningObjective": "Map justify-content and align-items to main and cross axes.",
    "source": {
      "file": "day-09.md",
      "section": "4. Main Axis and Cross Axis"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 50,
    "statement": "In Flexbox, which properties align items along the Main Axis and the Cross Axis?",
    "options": [
      {
        "id": "A",
        "text": "`justify-content` controls the cross axis; `align-items` controls the main axis.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "`justify-content` controls the main axis; `align-items` controls the cross axis.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "`gap` controls the main axis; `flex-wrap` controls the cross axis.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "`display: flex` aligns items along both axes simultaneously.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 9 Section 4 & 11 state the Important Rule: \"justify-content → Main Axis; align-items → Cross Axis.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D10-S01-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Positioning",
    "concept": "position: static behavior",
    "learningObjective": "Predict the effect of offset properties on static positioning.",
    "source": {
      "file": "day-10.md",
      "section": "1. `static` and `relative`"
    },
    "type": "predict-output",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 60,
    "statement": "A developer applies `top: 50px; left: 30px;` to an element with default `position: static;`. How does the element move?",
    "options": [
      {
        "id": "A",
        "text": "It moves down 50px and right 30px from its original location.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "It sticks to the top-left corner of the browser viewport.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "It does not move at all, because offset properties do not move static elements.",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "It causes surrounding elements to collapse underneath it.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "C",
    "explanation": "Day 10 Section 1 states: \"static is the default positioning of HTML elements. With static, top, right, bottom, and left do not move the element.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D11-S00-001",
    "version": 1,
    "domain": "css",
    "topic": "Pseudo-Classes",
    "concept": "Border vs Outline on :focus",
    "learningObjective": "Differentiate between border and outline regarding layout box sizing.",
    "source": {
      "file": "day-11.md",
      "section": ":focus"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "When styling an element on `:focus`, what is a key layout difference between a `border` and an `outline`?",
    "options": [
      {
        "id": "A",
        "text": "An outline changes the element's box size in layout, while a border does not.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "A border is part of the element's box and can affect its size, while an outline is drawn outside and does not take up layout space.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Outlines can only be black, while borders can have colors.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Borders only appear when an input is focused by keyboard users.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 11 Section :focus states: \"A border is part of the element's box and can affect its size. An outline is drawn outside the border and does not take up layout space.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D15-S02-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Variables",
    "concept": "var() retrieval",
    "learningObjective": "Retrieve and apply a custom property using the var() function.",
    "source": {
      "file": "day-15.md",
      "section": "Reuse the Variable with `var()`"
    },
    "type": "code-completion",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 60,
    "statement": "Complete the CSS rule so that the button uses the `--brand-color` variable declared in `:root`.",
    "codeSnippet": ":root {\n    --brand-color: #2563eb;\n}\n\nbutton {\n    background-color: _______;\n}",
    "codeLanguage": "css",
    "correctAnswer": "var(--brand-color)",
    "acceptedAnswers": [
      "var(--brand-color)",
      "var(--brand-color);"
    ],
    "starterCode": "var(_______)",
    "explanation": "Day 15 Section \"Reuse the Variable with var()\" explains: Use `var(--custom-property-name)` to retrieve the value.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D15-S01-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Variables",
    "concept": "Custom property double hyphen prefix",
    "learningObjective": "Identify the required double hyphen prefix for CSS variable names.",
    "source": {
      "file": "day-15.md",
      "section": "Correct Syntax"
    },
    "type": "find-error",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "Why does the following variable declaration fail to work in CSS?",
    "codeSnippet": ":root {\n    primary-color: blue;\n}",
    "codeLanguage": "css",
    "options": [
      {
        "id": "A",
        "text": "Variables cannot be declared inside `:root`.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "A custom CSS property name must begin with two hyphens (`--`).",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Colors must always be specified in hex codes.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "The declaration requires the `@variable` keyword.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 15 Section \"Correct Syntax\" notes: \"A declaration such as primary-color: blue; is not a custom property because its name does not begin with --.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "CSS-D12-S02-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Grid",
    "concept": "3 equal columns with grid-template-columns and gap",
    "learningObjective": "Implement a 3-column equal grid layout with specified gap.",
    "source": {
      "file": "day-12.md",
      "section": "Create Three Equal Columns"
    },
    "type": "practical",
    "difficulty": "hard",
    "marks": 5,
    "timeEstimateSeconds": 300,
    "statement": "Write CSS for a `.gallery` container so that its child items:\n1. Are displayed in a CSS Grid.\n2. Form 3 equal-width columns using the `fr` unit (`1fr 1fr 1fr`).\n3. Have a `gap` of `16px` between items.",
    "starterCode": ".gallery {\n    /* Write your grid properties here */\n}",
    "codeLanguage": "css",
    "practicalCriteria": [
      {
        "id": "crit-1",
        "description": "Uses display: grid",
        "marks": 2
      },
      {
        "id": "crit-2",
        "description": "Defines 3 equal columns with grid-template-columns: 1fr 1fr 1fr",
        "marks": 2
      },
      {
        "id": "crit-3",
        "description": "Sets gap: 16px",
        "marks": 1
      }
    ],
    "correctAnswer": "Evaluated against practical rubric criteria.",
    "explanation": "Day 12 Section \"Create Three Equal Columns\" teaches `display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px;`.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-21T20:00:00.000Z",
    "updatedAt": "2026-11-21T20:00:00.000Z",
    "approvedAt": "2026-11-21T20:00:00.000Z"
  },
  {
    "id": "HTML-D00-S08-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Basics",
    "concept": "Tag vs Element and Proper Nesting",
    "learningObjective": "Identify improper tag nesting and unclosed tag syntax in HTML.",
    "source": {
      "file": "day-00.md",
      "section": "8. HTML Tag"
    },
    "type": "find-error",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 60,
    "statement": "Inspect the following HTML markup. What is the syntax error in this code snippet?\n\n`<p>Welcome to Code Impact <b>Front-end Web Development</p></b>`",
    "codeSnippet": "<p>Welcome to Code Impact <b>Front-end Web Development</p></b>",
    "codeLanguage": "html",
    "options": [
      {
        "id": "A",
        "text": "The `<b>` tag is obsolete and forbidden in HTML5.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Tags are improperly nested: `<b>` was opened inside `<p>`, but `</p>` was closed before `</b>`.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "The `<p>` element cannot contain bold text.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Closing tags must use a backslash (`\\b`) instead of a forward slash.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 00 Section 8 & 9 teaches that tags opened inside another element must be closed before the outer element closes (proper nesting).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "HTML-D00-S13-001",
    "version": 1,
    "domain": "html",
    "topic": "Web Fundamentals",
    "concept": "Web Roles and Browser Rendering",
    "learningObjective": "Distinguish the core roles of HTML, CSS, and the Web Browser in web development.",
    "source": {
      "file": "day-00.md",
      "section": "13. Basic HTML Relationship"
    },
    "type": "matching",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 75,
    "statement": "Match each core web entity with its primary responsibility in frontend web development.",
    "matchingPairs": [
      {
        "id": "pair-1",
        "left": "HTML",
        "right": "Structure and content of the web page"
      },
      {
        "id": "pair-2",
        "left": "CSS",
        "right": "Presentation, styling, and visual design"
      },
      {
        "id": "pair-3",
        "left": "Web Browser",
        "right": "Interprets HTML and CSS to render the visual page"
      }
    ],
    "correctAnswer": {
      "HTML": "Structure and content of the web page",
      "CSS": "Presentation, styling, and visual design",
      "Web Browser": "Interprets HTML and CSS to render the visual page"
    },
    "explanation": "Day 00 Section 3, 4, 6, and 13 establishes that HTML provides page structure, CSS styles appearance, and the Browser renders them visually.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "HTML-D01-S10-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Basics",
    "concept": "Document Skeleton Hierarchy",
    "learningObjective": "Order standard HTML5 document skeleton elements in top-to-bottom document sequence.",
    "source": {
      "file": "day-01.md",
      "section": "1. HTML Document"
    },
    "type": "ordering",
    "difficulty": "hard",
    "marks": 3,
    "timeEstimateSeconds": 90,
    "statement": "Arrange the following structural elements in the correct standard top-to-bottom sequence for a valid HTML5 document skeleton.",
    "orderingItems": [
      {
        "id": "item-1",
        "text": "<!DOCTYPE html>"
      },
      {
        "id": "item-2",
        "text": "<html lang=\"en\">"
      },
      {
        "id": "item-3",
        "text": "<head><meta charset=\"UTF-8\"><title>Page</title></head>"
      },
      {
        "id": "item-4",
        "text": "<body>...</body>"
      },
      {
        "id": "item-5",
        "text": "</html>"
      }
    ],
    "correctAnswer": [
      "item-1",
      "item-2",
      "item-3",
      "item-4",
      "item-5"
    ],
    "explanation": "Day 01 Section 1 & 10 teaches the complete HTML skeleton order: DOCTYPE declaration, opening html tag, head with metadata, body with content, and closing html tag.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "HTML-D02-S01-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Elements",
    "concept": "Hyperlink href Attribute",
    "learningObjective": "Complete an HTML anchor element with the required href attribute.",
    "source": {
      "file": "day-02.md",
      "section": "1. Links"
    },
    "type": "code-completion",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "Complete the missing HTML attribute name to link to an external or relative page named `contact.html`.\n\n`<a ________=\"contact.html\">Contact Us</a>`",
    "starterCode": "<a ____=\"contact.html\">",
    "acceptedAnswers": [
      "href",
      "href=\"contact.html\""
    ],
    "correctAnswer": "href",
    "explanation": "Day 02 Section 1 teaches: \"The `href` (hypertext reference) attribute tells the browser where to go when the link is clicked.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "HTML-D02-S05-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Elements",
    "concept": "Ordered vs Unordered Lists",
    "learningObjective": "Distinguish between ordered and unordered list browser display.",
    "source": {
      "file": "day-02.md",
      "section": "5. Ordered Lists"
    },
    "type": "predict-output",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "What is the default rendering difference between `<ol>` and `<ul>` list items in web browsers?",
    "options": [
      {
        "id": "A",
        "text": "`<ol>` items render with automatic numerical markers (1, 2, 3), whereas `<ul>` items render with bullet points.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "`<ol>` items render horizontally in a row, while `<ul>` items render vertically.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "`<ol>` requires `<div>` children, while `<ul>` requires `<li>` children.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "`<ol>` items are underlined and clickable by default.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Day 02 Section 4 and 5 contrasts unordered lists (`<ul>`, bullet points) with ordered lists (`<ol>`, sequential numbering).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "HTML-D03-S07-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Semantics",
    "concept": "Non-semantic div container",
    "learningObjective": "Recognize the appropriate use of generic div containers when no semantic element applies.",
    "source": {
      "file": "day-03.md",
      "section": "1. Semantic Structure"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "When is it appropriate to use a generic `<div>` element instead of a semantic landmark like `<section>`, `<article>`, or `<main>`?",
    "options": [
      {
        "id": "A",
        "text": "For all text paragraphs that require custom fonts.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Purely as a styling or layout wrapper when no specific semantic HTML element accurately describes the content.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Only inside the `<head>` tag of the document.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Only when nesting tables inside forms.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 03 Section 1 and Section 7 explains that `<div>` carries no semantic meaning and should only be used as a styling or grouping hook when semantic tags are not suitable.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "HTML-D04-S04-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Forms",
    "concept": "Form Field id vs name Attributes",
    "learningObjective": "Differentiate between the id and name attributes on form input controls.",
    "source": {
      "file": "day-04.md",
      "section": "4. `id` and `name`"
    },
    "type": "single-choice",
    "difficulty": "medium",
    "marks": 1,
    "timeEstimateSeconds": 75,
    "statement": "What is the primary difference in role between an `<input>` element's `id` attribute and its `name` attribute?",
    "options": [
      {
        "id": "A",
        "text": "`name` is used by CSS and `<label for=\"...\">`, while `id` is sent to the server in form submission.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "`id` identifies the element in the document for labels and CSS, while `name` represents the field key sent to the server upon form submission.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "`id` and `name` must always have different casing and cannot share the same string.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "`id` is only valid for text fields, while `name` is only valid for email fields.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 04 Section 4 explicitly teaches: `id` connects the label to the input, whereas `name` is sent as the key in the form submission data payload.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "HTML-D04-S05-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Forms",
    "concept": "Input Validation Attributes",
    "learningObjective": "Select all standard built-in HTML attributes used to configure and validate form inputs.",
    "source": {
      "file": "day-04.md",
      "section": "5. Useful Input Attributes"
    },
    "type": "multi-select",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 75,
    "statement": "Which of the following are valid built-in HTML attributes for `<input>` elements described in the curriculum? (Select all that apply)",
    "options": [
      {
        "id": "A",
        "text": "`required` — specifies that the input field must be filled out before submitting",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "`placeholder` — provides a short hint describing the expected value",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "`type=\"email\"` — validates that input conforms to an email format",
        "isCorrect": true
      },
      {
        "id": "D",
        "text": "`must-fill=\"true\"` — a boolean attribute forcing user input",
        "isCorrect": false
      }
    ],
    "correctAnswer": [
      "A",
      "B",
      "C"
    ],
    "explanation": "Day 04 Section 5 covers `required`, `placeholder`, and input types like `email` as built-in HTML input attributes.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "HTML-D04-S06-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Forms",
    "concept": "Textarea closing tag requirement",
    "learningObjective": "Identify that textarea requires an explicit closing tag unlike input.",
    "source": {
      "file": "day-04.md",
      "section": "6. Textarea"
    },
    "type": "find-error",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "What is the syntax error in the following multi-line input element?\n\n`<textarea name=\"user_feedback\" placeholder=\"Your notes here...\" />`",
    "codeSnippet": "<textarea name=\"user_feedback\" placeholder=\"Your notes here...\" />",
    "codeLanguage": "html",
    "options": [
      {
        "id": "A",
        "text": "`<textarea>` is not self-closing; it requires a matching `</textarea>` closing tag.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "The `name` attribute cannot contain an underscore.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "Multi-line text inputs must be declared with `<input type=\"textarea\">`.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "`<textarea>` cannot accept a `placeholder` attribute.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Day 04 Section 6 states: \"Unlike `<input>`, `<textarea>` has a closing tag: `<textarea>...</textarea>`. It is not self-closing.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D05-S01-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Foundations",
    "concept": "CSS Declaration Semicolon Syntax",
    "learningObjective": "Identify missing semicolons causing invalid property parsing in CSS rules.",
    "source": {
      "file": "day-05.md",
      "section": "1. CSS Syntax"
    },
    "type": "find-error",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 60,
    "statement": "Why does the following CSS rule fail to apply the `font-size` correctly?\n\n```css\np {\n  color: blue\n  font-size: 16px;\n}\n```",
    "codeSnippet": "p {\n  color: blue\n  font-size: 16px;\n}",
    "codeLanguage": "css",
    "options": [
      {
        "id": "A",
        "text": "Missing semicolon after `blue`, preventing the browser from recognizing the subsequent declaration.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "`font-size` must be placed above `color`.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "The selector `p` must be written in uppercase.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Color values in CSS cannot be named English words.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Day 05 Section 1 teaches: \"Each declaration must end with a semicolon `;`. Without it, CSS cannot separate declarations.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D05-S02-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Foundations",
    "concept": "Three Ways to Apply CSS",
    "learningObjective": "Match the three ways to apply CSS with their syntax and placement.",
    "source": {
      "file": "day-05.md",
      "section": "2. Ways to Apply CSS"
    },
    "type": "matching",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 75,
    "statement": "Match each method of applying CSS with its correct implementation syntax.",
    "matchingPairs": [
      {
        "id": "p1",
        "left": "External CSS",
        "right": "<link rel=\"stylesheet\" href=\"style.css\"> in the <head>"
      },
      {
        "id": "p2",
        "left": "Internal CSS",
        "right": "<style> tag placed directly inside the <head>"
      },
      {
        "id": "p3",
        "left": "Inline CSS",
        "right": "style=\"...\" attribute on an individual HTML element"
      }
    ],
    "correctAnswer": {
      "External CSS": "<link rel=\"stylesheet\" href=\"style.css\"> in the <head>",
      "Internal CSS": "<style> tag placed directly inside the <head>",
      "Inline CSS": "style=\"...\" attribute on an individual HTML element"
    },
    "explanation": "Day 05 Section 2 details external, internal, and inline CSS methods.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D05-S04-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Foundations",
    "concept": "External Stylesheet Link rel",
    "learningObjective": "Complete external stylesheet link syntax with the rel attribute.",
    "source": {
      "file": "day-05.md",
      "section": "External CSS"
    },
    "type": "code-completion",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "Complete the HTML `<link>` element in the `<head>` to connect an external stylesheet named `styles.css`.\n\n`<link ________=\"stylesheet\" href=\"styles.css\">`",
    "starterCode": "<link ____=\"stylesheet\">",
    "acceptedAnswers": [
      "rel",
      "rel=\"stylesheet\""
    ],
    "correctAnswer": "rel",
    "explanation": "Day 05 Section \"External CSS\" teaches that the `rel` attribute defines the relationship (`rel=\"stylesheet\"`).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D05-S04-002",
    "version": 1,
    "domain": "css",
    "topic": "CSS Foundations",
    "concept": "color and background-color roles",
    "learningObjective": "Predict visual rendering of color and background-color declarations.",
    "source": {
      "file": "day-05.md",
      "section": "Common Properties"
    },
    "type": "predict-output",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "Given the following CSS rule, what is the visual outcome on an element with `class=\"hero-banner\"`?\n\n```css\n.hero-banner {\n  color: #FFFFFF;\n  background-color: #0F172A;\n}\n```",
    "options": [
      {
        "id": "A",
        "text": "Dark slate text displayed on a pure white background.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "White text displayed on a dark slate background container.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "A white border surrounding dark slate text.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Transparent text with dark slate drop-shadow.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 05 Section \"Common Properties\" explains that `color` styles text glyphs, while `background-color` fills the element's box area.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D05-R01-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Reference",
    "concept": "font-family fallback mechanism",
    "learningObjective": "Understand the comma-separated fallback mechanism for font-family in CSS.",
    "source": {
      "file": "day-05-css-reference.md",
      "section": "`font-family`"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "Why does a rule like `font-family: Inter, Helvetica, sans-serif;` list multiple font names?",
    "options": [
      {
        "id": "A",
        "text": "The browser blends letterforms from all three fonts together.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "The browser attempts to render the first font; if unavailable on the system, it tries the second, falling back to a generic family.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "The first font styles headings, the second styles body copy, and the third styles links.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "It enforces multilingual translation of text strings.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 05 CSS Reference Section \"`font-family`\" teaches: \"Always provide fallbacks: primary font, secondary font, and generic family.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D05-R05-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Foundations",
    "concept": "text-align on block container",
    "learningObjective": "Predict the rendering of inline content inside a block element styled with text-align: center.",
    "source": {
      "file": "day-05.md",
      "section": "Common Properties"
    },
    "type": "predict-output",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 60,
    "statement": "Consider the following HTML and CSS:\n\n```html\n<div class=\"card\">\n  <p>Code Impact Assessment</p>\n</div>\n```\n```css\n.card {\n  width: 400px;\n  text-align: center;\n}\n```\n\nHow is the paragraph text aligned?",
    "options": [
      {
        "id": "A",
        "text": "The text is centered horizontally within the 400px wide card container.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "The entire `.card` div is centered on the browser screen.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "The text stays aligned to the left edge of the page.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "The text is centered vertically within the card.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Day 05 Section \"Common Properties\" teaches that `text-align: center` aligns inline content horizontally inside the block container, not the container itself.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D06-S01-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Box Model",
    "concept": "Four Box Model Layers Ordering",
    "learningObjective": "Order the four concentric layers of the CSS Box Model from inside to outside.",
    "source": {
      "file": "day-06-css-box-model.md",
      "section": "1. Content"
    },
    "type": "ordering",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 75,
    "statement": "Order the four concentric layers of the CSS Box Model from innermost layer (1) to outermost layer (4).",
    "orderingItems": [
      {
        "id": "layer-content",
        "text": "Content (text, images, child elements)"
      },
      {
        "id": "layer-padding",
        "text": "Padding (inner space between content and border)"
      },
      {
        "id": "layer-border",
        "text": "Border (line wrapping padding and content)"
      },
      {
        "id": "layer-margin",
        "text": "Margin (outer space outside the border separating elements)"
      }
    ],
    "correctAnswer": [
      "layer-content",
      "layer-padding",
      "layer-border",
      "layer-margin"
    ],
    "explanation": "Day 06 Box Model Intro and Section 1-5 establishes the layer sequence: Content -> Padding -> Border -> Margin.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D06-S03-002",
    "version": 1,
    "domain": "css",
    "topic": "CSS Box Model",
    "concept": "TRBL Clockwise Shorthand Calculation",
    "learningObjective": "Calculate directional values from the 4-value clockwise TRBL shorthand.",
    "source": {
      "file": "day-06-css-box-model.md",
      "section": "Padding Shorthand"
    },
    "type": "predict-output",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 60,
    "statement": "Given the following CSS rule:\n\n```css\n.box {\n  padding: 10px 20px 30px 40px;\n}\n```\n\nWhat is the computed padding applied to the LEFT side of `.box`?",
    "options": [
      {
        "id": "A",
        "text": "10px",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "20px",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "30px",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "40px",
        "isCorrect": true
      }
    ],
    "correctAnswer": "D",
    "explanation": "Day 06 Section \"Padding Shorthand\" teaches clockwise order: Top (10px), Right (20px), Bottom (30px), Left (40px).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D06-S02-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Box Model",
    "concept": "Border Shorthand Decomposition",
    "learningObjective": "Complete a CSS border shorthand declaration specifying width, style, and color.",
    "source": {
      "file": "day-06-css-box-model.md",
      "section": "2. Border"
    },
    "type": "code-completion",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 75,
    "statement": "Complete the missing border-style keyword in the following shorthand to create an unbroken 2px red border:\n\n`border: 2px ________ #EF4444;`",
    "starterCode": "2px ____ #EF4444",
    "acceptedAnswers": [
      "solid",
      "2px solid #ef4444",
      "2px solid red"
    ],
    "correctAnswer": "solid",
    "explanation": "Day 06 Section 2 teaches: \"Border shorthand syntax is `border: <width> <style> <color>;`. For an unbroken line, use `solid`.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D07-S05-001",
    "version": 1,
    "domain": "css",
    "topic": "Display Mechanics",
    "concept": "Inline elements width and height inefficacy",
    "learningObjective": "Predict that width and height declarations do not take effect on normal inline elements.",
    "source": {
      "file": "day-07.md",
      "section": "3. Inline Elements"
    },
    "type": "predict-output",
    "difficulty": "hard",
    "marks": 3,
    "timeEstimateSeconds": 75,
    "statement": "A developer applies `span.badge { width: 120px; height: 60px; }` to an inline `<span>`. What happens to the rendered dimensions of the span in the browser?",
    "options": [
      {
        "id": "A",
        "text": "The span immediately expands to 120px width and 60px height.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "The `width` and `height` properties have no effect because normal inline elements ignore explicit dimensions.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "The browser converts the span to `display: block` automatically.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "The element collapses to 0px width.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 07 Section 3 and Section 5 emphasizes: \"Inline elements ignore width and height. They only take up as much space as their text content.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D07-S06-001",
    "version": 1,
    "domain": "css",
    "topic": "Display Mechanics",
    "concept": "display inline-block behavior vs br spacing",
    "learningObjective": "Explain why display: inline-block is used to arrange dimensioned elements horizontally instead of line breaks.",
    "source": {
      "file": "day-07.md",
      "section": "`display: inline-block`"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "Why is `display: inline-block` used when building horizontal cards or navigation pills instead of relying on `<br>` tags?",
    "options": [
      {
        "id": "A",
        "text": "`<br>` tags cause CSS animations to fail.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "`inline-block` flows elements horizontally on the same line while respecting width, height, and vertical padding/margin.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "`inline-block` forces elements to float to the right side of the screen.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "`<br>` tags are invalid inside `<body>`.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 07 Section \"`display: inline-block`\" teaches that inline-block gives the best of both worlds: sits on the line like inline, but accepts dimensions and box-model spacing like block.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D08-S03-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Cascade",
    "concept": "Source Order Rule",
    "learningObjective": "Apply the source order rule (last rule wins) when selectors have equal specificity.",
    "source": {
      "file": "day-08.md",
      "section": "3. Source Order"
    },
    "type": "predict-output",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "Given the following CSS stylesheet:\n\n```css\np {\n  color: blue;\n}\np {\n  color: red;\n}\n```\n\nWhat color will paragraphs be rendered?",
    "options": [
      {
        "id": "A",
        "text": "blue",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "red",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "purple",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "black (default browser color)",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 08 Section 3 teaches: \"When two rules have identical specificity, the one that appears later in the stylesheet wins (Source Order).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D08-S04-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Cascade",
    "concept": "Specificity Hierarchy Rank",
    "learningObjective": "Rank selector types in order of increasing specificity from weakest to strongest.",
    "source": {
      "file": "day-08.md",
      "section": "4. Specificity"
    },
    "type": "ordering",
    "difficulty": "hard",
    "marks": 2,
    "timeEstimateSeconds": 105,
    "statement": "Arrange the selector types from LOWEST specificity (1, weakest) to HIGHEST specificity (4, strongest).",
    "orderingItems": [
      {
        "id": "spec-element",
        "text": "Element selector (e.g. p, h1, div)"
      },
      {
        "id": "spec-class",
        "text": "Class selector (e.g. .btn, .card)"
      },
      {
        "id": "spec-id",
        "text": "ID selector (e.g. #header, #nav)"
      },
      {
        "id": "spec-inline",
        "text": "Inline style attribute (style=\"...\")"
      }
    ],
    "correctAnswer": [
      "spec-element",
      "spec-class",
      "spec-id",
      "spec-inline"
    ],
    "explanation": "Day 08 Section 4 establishes the fundamental specificity hierarchy: element < class < ID < inline.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D09-S02-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Flexbox",
    "concept": "Flex Container Declaration",
    "learningObjective": "Complete CSS declaration to activate flexbox on a container element.",
    "source": {
      "file": "day-09.md",
      "section": "2. display: flex"
    },
    "type": "code-completion",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "Complete the CSS property name to turn the `.navbar` element into a flex container:\n\n```css\n.navbar {\n  ________: flex;\n}\n```",
    "starterCode": "____: flex;",
    "acceptedAnswers": [
      "display",
      "display: flex",
      "display: flex;"
    ],
    "correctAnswer": "display",
    "explanation": "Day 09 Section 2 teaches that adding `display: flex;` to an element turns it into a flex container.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D09-S04-002",
    "version": 1,
    "domain": "css",
    "topic": "CSS Flexbox",
    "concept": "flex-direction column axis swap",
    "learningObjective": "Predict the effect of flex-direction: column on main axis alignment.",
    "source": {
      "file": "day-09.md",
      "section": "3. flex-direction"
    },
    "type": "predict-output",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 65,
    "statement": "When a flex container has `flex-direction: column;`, which axis does `justify-content` align items along?",
    "options": [
      {
        "id": "A",
        "text": "The horizontal axis from left to right.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "The vertical axis from top to bottom, because the main axis has been switched to vertical.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Neither; justify-content only functions on rows.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Both horizontal and vertical axes simultaneously.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 09 Section 3 & 4 teaches that `flex-direction: column` rotates the main axis to vertical, so `justify-content` now aligns vertically.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D09-S05-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Flexbox",
    "concept": "justify-content values distribution",
    "learningObjective": "Match justify-content property values to their main axis item distribution behavior.",
    "source": {
      "file": "day-09.md",
      "section": "5. justify-content"
    },
    "type": "matching",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 75,
    "statement": "Match each `justify-content` value with its main-axis item distribution behavior.",
    "matchingPairs": [
      {
        "id": "p1",
        "left": "center",
        "right": "Packs all items together around the center of the container"
      },
      {
        "id": "p2",
        "left": "space-between",
        "right": "First item at start, last item at end, equal space between remaining items"
      },
      {
        "id": "p3",
        "left": "flex-end",
        "right": "Packs all items toward the trailing edge of the container"
      }
    ],
    "correctAnswer": {
      "center": "Packs all items together around the center of the container",
      "space-between": "First item at start, last item at end, equal space between remaining items",
      "flex-end": "Packs all items toward the trailing edge of the container"
    },
    "explanation": "Day 09 Section 5 explains `center`, `space-between`, and `flex-end` alignment behaviors.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D12-S01-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Grid",
    "concept": "CSS Grid fr unit distribution calculation",
    "learningObjective": "Calculate column widths in a CSS Grid container using fractional fr units.",
    "source": {
      "file": "day-12.md",
      "section": "What Does `fr` Mean?"
    },
    "type": "predict-output",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 75,
    "statement": "A CSS Grid container has `width: 900px; display: grid; grid-template-columns: 2fr 1fr; gap: 0;`. What are the computed pixel widths of the two columns?",
    "options": [
      {
        "id": "A",
        "text": "450px and 450px",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "600px and 300px",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "200px and 100px",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "500px and 400px",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 12 Section \"What Does `fr` Mean?\" explains: Total parts = 2 + 1 = 3. 900px / 3 = 300px per fr. 2fr = 600px, 1fr = 300px.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D12-S04-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Layout Systems",
    "concept": "Flexbox 1D vs Grid 2D architectural distinction",
    "learningObjective": "Differentiate between Flexbox (1-dimensional) and CSS Grid (2-dimensional) layout systems.",
    "source": {
      "file": "day-12.md",
      "section": "Why Do We Need Grid?"
    },
    "type": "single-choice",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 45,
    "statement": "What is the primary architectural difference between Flexbox and CSS Grid?",
    "options": [
      {
        "id": "A",
        "text": "Flexbox is designed for one-dimensional layouts (row OR column), whereas CSS Grid is designed for two-dimensional layouts (rows AND columns simultaneously).",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "Flexbox only works in mobile browsers, whereas Grid only works on desktops.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "CSS Grid cannot apply gaps between items, while Flexbox can.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Flexbox has been deprecated by W3C in favor of CSS Grid.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Day 12 Intro and Section 4 states: \"Flexbox is 1-dimensional (arranging along one axis at a time), while Grid is 2-dimensional (controlling both rows and columns at once).\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D10-S02-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Positioning",
    "concept": "position relative visual shift and space preservation",
    "learningObjective": "Predict that position: relative shifts an element visually while leaving its space intact in document flow.",
    "source": {
      "file": "day-10.md",
      "section": "1. `static` and `relative`"
    },
    "type": "predict-output",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 60,
    "statement": "An element has `position: relative; top: 20px; left: 10px;`. What happens to the space it originally occupied in the document flow?",
    "options": [
      {
        "id": "A",
        "text": "The space is completely removed and surrounding elements collapse into it.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "The original space is preserved in the document flow exactly as if the element had not moved.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "The space expands by 20px vertically and 10px horizontally.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "The element becomes fixed to the browser viewport.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 10 Section 1 teaches: \"With relative positioning, the element moves from where it would normally be, but its original space is still preserved in the layout.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D10-S04-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Positioning",
    "concept": "position absolute containing block context",
    "learningObjective": "Diagnose missing position: relative on ancestor causing position: absolute to position relative to the page.",
    "source": {
      "file": "day-10.md",
      "section": "4. Absolute positioning"
    },
    "type": "find-error",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 75,
    "statement": "A developer writes `.badge { position: absolute; top: 0; right: 0; }` intending to place a badge in the corner of a `.card` div. However, the badge appears in the top-right corner of the whole browser window. What is missing?",
    "options": [
      {
        "id": "A",
        "text": "The parent `.card` must have a non-static position (e.g. `position: relative;`) to establish the containing block.",
        "isCorrect": true
      },
      {
        "id": "B",
        "text": "The badge must have `float: right;` applied.",
        "isCorrect": false
      },
      {
        "id": "C",
        "text": "The badge must use `display: flex;`.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "The `.card` must have an ID selector instead of a class selector.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "A",
    "explanation": "Day 10 Section 4 explains: \"An absolutely positioned element looks for the nearest ancestor that has a position other than static. If none is found, it positions relative to the entire page.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D10-S05-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Positioning",
    "concept": "z-index stacking order",
    "learningObjective": "Predict stacking order of overlapping positioned elements based on z-index values.",
    "source": {
      "file": "day-10.md",
      "section": "What you'll learn"
    },
    "type": "predict-output",
    "difficulty": "medium",
    "marks": 1,
    "timeEstimateSeconds": 75,
    "statement": "Two positioned sibling elements overlap. Box A has `z-index: 10;` and Box B has `z-index: 20;`. Which box renders in front of the other?",
    "options": [
      {
        "id": "A",
        "text": "Box A appears in front of Box B.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Box B appears in front of Box A because a higher z-index stacks closer to the viewer.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Both boxes become transparent.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "Whichever box appears first in the HTML file.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 10 teaches that higher `z-index` values place positioned elements closer to the viewer (on top of lower values).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D11-S04-001",
    "version": 1,
    "domain": "css",
    "topic": "Pseudo-Classes",
    "concept": "nth-child even selector",
    "learningObjective": "Predict which elements are targeted by the :nth-child(even) pseudo-class selector.",
    "source": {
      "file": "day-11.md",
      "section": ":first-child and :last-child"
    },
    "type": "predict-output",
    "difficulty": "medium",
    "marks": 3,
    "timeEstimateSeconds": 70,
    "statement": "In an ordered list with 4 items:\n\n```html\n<ol>\n  <li>Alpha</li>\n  <li>Beta</li>\n  <li>Gamma</li>\n  <li>Delta</li>\n</ol>\n```\n```css\nli:nth-child(even) {\n  background-color: #E2E8F0;\n}\n```\n\nWhich items will have the background color applied?",
    "options": [
      {
        "id": "A",
        "text": "Alpha and Gamma (items 1 and 3)",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "Beta and Delta (items 2 and 4)",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "Only Beta (item 2)",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "All four list items",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 11 covers structural pseudo-classes like `:first-child`, `:last-child`, and `:nth-child(even)`, targeting even numbered siblings (2 and 4).",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D13-S02-001",
    "version": 1,
    "domain": "css",
    "topic": "Responsive Design",
    "concept": "media query max-width condition logic",
    "learningObjective": "Predict the styling of an element under a max-width media query breakpoint.",
    "source": {
      "file": "day-13.md",
      "section": "What Is a Media Query?"
    },
    "type": "predict-output",
    "difficulty": "easy",
    "marks": 1,
    "timeEstimateSeconds": 50,
    "statement": "Given the media query:\n\n```css\n@media (max-width: 600px) {\n  .sidebar {\n    display: none;\n  }\n}\n```\n\nWhat is the computed display of `.sidebar` when viewed on a device with a screen width of 480px?",
    "options": [
      {
        "id": "A",
        "text": "`display: block`",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "`display: none` because 480px is less than or equal to the 600px maximum width threshold.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "`display: inline`",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "`display: flex`",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 13 Section \"What Is a Media Query?\" teaches: `max-width: 600px` applies its enclosed CSS rules whenever the viewport width is 600px or narrower.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D14-S02-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Transitions",
    "concept": "transition property placement in base rule",
    "learningObjective": "Identify that transition declarations belong on the base selector to ensure smooth bidirectional transitions.",
    "source": {
      "file": "day-14.md",
      "section": "Part 1: CSS Transitions"
    },
    "type": "find-error",
    "difficulty": "medium",
    "marks": 2,
    "timeEstimateSeconds": 60,
    "statement": "A developer defines:\n\n```css\n.btn:hover {\n  background-color: #2563EB;\n  transition: background-color 0.3s ease;\n}\n```\n\nWhat visual flaw happens when the user moves their cursor AWAY from the button?",
    "options": [
      {
        "id": "A",
        "text": "The button stays blue permanently and never reverts.",
        "isCorrect": false
      },
      {
        "id": "B",
        "text": "The button color snaps back instantly without a smooth transition because the transition property was only declared on :hover instead of the base .btn rule.",
        "isCorrect": true
      },
      {
        "id": "C",
        "text": "The browser displays a rendering error in the console.",
        "isCorrect": false
      },
      {
        "id": "D",
        "text": "The button disappears from view.",
        "isCorrect": false
      }
    ],
    "correctAnswer": "B",
    "explanation": "Day 14 Part 1 explains: \"Put the transition on the original element, not just the :hover state. If you put it only on :hover, it transitions when hovering, but snaps back instantly when leaving.\"",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "CSS-D09-S01-001",
    "version": 1,
    "domain": "css",
    "topic": "CSS Flexbox",
    "concept": "Flexbox Navigation Bar Space Distribution",
    "learningObjective": "Implement a horizontal navigation bar layout with space-between distribution and cross-axis alignment.",
    "source": {
      "file": "day-09.md",
      "section": "2. display: flex"
    },
    "type": "practical",
    "difficulty": "hard",
    "marks": 5,
    "timeEstimateSeconds": 300,
    "statement": "Write CSS for a `.navbar` header containing a brand logo and a navigation menu (`.nav-links`).\n\nRequirements:\n1. Use `display: flex` on `.navbar`.\n2. Distribute the logo and links to opposite ends using `justify-content: space-between`.\n3. Vertically center the items along the cross axis using `align-items: center`.\n4. Style `.nav-links` as a flex container with a `gap: 16px` between link items.",
    "starterCode": ".navbar {\n  /* Apply flexbox and alignment properties */\n}\n\n.nav-links {\n  /* Apply flexbox and link spacing */\n}",
    "codeLanguage": "css",
    "practicalCriteria": [
      {
        "id": "crit-1",
        "description": "Navbar uses display: flex",
        "marks": 1
      },
      {
        "id": "crit-2",
        "description": "Navbar uses justify-content: space-between",
        "marks": 2
      },
      {
        "id": "crit-3",
        "description": "Navbar uses align-items: center",
        "marks": 1
      },
      {
        "id": "crit-4",
        "description": "Nav-links uses display: flex and gap: 16px (or greater)",
        "marks": 1
      }
    ],
    "correctAnswer": "Evaluated against practical rubric criteria by instructor.",
    "explanation": "Day 09 Sections 2, 4, 5, 6, and 7 covers building navigation bars using display: flex, justify-content: space-between, align-items: center, and gap.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-22T00:00:00.000Z",
    "updatedAt": "2026-11-22T00:00:00.000Z",
    "approvedAt": "2026-11-22T00:00:00.000Z"
  },
  {
    "id": "HTML-D02-S04-001",
    "version": 1,
    "domain": "html",
    "topic": "HTML Elements",
    "concept": "Unordered list with hyperlink items",
    "learningObjective": "Create an unordered list containing valid linked list items using ul, li, and a tags.",
    "source": {
      "file": "day-02.md",
      "section": "4. Unordered Lists"
    },
    "type": "practical",
    "difficulty": "easy",
    "marks": 5,
    "timeEstimateSeconds": 240,
    "statement": "### Challenge 1: Course Resource Links List\n\n**What to do:**  \nInside `<section class=\"resource-box\">` (right below the `<h2>` heading in the **HTML** tab), add an unordered list (`<ul>`) with two list items (`<li>`):\n1. First item: a link with text `HTML Guide` pointing to `html.html`.\n2. Second item: a link with text `CSS Guide` pointing to `css.html`.\n\n**Expected result:**  \nA bulleted list of two clickable links appears inside the bordered Study Links box.\n\n**Constraints:**  \n- Edit only inside `<section class=\"resource-box\">` in the **HTML** tab.\n- Keep the `<section class=\"resource-box\">` wrapper and `<h2>Study Links</h2>` unchanged.",
    "starterCode": "<section class=\"resource-box\">\n  <h2>Study Links</h2>\n  <!-- Add your unordered list with two links here -->\n</section>",
    "starterHtml": "<section class=\"resource-box\">\n  <h2>Study Links</h2>\n  <!-- Add your unordered list with two links here -->\n</section>",
    "starterCss": ".resource-box {\n  font-family: sans-serif;\n  padding: 16px;\n  border: 1px solid #cbd5e1;\n  max-width: 320px;\n}",
    "codeLanguage": "html",
    "practicalCriteria": [
      {
        "id": "crit-1",
        "description": "Wraps items inside a <ul> unordered list below <h2>",
        "marks": 1
      },
      {
        "id": "crit-2",
        "description": "Includes two <li> list items inside <ul>",
        "marks": 2
      },
      {
        "id": "crit-3",
        "description": "Contains <a href=\"html.html\">HTML Guide</a> and <a href=\"css.html\">CSS Guide</a> links cleanly",
        "marks": 2
      }
    ],
    "correctAnswer": "Evaluated against practical rubric criteria by instructor.",
    "explanation": "Day 2 Sections 1 & 4 cover <a> with href and <ul>/<li> structure. Minor whitespace or attribute ordering typos do not lose marks when the list and links work correctly.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-25T19:50:00.000Z",
    "updatedAt": "2026-11-25T19:50:00.000Z",
    "approvedAt": "2026-11-25T19:50:00.000Z"
  },
  {
    "id": "HTML-D04-S02-002",
    "version": 1,
    "domain": "html",
    "topic": "HTML Forms",
    "concept": "Label for and input id binding with email input and submit button",
    "learningObjective": "Bind a label to an email input using for and id attributes alongside a submit button.",
    "source": {
      "file": "day-04.md",
      "section": "2. Label"
    },
    "type": "practical",
    "difficulty": "medium",
    "marks": 6,
    "timeEstimateSeconds": 300,
    "statement": "### Challenge 2: Accessible Newsletter Email Field\n\n**What to do:**  \nInside the starter `<form class=\"newsletter-form\">` (below the `<h3>` in the **HTML** tab), add:\n1. A `<label>` with text `Email Address` and `for=\"student-email\"`.\n2. An `<input>` connected to the label with `id=\"student-email\"`, `type=\"email\"`, `placeholder=\"Enter email\"`, and `required`.\n3. A submit button `<button type=\"submit\">Subscribe</button>`.\n\n**Expected result:**  \nClicking the \"Email Address\" label focuses the email box showing placeholder \"Enter email\", followed by a Subscribe button.\n\n**Constraints:**  \n- Edit only inside `<form class=\"newsletter-form\">` in the **HTML** tab.\n- Keep `class=\"newsletter-form\"` and the `<h3>` heading unchanged.",
    "starterCode": "<form class=\"newsletter-form\">\n  <h3>Join Batch Updates</h3>\n  <!-- Add label, email input, and submit button here -->\n</form>",
    "starterHtml": "<form class=\"newsletter-form\">\n  <h3>Join Batch Updates</h3>\n  <!-- Add label, email input, and submit button here -->\n</form>",
    "starterCss": ".newsletter-form {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  max-width: 280px;\n  font-family: sans-serif;\n}\n\ninput, button {\n  padding: 8px;\n  font-size: 14px;\n}",
    "codeLanguage": "html",
    "practicalCriteria": [
      {
        "id": "crit-1",
        "description": "Connects <label for=\"student-email\">Email Address</label> to <input id=\"student-email\">",
        "marks": 2
      },
      {
        "id": "crit-2",
        "description": "Configures <input> with type=\"email\", placeholder=\"Enter email\", and required",
        "marks": 2
      },
      {
        "id": "crit-3",
        "description": "Adds <button type=\"submit\">Subscribe</button> inside the form",
        "marks": 2
      }
    ],
    "correctAnswer": "Evaluated against practical rubric criteria by instructor.",
    "explanation": "Day 4 Sections 2, 3, 5, and 7 teach <label for> matching <input id>, input types, required/placeholder attributes, and <button type=\"submit\">. Award partial marks per satisfied requirement.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-25T19:50:00.000Z",
    "updatedAt": "2026-11-25T19:50:00.000Z",
    "approvedAt": "2026-11-25T19:50:00.000Z"
  },
  {
    "id": "CSS-D06-S03-003",
    "version": 1,
    "domain": "css",
    "topic": "CSS Box Model",
    "concept": "Card padding, border, border-radius, and margin styling",
    "learningObjective": "Apply internal padding, visible border, rounded corners, and external margin to a card.",
    "source": {
      "file": "day-06-css-box-model.md",
      "section": "5. Padding vs Margin"
    },
    "type": "practical",
    "difficulty": "medium",
    "marks": 6,
    "timeEstimateSeconds": 300,
    "statement": "### Challenge 3: Notice Card Spacing & Border Radius\n\n**What to do:**  \nStyle the provided `.notice-card` element in the **CSS** tab:\n1. Add `20px` of space **inside** the card (`padding`).\n2. Add a `2px solid black` border (`border`).\n3. Round all four corners by `12px` (`border-radius`).\n4. Add `16px` of space **outside** the card (`margin`).\n\n**Expected result:**  \nThe heading and paragraph sit cleanly inside a rounded solid black card frame with breathing room outside the box.\n\n**Constraints:**  \n- Edit only inside `.notice-card` in the **CSS** tab.\n- Do not modify the HTML markup or rename `.notice-card`.",
    "starterCode": ".notice-card {\n  background-color: #f1f5f9;\n  width: 280px;\n  font-family: sans-serif;\n  /* Add padding, border, border-radius, and margin below */\n}",
    "starterHtml": "<div class=\"notice-card\">\n  <h3>Exam Reminder</h3>\n  <p>Check your HTML tags and CSS selectors carefully.</p>\n</div>",
    "starterCss": ".notice-card {\n  background-color: #f1f5f9;\n  width: 280px;\n  font-family: sans-serif;\n  /* Add padding, border, border-radius, and margin below */\n}",
    "codeLanguage": "css",
    "practicalCriteria": [
      {
        "id": "crit-1",
        "description": "Sets internal spacing using padding: 20px",
        "marks": 2
      },
      {
        "id": "crit-2",
        "description": "Adds visible border using border: 2px solid black (or equivalent individual border properties)",
        "marks": 2
      },
      {
        "id": "crit-3",
        "description": "Rounds corners with border-radius: 12px",
        "marks": 1
      },
      {
        "id": "crit-4",
        "description": "Adds outer spacing using margin: 16px",
        "marks": 1
      }
    ],
    "correctAnswer": "Evaluated against practical rubric criteria by instructor.",
    "explanation": "Day 6 Box Model Sections 2–5 and Border Radius Section 1 teach padding (inside), border, margin (outside), and border-radius. Individual side properties achieving equivalent spacing merit credit.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-25T19:50:00.000Z",
    "updatedAt": "2026-11-25T19:50:00.000Z",
    "approvedAt": "2026-11-25T19:50:00.000Z"
  },
  {
    "id": "CSS-D09-S04-003",
    "version": 1,
    "domain": "css",
    "topic": "CSS Flexbox",
    "concept": "Centering elements horizontally and vertically with Flexbox and gap",
    "learningObjective": "Use Flexbox display, justify-content, align-items, and gap to center buttons inside a container.",
    "source": {
      "file": "day-09.md",
      "section": "9. Common Flexbox Example"
    },
    "type": "practical",
    "difficulty": "medium",
    "marks": 6,
    "timeEstimateSeconds": 300,
    "statement": "### Challenge 4: Centering Buttons with Flexbox\n\n**What to do:**  \nUpdate the `.action-bar` rule in the **CSS** tab so its two buttons:\n1. Use Flexbox layout (`display: flex`).\n2. Are centered **horizontally** (`justify-content: center`).\n3. Are centered **vertically** (`align-items: center`).\n4. Have `16px` of space between them (`gap: 16px`).\n\n**Expected result:**  \nBoth buttons appear side by side in the horizontal and vertical center of the `120px`-tall dashed container, separated by `16px`.\n\n**Constraints:**  \n- Edit only `.action-bar` in the **CSS** tab.\n- Do not change the HTML elements or `.btn` styling.",
    "starterCode": ".action-bar {\n  height: 120px;\n  border: 1px dashed #94a3b8;\n  /* Turn on Flexbox, center horizontally & vertically, and add gap below */\n}\n\n.btn {\n  padding: 8px 16px;\n}",
    "starterHtml": "<div class=\"action-bar\">\n  <button class=\"btn\">Save</button>\n  <button class=\"btn\">Preview</button>\n</div>",
    "starterCss": ".action-bar {\n  height: 120px;\n  border: 1px dashed #94a3b8;\n  /* Turn on Flexbox, center horizontally & vertically, and add gap below */\n}\n\n.btn {\n  padding: 8px 16px;\n}",
    "codeLanguage": "css",
    "practicalCriteria": [
      {
        "id": "crit-1",
        "description": "Enables Flexbox container via display: flex on .action-bar",
        "marks": 2
      },
      {
        "id": "crit-2",
        "description": "Centers buttons horizontally and vertically via justify-content: center and align-items: center",
        "marks": 2
      },
      {
        "id": "crit-3",
        "description": "Adds 16px spacing between buttons using gap: 16px",
        "marks": 2
      }
    ],
    "correctAnswer": "Evaluated against practical rubric criteria by instructor.",
    "explanation": "Day 9 Sections 2, 4, 5, 6, 7, and 9 teach display: flex, justify-content: center (main axis), align-items: center (cross axis), and gap. Award 1 mark per correct alignment property if one is missing.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-25T19:50:00.000Z",
    "updatedAt": "2026-11-25T19:50:00.000Z",
    "approvedAt": "2026-11-25T19:50:00.000Z"
  },
  {
    "id": "CSS-D12-S02-002",
    "version": 1,
    "domain": "css",
    "topic": "CSS Grid",
    "concept": "Two-column Grid layout with 2fr 1fr column widths and gap",
    "learningObjective": "Implement a two-column Grid container where main content gets twice the fractional width of the sidebar.",
    "source": {
      "file": "day-12.md",
      "section": "Main Content and Sidebar"
    },
    "type": "practical",
    "difficulty": "medium",
    "marks": 7,
    "timeEstimateSeconds": 360,
    "statement": "### Challenge 5: Two-Column Grid Main Content & Sidebar\n\n**What to do:**  \nUpdate the `.layout` rule in the **CSS** tab so `.main` and `.sidebar` sit side by side as a CSS Grid:\n1. Turn on CSS Grid (`display: grid`).\n2. Create two columns where the left column (`.main`) is **twice as wide** as the right column (`.sidebar`) using `fr` units (`2fr 1fr`).\n3. Add `16px` of space between the columns (`gap: 16px`).\n\n**Expected result:**  \nMain Content occupies two-thirds of the row and Sidebar occupies one-third on the right, separated by `16px`.\n\n**Constraints:**  \n- Edit only `.layout` in the **CSS** tab.\n- Keep the HTML and `.main` / `.sidebar` background rules unchanged.",
    "starterCode": ".layout {\n  font-family: sans-serif;\n  /* Turn on CSS Grid, set 2fr 1fr columns, and add 16px gap below */\n}\n\n.main {\n  background-color: #dbeafe;\n  padding: 20px;\n}\n\n.sidebar {\n  background-color: #dcfce7;\n  padding: 20px;\n}",
    "starterHtml": "<div class=\"layout\">\n  <div class=\"main\">Main Content</div>\n  <div class=\"sidebar\">Sidebar</div>\n</div>",
    "starterCss": ".layout {\n  font-family: sans-serif;\n  /* Turn on CSS Grid, set 2fr 1fr columns, and add 16px gap below */\n}\n\n.main {\n  background-color: #dbeafe;\n  padding: 20px;\n}\n\n.sidebar {\n  background-color: #dcfce7;\n  padding: 20px;\n}",
    "codeLanguage": "css",
    "practicalCriteria": [
      {
        "id": "crit-1",
        "description": "Enables Grid container via display: grid on .layout",
        "marks": 2
      },
      {
        "id": "crit-2",
        "description": "Defines proportional columns via grid-template-columns: 2fr 1fr",
        "marks": 3
      },
      {
        "id": "crit-3",
        "description": "Adds 16px column spacing via gap: 16px",
        "marks": 2
      }
    ],
    "correctAnswer": "Evaluated against practical rubric criteria by instructor.",
    "explanation": "Day 12 Section \"Main Content and Sidebar\" demonstrates display: grid; grid-template-columns: 2fr 1fr; gap: 12px. Award partial credit (e.g. 1–2 marks on crit-2) if grid-template-columns uses another ratio such as 1fr 1fr.",
    "status": "approved",
    "createdBy": "manual",
    "createdAt": "2026-11-25T19:50:00.000Z",
    "updatedAt": "2026-11-25T19:50:00.000Z",
    "approvedAt": "2026-11-25T19:50:00.000Z"
  }
];
