import fs from 'fs';
import path from 'path';
import { ExamRepository } from '../src/lib/data/exam-repository';

import { getActivePersistenceDriver } from '../src/utils/supabase/admin';

export async function resetDatabase(options: { silent?: boolean } = {}) {
  // Safety guard against accidental production or unintended remote Supabase reset
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
    throw new Error(
      'CRITICAL: Refusing to reset database in production environment (NODE_ENV=production).'
    );
  }
  const activeDriver = getActivePersistenceDriver();
  if (activeDriver === 'supabase' && process.env.ALLOW_SUPABASE_TEST_RESET !== '1') {
    throw new Error(
      'CRITICAL: Refusing to wipe remote Supabase database without ALLOW_SUPABASE_TEST_RESET=1.'
    );
  }

  const dataDir = path.resolve(process.cwd(), '.data');
  const backupDir = path.join(dataDir, 'backup');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

  // Ensure backup directory exists
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  // Backup existing data files
  const examsFile = path.join(dataDir, 'exams.json');
  const submissionsFile = path.join(dataDir, 'submissions.json');

  let backedUpExams = 0;
  let backedUpSubmissions = 0;

  if (fs.existsSync(examsFile)) {
    try {
      const data = fs.readFileSync(examsFile, 'utf-8');
      const count = JSON.parse(data).length;
      backedUpExams = count;
      fs.copyFileSync(examsFile, path.join(backupDir, `exams.backup.${timestamp}.json`));
    } catch {
      // Ignore corrupted file
    }
  }

  if (fs.existsSync(submissionsFile)) {
    try {
      const data = fs.readFileSync(submissionsFile, 'utf-8');
      const count = JSON.parse(data).length;
      backedUpSubmissions = count;
      fs.copyFileSync(submissionsFile, path.join(backupDir, `submissions.backup.${timestamp}.json`));
    } catch {
      // Ignore corrupted file
    }
  }

  // Reset repository stores
  await ExamRepository.resetSubmissions();
  await ExamRepository.resetExamsToDefault();

  // Clean local credentials file if present
  const credsFile = path.resolve(process.cwd(), '.test-credentials.json');
  if (fs.existsSync(credsFile)) {
    fs.unlinkSync(credsFile);
  }

  if (!options.silent) {
    console.log('----------------------------------------------------');
    console.log('✅ DATABASE RESET COMPLETED SAFELY');
    console.log('----------------------------------------------------');
    console.log(`- Environment: Development / Local`);
    console.log(`- Backup location: .data/backup/`);
    console.log(`- Previous submissions archived: ${backedUpSubmissions}`);
    console.log(`- Previous exams archived: ${backedUpExams}`);
    console.log(`- Default examination restored: "Code Impact — Frontend Development Assessment (Test)"`);
    console.log(`- Submissions store: Cleaned (0 submissions)`);
    console.log('----------------------------------------------------');
  }

  return { backedUpExams, backedUpSubmissions, timestamp };
}

// Direct execution from CLI
if (require.main === module || process.argv[1]?.endsWith('reset-test-db.ts')) {
  resetDatabase().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error('❌ Reset failed:', message);
    process.exit(1);
  });
}
