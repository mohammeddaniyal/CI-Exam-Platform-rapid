import Link from 'next/link';
import { ExamRepository } from '@/lib/data/exam-repository';
import { requireInstructorServerSession } from '@/lib/security/instructor-server';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Activity, ArrowRight, Clock, KeyRound, Users } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function InstructorLiveMonitorHubPage() {
  const sessionInfo = await requireInstructorServerSession('/instructor/monitor');
  const [exams, sessions] = await Promise.all([
    ExamRepository.listExams(),
    ExamRepository.listExamSessions(
      sessionInfo.instructor ? { instructorId: sessionInfo.instructor.instructorId } : {}
    ),
  ]);

  const activeOrRecentSessions = sessions.slice(0, 12);
  const monitorableExams = exams.filter((e) => e.status === 'published' || e.status === 'closed');

  return (
    <div className="space-y-6 pb-12">
      <div className="pb-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Activity className="w-6 h-6 text-emerald-600" /> Live Examination Monitor
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Select an examination paper or batch invitation session to monitor live candidate activity (auto-refreshes every 10 seconds while open).
          </p>
        </div>
        <Link href="/instructor/sessions">
          <Button variant="outline" size="sm" className="gap-1.5 text-xs">
            <KeyRound className="w-3.5 h-3.5 text-[#FF5800]" /> Manage Sessions
          </Button>
        </Link>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-[#05192F] uppercase tracking-wider">
          Published &amp; Recent Examinations
        </h2>
        <div className="grid md:grid-cols-2 gap-4">
          {monitorableExams.map((exam) => (
            <Card key={exam.id} className="border-gray-200">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base text-[#05192F]">{exam.title}</CardTitle>
                    <CardDescription className="text-xs mt-1">
                      {exam.durationMinutes} mins &bull; {exam.totalMarks} marks &bull; Pass:{' '}
                      {Math.ceil(((exam.passingPercentage ?? 60) * exam.totalMarks) / 100)}/{exam.totalMarks}
                    </CardDescription>
                  </div>
                  <Badge variant={exam.status === 'published' ? 'success' : 'error'}>
                    {exam.status.toUpperCase()}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-0 flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-gray-400 truncate">{exam.id}</span>
                <Link href={`/instructor/exams/${exam.id}/monitor`}>
                  <Button size="sm" className="gap-1.5 text-xs bg-[#005075] hover:bg-[#003b57] text-white">
                    <Activity className="w-3.5 h-3.5" /> Open Live Monitor <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-[#05192F] uppercase tracking-wider">
          Batch Examination Sessions
        </h2>
        {activeOrRecentSessions.length === 0 ? (
          <Card className="border-gray-200">
            <CardContent className="py-8 text-center text-xs text-gray-500">
              No batch sessions found yet. Create or start a session under Instructor Sessions.
            </CardContent>
          </Card>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {activeOrRecentSessions.map((sess) => (
              <Card key={sess.id} className={sess.isDemo ? 'border-amber-300 bg-amber-50/15' : 'border-gray-200'}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-sm text-[#05192F]">
                        {sess.title || sess.examTitle}
                      </CardTitle>
                      <CardDescription className="text-xs mt-0.5">
                        {sess.examTitle} &bull; {sess.instructorName}
                      </CardDescription>
                    </div>
                    <Badge
                      variant={
                        sess.status === 'active'
                          ? 'success'
                          : sess.status === 'closed'
                          ? 'error'
                          : 'warning'
                      }
                    >
                      {sess.status.toUpperCase()}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3 text-gray-600">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-gray-400" /> {sess.durationMinutes}m
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-gray-400" /> {sess.submittedCount}/{sess.submissionCount} submitted
                    </span>
                  </div>
                  <Link href={`/instructor/exams/${sess.examId}/monitor?sessionId=${encodeURIComponent(sess.id)}`}>
                    <Button size="sm" variant="outline" className="gap-1.5 text-xs border-[#005075] text-[#005075] hover:bg-blue-50">
                      <Activity className="w-3.5 h-3.5" /> Monitor Session
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
