import fs from 'fs';
import path from 'path';
import { loadProjectEnv } from './load-env';
import {
  createAdminClient,
  getActivePersistenceDriver,
  inspectSupabaseAdminConfig,
  type PersistenceDriver,
} from '../src/utils/supabase/admin';
import { LocalFileExamAdapter } from '../src/lib/data/adapters/local-file-adapter';
import { syncBcaQuestionBankToSupabase } from '../src/lib/data/adapters/supabase-postgres-adapter';
import { BcaBankValidationError, parseBcaQuestionBankJson } from '../src/lib/questions/bca-bank';

interface CliArgs {
  bank: string;
  file: string;
  driver?: PersistenceDriver;
  storageDir?: string;
}

function parseCliArgs(argv: string[]): CliArgs {
  let bank = '';
  let file = '';
  let driver: PersistenceDriver | undefined;
  let storageDir: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--bank' && argv[i + 1]) {
      bank = argv[++i].trim().toLowerCase();
    } else if (arg.startsWith('--bank=')) {
      bank = arg.slice('--bank='.length).trim().toLowerCase();
    } else if (arg === '--file' && argv[i + 1]) {
      file = argv[++i].trim();
    } else if (arg.startsWith('--file=')) {
      file = arg.slice('--file='.length).trim();
    } else if (arg === '--driver' && argv[i + 1]) {
      const val = argv[++i].trim().toLowerCase();
      if (val === 'supabase' || val === 'file' || val === 'memory') {
        driver = val;
      } else {
        throw new Error(`Unsupported --driver "${val}". Expected "file" or "supabase".`);
      }
    } else if (arg.startsWith('--driver=')) {
      const val = arg.slice('--driver='.length).trim().toLowerCase();
      if (val === 'supabase' || val === 'file' || val === 'memory') {
        driver = val;
      } else {
        throw new Error(`Unsupported --driver "${val}". Expected "file" or "supabase".`);
      }
    } else if (arg === '--storage-dir' && argv[i + 1]) {
      storageDir = argv[++i].trim();
    } else if (arg.startsWith('--storage-dir=')) {
      storageDir = arg.slice('--storage-dir='.length).trim();
    }
  }

  if (!bank) {
    throw new Error(
      'Missing required argument --bank <name>. Example: npm run questions:sync -- --bank bca --file question-banks/bca-internship-question-bank-v1.json'
    );
  }
  if (bank !== 'bca') {
    throw new Error(`Unsupported question bank "${bank}". Supported banks: bca.`);
  }
  if (!file) {
    throw new Error(
      'Missing required argument --file <path>. Example: npm run questions:sync -- --bank bca --file question-banks/bca-internship-question-bank-v1.json'
    );
  }

  return { bank, file, driver, storageDir };
}

async function main() {
  loadProjectEnv();
  const args = parseCliArgs(process.argv.slice(2));
  const resolvedPath = path.resolve(process.cwd(), args.file);

  if (!fs.existsSync(resolvedPath)) {
    console.error(`ERROR: Question bank file not found: ${resolvedPath}`);
    process.exit(1);
  }

  const rawJson = fs.readFileSync(resolvedPath, 'utf-8');
  const validatedBank = parseBcaQuestionBankJson(rawJson);

  const driver = args.driver ?? getActivePersistenceDriver();
  console.log(`Validated BCA question bank "${validatedBank.bankId}" (v${validatedBank.version})`);
  console.log(
    `- Pool: ${validatedBank.mcqs.length} MCQs + ${validatedBank.practicalTasks.length} practical tasks = ${validatedBank.allQuestions.length} items`
  );
  console.log(
    `- Blueprint: ${validatedBank.mcqCount} MCQs (${validatedBank.mcqTotalMarks} marks) + ${validatedBank.practicalCount} practicals (${validatedBank.practicalTotalMarks} marks) = ${validatedBank.totalMarks} marks, ${validatedBank.durationMinutes} min`
  );

  let result: { inserted: string[]; updated: string[]; unchanged: string[] };
  if (driver === 'supabase') {
    const cfg = inspectSupabaseAdminConfig();
    if (!cfg.hasUrl || !cfg.hasPublishableKey || !cfg.hasServiceRoleKey) {
      console.error(
        'ERROR: Missing required Supabase credentials (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, or SUPABASE_SERVICE_ROLE_KEY).'
      );
      process.exit(1);
    }
    const adminClient = createAdminClient();
    result = await syncBcaQuestionBankToSupabase(adminClient, validatedBank);
  } else {
    const adapter = new LocalFileExamAdapter({
      persistToDisk: driver === 'file',
      storageDir: args.storageDir,
    });
    result = await adapter.syncBcaQuestionBank(validatedBank);
  }

  console.log(`Sync complete (driver: ${driver}):`);
  console.log(`- Inserted: ${result.inserted.length}`);
  console.log(`- Updated: ${result.updated.length}`);
  console.log(`- Unchanged: ${result.unchanged.length}`);
  if (result.inserted.length > 0) {
    console.log(`  Inserted IDs: ${result.inserted.join(', ')}`);
  }
  if (result.updated.length > 0) {
    console.log(`  Updated IDs: ${result.updated.join(', ')}`);
  }
}

main().catch((err: unknown) => {
  if (err instanceof BcaBankValidationError) {
    console.error(`Validation failed (${err.issues.length} issue(s)):`);
    for (const issue of err.issues) {
      console.error(`  - ${issue.questionId ?? 'bank'}.${issue.field}: ${issue.message}`);
    }
    process.exit(1);
  }
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Question bank sync failed: ${message}`);
  process.exit(1);
});
