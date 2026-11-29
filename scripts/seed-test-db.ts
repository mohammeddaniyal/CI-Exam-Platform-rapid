import fs from 'fs';
import path from 'path';
import { resetDatabase } from './reset-test-db';
import { seedThreeDevelopmentScenarios, SeededScenarioSummary } from '../src/lib/testing/dev-scenarios';

export async function seedTestDatabase(): Promise<SeededScenarioSummary[]> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed database in production environment.');
  }

  await resetDatabase({ silent: true });
  const seededRecords = await seedThreeDevelopmentScenarios();

  const credsPath = path.resolve(process.cwd(), '.test-credentials.json');
  fs.writeFileSync(credsPath, JSON.stringify(seededRecords, null, 2), 'utf-8');

  console.log('\n====================================================================================================');
  console.log('CODE IMPACT EXAM — 3 INTENTIONAL DEVELOPMENT TEST SCENARIOS GENERATED (100-MARK / 60-MIN EXAM)');
  console.log('====================================================================================================');
  console.log('| # | Scenario                      | Student Name | Reference No    | Access Code | Status              | Score        |');
  console.log('----------------------------------------------------------------------------------------------------');

  seededRecords.forEach((r, idx) => {
    const num = String(idx + 1).padEnd(2);
    const scen = `${r.scenario}: ${r.scenarioLabel}`.slice(0, 29).padEnd(29);
    const name = r.studentName.padEnd(12);
    const ref = r.studentReference.padEnd(15);
    const code = r.accessCode.padEnd(11);
    const stat = r.evaluationStatus.padEnd(19);
    const score =
      r.evaluationStatus === 'needs_manual_review'
        ? `Auto ${r.autoMarksObtained}/70 (Pending)`
        : `${r.marksObtained}/${r.totalMarks} (${r.percentage}%)`;
    console.log(`| ${num}| ${scen} | ${name} | ${ref} | ${code} | ${stat} | ${score.padEnd(12)} |`);
  });

  console.log('----------------------------------------------------------------------------------------------------');
  console.log('Local credentials saved to: .test-credentials.json (Git-ignored)');
  console.log('====================================================================================================\n');

  return seededRecords;
}

if (require.main === module || process.argv[1]?.endsWith('seed-test-db.ts')) {
  seedTestDatabase().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Seeding failed:', message);
    process.exit(1);
  });
}
