import { loadProjectEnv } from './load-env';
import { createAdminClient, inspectSupabaseAdminConfig } from '../src/utils/supabase/admin';
import { syncQuestionsAndDefaultExamToSupabase } from '../src/lib/data/adapters/supabase-postgres-adapter';

async function main() {
  loadProjectEnv();
  const cfg = inspectSupabaseAdminConfig();

  if (!cfg.hasUrl || !cfg.hasPublishableKey || !cfg.hasServiceRoleKey) {
    console.error(
      'ERROR: Missing required Supabase credentials (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, or SUPABASE_SERVICE_ROLE_KEY).'
    );
    process.exit(1);
  }

  const adminClient = createAdminClient();
  const result = await syncQuestionsAndDefaultExamToSupabase(adminClient);

  console.log('Supabase curriculum & default exam sync complete:');
  console.log(`- Questions synced: ${result.questionsSynced}`);
  console.log(`- Default exam blueprint synced: ${result.defaultExamSynced}`);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Supabase sync failed: ${message}`);
  process.exit(1);
});
