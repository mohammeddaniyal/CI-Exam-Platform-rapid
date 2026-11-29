import { loadProjectEnv } from './load-env';
import { createAdminClient, inspectSupabaseAdminConfig } from '../src/utils/supabase/admin';
import {
  SupabasePostgresAdapter,
  syncQuestionsAndDefaultExamToSupabase,
} from '../src/lib/data/adapters/supabase-postgres-adapter';
import { DEFAULT_EXAM_ID } from '../src/lib/data/repository-helpers';
import { ExamRepository, setExamRepositoryAdapterForTests } from '../src/lib/data/exam-repository';
import {
  checkInstructorAuthRateLimit,
  clearInstructorAuthRateLimit,
  recordFailedInstructorAuthAttempt,
} from '../src/lib/security/rate-limiter';

/**
 * Live 30-student concurrent load & transactional verification runner against Supabase PostgreSQL.
 * Usage:
 *   ALLOW_SUPABASE_TEST_RESET=1 npx tsx scripts/verify-live-supabase-concurrency.ts
 * Cleanly cleans up only the synthetic exam & submissions it creates.
 */
async function main() {
  loadProjectEnv();
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
    throw new Error('Refusing to run load test harness in production.');
  }

  const cfg = inspectSupabaseAdminConfig();
  if (!cfg.hasUrl || !cfg.hasPublishableKey || !cfg.hasServiceRoleKey) {
    console.error(
      'BLOCKED: Live Supabase concurrency verification requires NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SERVICE_ROLE_KEY in .env.local.'
    );
    process.exit(2);
  }

  process.env.PERSISTENCE_DRIVER = 'supabase';
  const adminClient = createAdminClient();
  await syncQuestionsAndDefaultExamToSupabase(adminClient);

  const adapter = new SupabasePostgresAdapter(() => adminClient);
  setExamRepositoryAdapterForTests(adapter);

  const defaultExam = await ExamRepository.getExamById(DEFAULT_EXAM_ID);
  if (!defaultExam) {
    throw new Error('Default exam was not seeded in Supabase.');
  }

  const studentCount = 30;
  const runTag = Date.now();
  const exam = await ExamRepository.createExam({
    title: `Live Load Test Exam ${runTag}`,
    description: 'Automated 30-student concurrent verification exam',
    instructions: 'Automated load test',
    durationMinutes: 60,
    passingPercentage: 60,
    allowPartialCredit: false,
    status: 'draft',
    questionIds: defaultExam.questionIds,
    accessEnabled: true,
    heartbeatIntervalSeconds: 10,
    staleThresholdSeconds: 25,
    focusMode: {
      enabled: true,
      violationPolicy: 'auto_submit_on_second',
    },
  });
  await ExamRepository.publishExam(exam.id);
  const firstQuestionId = exam.sections.flatMap((s) => s.questionIds)[0];

  try {
    const starts = await Promise.all(
      Array.from({ length: studentCount }, (_, i) =>
        ExamRepository.startSubmission(exam.id, {
          studentName: `Live Load Student ${i + 1}`,
          studentEmail: `load-${runTag}-${i + 1}@example.com`,
          clientAttemptKey: `load-${runTag}-attempt-${i + 1}`,
        })
      )
    );

    const uniqueRefs = new Set(starts.map((s) => s.studentReference));
    if (uniqueRefs.size !== studentCount) {
      throw new Error(`Expected ${studentCount} unique student references, got ${uniqueRefs.size}`);
    }

    await Promise.all(
      starts.map((s, idx) =>
        ExamRepository.enterSession(s.id, {
          tabId: `tab-init-${idx}`,
          rulesAcknowledged: true,
          fullscreenActive: true,
        })
      )
    );

    await Promise.all(
      starts.flatMap((s, idx) => [
        ExamRepository.saveAnswer(
          s.id,
          {
            questionId: firstQuestionId,
            value: 'option-a',
          },
          { tabId: `tab-init-${idx}` }
        ),
        ExamRepository.recordHeartbeat(s.id, {
          tabId: `tab-init-${idx}`,
        }),
      ])
    );

    await Promise.all(
      starts.slice(0, 15).map((s, idx) =>
        ExamRepository.finalizeSubmission(s.id, { tabId: `tab-init-${idx}` })
      )
    );

    // Rate limit atomic check
    const rlKey = `live-verify-${runTag}`;
    await clearInstructorAuthRateLimit(rlKey);
    const maxAttempts = Number(process.env.INSTRUCTOR_AUTH_MAX_ATTEMPTS || 5);
    for (let i = 0; i < maxAttempts; i += 1) {
      await recordFailedInstructorAuthAttempt(rlKey);
    }
    const blocked = await checkInstructorAuthRateLimit(rlKey);
    if (blocked.allowed) {
      throw new Error('Expected Supabase rate_limit_buckets to block after max attempts.');
    }
    await clearInstructorAuthRateLimit(rlKey);

    const monitor = await ExamRepository.getExamMonitorData(exam.id);
    if (!monitor || monitor.sessions.length !== studentCount) {
      throw new Error(
        `Monitor overview mismatch: expected ${studentCount} sessions, found ${monitor?.sessions.length ?? 0}`
      );
    }

    console.log(
      `PASS: Live Supabase 30-student concurrent verification succeeded (examId=${exam.id}, sessions=${monitor.sessions.length}).`
    );
  } finally {
    setExamRepositoryAdapterForTests(null);
    await adminClient.from('examination_session_events').delete().eq('exam_id', exam.id);
    await adminClient.from('session_interventions').delete().eq('exam_id', exam.id);
    await adminClient.from('examination_submissions').delete().eq('exam_id', exam.id);
    await adminClient.from('exams').delete().eq('id', exam.id);
  }
}

main().catch((err: unknown) => {
  console.error('Live Supabase verification error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
