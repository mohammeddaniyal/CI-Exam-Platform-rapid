import fs from 'fs';
import path from 'path';
import type { Exam, ExamSubmission, SessionEvent } from '../src/types/exam';
import { loadProjectEnv } from './load-env';
import { createAdminClient, inspectSupabaseAdminConfig } from '../src/utils/supabase/admin';
import { buildStaticQuestionMap, DEFAULT_EXAM_ID } from '../src/lib/data/repository-helpers';
import {
  buildUpsertExamRpcParams,
  syncQuestionsAndDefaultExamToSupabase,
} from '../src/lib/data/adapters/supabase-postgres-adapter';

interface MigrationAuditSummary {
  backupDir: string;
  filesBackedUp: string[];
  examsCount: number;
  customExamsCount: number;
  submissionsCount: number;
  hashedCredentialsCount: number;
  missingCredentialHashCount: number;
  answersCount: number;
  practicalGradesCount: number;
  interventionsCount: number;
  notesCount: number;
  eventsCount: number;
  orphanSubmissionExamIds: string[];
  unknownQuestionIds: string[];
}

function readJsonRecords<T>(filePath: string): T[] {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((entry) => {
      if (Array.isArray(entry) && entry.length === 2 && typeof entry[1] === 'object' && entry[1] !== null) {
        return entry[1] as T;
      }
      return entry as T;
    })
    .filter((item): item is T => typeof item === 'object' && item !== null);
}

function createPreImportBackup(dataDir: string): { backupDir: string; filesBackedUp: string[] } {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(dataDir, 'backup', `pre-supabase-import-${timestamp}`);
  fs.mkdirSync(backupDir, { recursive: true });

  const candidates = ['exams.json', 'submissions.json', 'session-events.json'];
  const filesBackedUp: string[] = [];

  for (const filename of candidates) {
    const srcPath = path.join(dataDir, filename);
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, path.join(backupDir, filename));
      filesBackedUp.push(filename);
    }
  }

  return { backupDir, filesBackedUp };
}

function serializeSubmissionRow(sub: ExamSubmission) {
  const effectiveDeadline =
    sub.effectiveDeadlineAt || sub.deadlineAt || sub.originalDeadlineAt || sub.startedAt;

  return {
    id: sub.id,
    exam_id: sub.examId,
    student_name: sub.studentName,
    student_email: sub.studentEmail ?? null,
    student_id: sub.studentId ?? sub.studentReference,
    student_reference: sub.studentReference,
    client_attempt_key: sub.clientAttemptKey ?? null,
    attempt_secret_hash: sub.attemptSecretHash ?? null,
    status: sub.status,
    evaluation_status: sub.evaluationStatus ?? null,
    started_at: sub.startedAt,
    submitted_at: sub.submittedAt ?? null,
    deadline_at: sub.deadlineAt || effectiveDeadline,
    original_deadline_at: sub.originalDeadlineAt || effectiveDeadline,
    effective_deadline_at: effectiveDeadline,
    time_used_seconds: sub.timeUsedSeconds ?? null,
    total_marks: sub.totalMarks ?? 100,
    marks_obtained: sub.marksObtained ?? null,
    auto_marks_obtained: sub.autoMarksObtained ?? null,
    manual_marks_obtained: sub.manualMarksObtained ?? null,
    percentage: sub.percentage ?? null,
    passed: sub.passed ?? null,
    is_pending_review: sub.isPendingReview ?? sub.evaluationStatus === 'needs_manual_review',
    finalized_at: sub.finalizedAt ?? null,
    published_at: sub.publishedAt ?? null,
    result_version: sub.resultVersion ?? 1,
    session_id: sub.sessionId || `sess-${sub.id}`,
    session_status: sub.sessionStatus ?? 'not_started',
    last_heartbeat_at: sub.lastHeartbeatAt ?? null,
    last_activity_at: sub.lastActivityAt ?? null,
    paused_at: sub.pausedAt ?? null,
    paused_accumulated_ms: sub.pausedAccumulatedMs ?? 0,
    connection_status: sub.connectionStatus ?? 'connected',
    violation_count: sub.violationCount ?? 0,
    last_violation_at: sub.lastViolationAt ?? null,
    last_violation_incident_key: sub.lastViolationIncidentKey ?? null,
    flagged_for_review: Boolean(sub.flaggedForReview),
    rules_acknowledged_at: sub.rulesAcknowledgedAt ?? null,
    fullscreen_active: Boolean(sub.fullscreenActive),
    active_tab_token: sub.activeTabToken ?? null,
    suspension_reason: sub.suspensionReason ?? null,
    force_submitted_reason: sub.forceSubmittedReason ?? null,
    force_submitted_at: sub.forceSubmittedAt ?? null,
    force_submitted_by: sub.forceSubmittedBy ?? null,
    disqualified_reason: sub.disqualifiedReason ?? null,
    disqualified_at: sub.disqualifiedAt ?? null,
    disqualified_by: sub.disqualifiedBy ?? null,
    auto_submitted_reason: sub.autoSubmittedReason ?? null,
  };
}

export async function runLocalJsonImport(options: { apply: boolean; cwd?: string }): Promise<MigrationAuditSummary> {
  const cwd = options.cwd ?? process.cwd();
  loadProjectEnv(cwd);

  const dataDir = path.resolve(cwd, '.data');
  const { backupDir, filesBackedUp } = createPreImportBackup(dataDir);

  const exams = readJsonRecords<Exam>(path.join(dataDir, 'exams.json'));
  const submissions = readJsonRecords<ExamSubmission>(path.join(dataDir, 'submissions.json'));
  const events = readJsonRecords<SessionEvent>(path.join(dataDir, 'session-events.json'));

  const knownQuestionIds = new Set(buildStaticQuestionMap().keys());
  const knownExamIds = new Set<string>([DEFAULT_EXAM_ID, ...exams.map((e) => e.id)]);

  let hashedCredentialsCount = 0;
  let missingCredentialHashCount = 0;
  let answersCount = 0;
  let practicalGradesCount = 0;
  let interventionsCount = 0;
  let notesCount = 0;

  const orphanExamSet = new Set<string>();
  const unknownQuestionSet = new Set<string>();

  for (const ex of exams) {
    for (const qId of ex.questionIds || []) {
      if (!knownQuestionIds.has(qId)) unknownQuestionSet.add(qId);
    }
  }

  for (const sub of submissions) {
    if (!knownExamIds.has(sub.examId)) {
      orphanExamSet.add(sub.examId);
    }
    if (sub.accessCodeHash && sub.accessCodeSalt) {
      hashedCredentialsCount += 1;
    } else {
      missingCredentialHashCount += 1;
    }

    const ansList = Object.values(sub.answers || {});
    answersCount += ansList.length;
    for (const ans of ansList) {
      if (!knownQuestionIds.has(ans.questionId)) unknownQuestionSet.add(ans.questionId);
    }

    const gradeList = Object.values(sub.practicalGrades || {});
    practicalGradesCount += gradeList.length;
    for (const g of gradeList) {
      if (!knownQuestionIds.has(g.questionId)) unknownQuestionSet.add(g.questionId);
    }

    interventionsCount += (sub.interventions || []).length;
    notesCount += (sub.instructorNotes || []).length;
  }

  const summary: MigrationAuditSummary = {
    backupDir,
    filesBackedUp,
    examsCount: exams.length,
    customExamsCount: exams.filter((e) => e.id !== DEFAULT_EXAM_ID).length,
    submissionsCount: submissions.length,
    hashedCredentialsCount,
    missingCredentialHashCount,
    answersCount,
    practicalGradesCount,
    interventionsCount,
    notesCount,
    eventsCount: events.length,
    orphanSubmissionExamIds: [...orphanExamSet],
    unknownQuestionIds: [...unknownQuestionSet],
  };

  if (!options.apply) {
    return summary;
  }

  const cfg = inspectSupabaseAdminConfig();
  if (!cfg.hasUrl || !cfg.hasPublishableKey || !cfg.hasServiceRoleKey) {
    throw new Error(
      'Cannot execute --apply: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SERVICE_ROLE_KEY must be configured.'
    );
  }

  if (summary.orphanSubmissionExamIds.length > 0) {
    throw new Error(
      `Aborting import: orphan examId references found (${summary.orphanSubmissionExamIds.join(', ')}).`
    );
  }
  if (summary.unknownQuestionIds.length > 0) {
    throw new Error(
      `Aborting import: unknown questionId references found (${summary.unknownQuestionIds.join(', ')}).`
    );
  }

  const client = createAdminClient();
  await syncQuestionsAndDefaultExamToSupabase(client);

  for (const exam of exams) {
    const { data, error } = await client.rpc(
      'fn_upsert_exam_definition',
      buildUpsertExamRpcParams(exam, { requireStructuralLockCheck: false })
    );
    if (error || (data && (data as { ok?: boolean }).ok === false)) {
      throw new Error(
        `Failed importing exam "${exam.id}": ${error?.message || (data as { error?: string })?.error}`
      );
    }
  }

  if (submissions.length > 0) {
    const subRows = submissions.map(serializeSubmissionRow);
    const { error: subErr } = await client
      .from('examination_submissions')
      .upsert(subRows, { onConflict: 'id' });
    if (subErr) throw new Error(`Failed importing submissions: ${subErr.message}`);

    const credRows = submissions
      .filter((s) => Boolean(s.accessCodeHash && s.accessCodeSalt))
      .map((s) => ({
        submission_id: s.id,
        student_reference: s.studentReference,
        access_code_hash: s.accessCodeHash!,
        access_code_salt: s.accessCodeSalt!,
      }));

    if (credRows.length > 0) {
      const { error: credErr } = await client
        .from('result_access_credentials')
        .upsert(credRows, { onConflict: 'submission_id' });
      if (credErr) throw new Error(`Failed importing credentials: ${credErr.message}`);
    }

    const answerRows = submissions.flatMap((s) =>
      Object.values(s.answers || {}).map((a) => ({
        submission_id: s.id,
        question_id: a.questionId,
        value: a.value,
        marked_for_review: Boolean(a.markedForReview),
        time_spent_seconds: a.timeSpentSeconds ?? 0,
      }))
    );
    if (answerRows.length > 0) {
      const { error: ansErr } = await client
        .from('student_answers')
        .upsert(answerRows, { onConflict: 'submission_id,question_id' });
      if (ansErr) throw new Error(`Failed importing answers: ${ansErr.message}`);
    }

    const gradeRows = submissions.flatMap((s) =>
      Object.values(s.practicalGrades || {}).map((g) => ({
        submission_id: s.id,
        question_id: g.questionId,
        criteria_marks: g.criteriaMarks,
        marks_awarded: g.marksAwarded,
        max_marks: g.maxMarks,
        feedback: g.feedback ?? null,
        graded_at: g.gradedAt,
      }))
    );
    if (gradeRows.length > 0) {
      const { error: gradeErr } = await client
        .from('practical_grades')
        .upsert(gradeRows, { onConflict: 'submission_id,question_id' });
      if (gradeErr) throw new Error(`Failed importing practical grades: ${gradeErr.message}`);
    }

    const interventionRows = submissions.flatMap((s) =>
      (s.interventions || []).map((iv) => ({
        id: iv.id,
        exam_id: s.examId,
        submission_id: s.id,
        intervention_type: iv.type,
        actor: iv.actor,
        instructor_id: iv.instructorId ?? null,
        reason: iv.reason,
        additional_minutes: iv.additionalMinutes ?? null,
        previous_deadline: iv.previousDeadline ?? null,
        new_deadline: iv.newDeadline ?? null,
        created_at: iv.timestamp,
      }))
    );
    if (interventionRows.length > 0) {
      const { error: ivErr } = await client
        .from('session_interventions')
        .upsert(interventionRows, { onConflict: 'id' });
      if (ivErr) throw new Error(`Failed importing session interventions: ${ivErr.message}`);
    }

    const noteRows = submissions.flatMap((s) =>
      (s.instructorNotes || []).map((note) => ({
        id: note.id,
        submission_id: s.id,
        note_text: note.text,
        instructor_id: note.instructorId ?? null,
        created_at: note.createdAt,
      }))
    );
    if (noteRows.length > 0) {
      const { error: noteErr } = await client
        .from('instructor_session_notes')
        .upsert(noteRows, { onConflict: 'id' });
      if (noteErr) throw new Error(`Failed importing session notes: ${noteErr.message}`);
    }
  }

  const validSubmissionIds = new Set(submissions.map((s) => s.id));
  const validEventRows = events
    .filter((ev) => knownExamIds.has(ev.examId))
    .map((ev) => ({
      id: ev.id,
      exam_id: ev.examId,
      submission_id: ev.submissionId && validSubmissionIds.has(ev.submissionId) ? ev.submissionId : null,
      session_id: ev.sessionId ?? null,
      student_reference: ev.studentReference ?? null,
      event_type: ev.type,
      actor: ev.actor,
      counted_as_violation: Boolean(ev.countedAsViolation),
      metadata: ev.metadata ?? null,
      created_at: ev.timestamp,
    }));

  if (validEventRows.length > 0) {
    const { error: evErr } = await client
      .from('examination_session_events')
      .upsert(validEventRows, { onConflict: 'id' });
    if (evErr) throw new Error(`Failed importing session events: ${evErr.message}`);
  }

  const { count: importedSubCount, error: countErr } = await client
    .from('examination_submissions')
    .select('id', { count: 'exact', head: true })
    .in('id', submissions.map((s) => s.id));

  if (countErr) {
    throw new Error(`Post-import verification query failed: ${countErr.message}`);
  }
  if (submissions.length > 0 && (importedSubCount ?? 0) < submissions.length) {
    throw new Error(
      `Post-import count mismatch: expected >= ${submissions.length} submissions, found ${importedSubCount ?? 0}.`
    );
  }

  return summary;
}

if (require.main === module || process.argv[1]?.endsWith('import-local-json-to-supabase.ts')) {
  const apply = process.argv.includes('--apply');
  runLocalJsonImport({ apply })
    .then((summary) => {
      console.log(`\nLocal JSON -> Supabase Migration (${apply ? 'APPLY MODE' : 'DRY-RUN MODE'})`);
      console.log(`Backup created: ${summary.backupDir}`);
      console.log(`Backed up files: ${summary.filesBackedUp.join(', ') || 'none'}`);
      console.log(`- Exams in .data/: ${summary.examsCount} (${summary.customExamsCount} custom)`);
      console.log(`- Submissions in .data/: ${summary.submissionsCount}`);
      console.log(`- Hashed credentials ready: ${summary.hashedCredentialsCount}`);
      console.log(`- Missing hashed credentials: ${summary.missingCredentialHashCount}`);
      console.log(`- Student answers: ${summary.answersCount}`);
      console.log(`- Practical grades: ${summary.practicalGradesCount}`);
      console.log(`- Interventions: ${summary.interventionsCount}`);
      console.log(`- Instructor notes: ${summary.notesCount}`);
      console.log(`- Session events: ${summary.eventsCount}`);
      console.log(
        `- Integrity check: ${summary.orphanSubmissionExamIds.length} orphan examIds, ${summary.unknownQuestionIds.length} unknown questionIds\n`
      );
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Import failed: ${message}`);
      process.exit(1);
    });
}
