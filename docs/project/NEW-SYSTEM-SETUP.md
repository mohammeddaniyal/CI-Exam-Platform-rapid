# Code Impact Exam — New Computer Setup Guide

**Quick-Start Developer & Agent Setup Instructions**  
**Repository:** [CI-Exam-Platform](https://github.com/mohammeddaniyal/CI-Exam-Platform.git)

---

## 1. System Prerequisites

Before setting up the project, ensure the host machine has the following runtimes and tools installed:

### 1.1 Node.js & npm
- **Required Node Version:** Node.js `18.18.0` or higher (Recommended: Node.js `20.x` LTS).
  - *Next.js 15 and React 19 require at least Node.js 18.18.0.*
- **npm Version:** npm `9.x` or higher (bundled with Node.js).
- **Verify installation:**
  ```bash
  node -v
  npm -v
  ```

### 1.2 Git
- **Required Version:** Git `2.30+`.
- **Verify installation:**
  ```bash
  git --version
  ```

---

## 2. Cloning the Repository

Clone the repository from GitHub to your preferred local workspace directory:

```bash
git clone https://github.com/mohammeddaniyal/CI-Exam-Platform.git
cd CI-Exam-Platform
```

Verify that you are on the `main` branch:
```bash
git branch
```

---

## 3. Dependency Installation

Install all development and production dependencies specified in `package.json`:

```bash
npm install
```

> **Note on Lockfile:**  
> The project includes a strictly resolved `package-lock.json`. Using `npm install` (or `npm ci` in continuous integration environments) guarantees exact matching dependency versions.

---

## 4. Environment Variables Configuration

### Current State (In-Memory / File Mode)
The application is pre-configured with a built-in development data repository (`src/lib/data/exam-repository.ts`) that runs **out-of-the-box with zero required environment variables**.

On first boot:
- The system automatically initializes the 54-question examination bank.
- Local persistence automatically utilizes the `.data/` directory (created on demand).

### Future Cloud Integration (Optional Template)
When migrating to external PostgreSQL/Supabase persistence (Priority 5), create a `.env.local` file in the root directory:
```bash
# Optional: Future Supabase Configuration (Not required for current local dev)
# NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
# NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
# SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Optional: Port configuration (defaults to 3000)
# PORT=3000
```

---

## 5. Running the Application

### 5.1 Local Development Server
Start the Next.js development server with Turbopack / Fast Refresh:

```bash
npm run dev
```

- **Default Local URL:** [http://localhost:3000](http://localhost:3000)
- **Primary Routes Available:**
  - **Home / Role Selector:** [http://localhost:3000/](http://localhost:3000/)
  - **Pre-Seeded Exam Landing:** [http://localhost:3000/exam/exam-html-css-foundations](http://localhost:3000/exam/exam-html-css-foundations)
  - **Instructor Exam Manager:** [http://localhost:3000/instructor/exams](http://localhost:3000/instructor/exams)
  - **Instructor Exam Wizard:** [http://localhost:3000/instructor/exams/new](http://localhost:3000/instructor/exams/new)
  - **Instructor Submissions & Grading Portal:** [http://localhost:3000/instructor/submissions](http://localhost:3000/instructor/submissions)

### 5.2 Production Build & Local Production Run
Verify clean static and dynamic compilation:

```bash
# Compile production bundle
npm run build

# Start production server
npm run start
```

---

## 6. Verification & Quality Assurance Commands

Run these standard verification commands to confirm the new environment matches expected behavior:

### 6.1 Automated Test Suite
Runs all 51 Vitest test suites covering curriculum validation, evaluation algorithms, autosave state management, practical grading, and PDF generation:

```bash
npm test
```
*Expected result: 51 passed (0 failed across 5 test suites).*

### 6.2 TypeScript Strict Typecheck
Runs the TypeScript compiler with `--noEmit` to verify type safety:

```bash
npm run typecheck
```
*Expected result: 0 errors.*

---

## 7. Development Quick-Reference Summary

```bash
# Complete setup sequence in one terminal block:
git clone https://github.com/mohammeddaniyal/CI-Exam-Platform.git
cd CI-Exam-Platform
npm install
npm test
npm run typecheck
npm run dev
```
