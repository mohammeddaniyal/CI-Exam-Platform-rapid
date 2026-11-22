# Code Impact Examination Platform (CI-Exam-Platform)

An interactive, responsive examination and assessment platform built with Next.js, React, Tailwind CSS, TypeScript, and Vitest. Designed for conducting technical assessments in HTML, CSS, and modern web development foundations.

## Features

- **Examination Engine:** 
  - Section-based examinations with dynamic timers, mark calculations, and question navigation.
  - Multi-question support: Multiple Choice Single Answer, Multiple Choice Multi-Select, True/False, Fill in the Blank, and Practical Code Challenges.
  - Autosave and recovery with persistence.
- **Instructor Dashboard:**
  - Create and manage exams, configure question pools, and inspect submissions.
  - Manual review and grading interface for practical coding challenges.
  - PDF performance report generation using jsPDF.
- **Student Experience:**
  - Responsive, clean interface for taking timed examinations.
  - Detailed instant feedback, topic-level performance breakdown, and report download.
- **Comprehensive Testing:**
  - Vitest test suite covering examination workflows, grading algorithms, validation, and PDF report generation.

## Getting Started

### Prerequisites

- Node.js (v18+ recommended)
- npm or yarn

### Installation

```bash
npm install
```

### Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser to view the application.

### Running Tests

```bash
npm test
```

### Type Checking & Build

```bash
npm run typecheck
npm run build
```

## Tech Stack

- **Framework:** Next.js (App Router)
- **UI:** React, Tailwind CSS, Lucide Icons
- **PDF Export:** jsPDF
- **Testing:** Vitest
