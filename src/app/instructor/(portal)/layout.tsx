import Link from 'next/link';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { InstructorSignOutButton } from '@/components/instructor/sign-out-button';
import { requireInstructorServerSession } from '@/lib/security/instructor-server';
import { PlusCircle, FileText, CheckSquare, ArrowLeft, Activity, KeyRound } from 'lucide-react';

export default async function InstructorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionInfo = await requireInstructorServerSession();

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      {/* Instructor Header */}
      <header className="bg-[#0A1A2B] border-b border-[#18314E] text-white sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Link href="/">
              <CodeImpactLogo size="md" theme="dark" />
            </Link>
            <span className="hidden md:inline-block px-2.5 py-0.5 rounded text-xs font-semibold bg-white/10 text-slate-100 border border-white/15 truncate">
              {sessionInfo.instructor ? sessionInfo.instructor.displayName : 'Instructor Portal'}
            </span>
          </div>

          <nav className="flex items-center gap-1.5 sm:gap-2">
            <Link href="/instructor/sessions">
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-slate-100 hover:text-white hover:bg-white/10">
                <KeyRound className="w-4 h-4 text-[#FF5800]" /> Sessions
              </Button>
            </Link>
            <Link href="/instructor/exams">
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-slate-100 hover:text-white hover:bg-white/10">
                <FileText className="w-4 h-4 text-sky-300" /> Examinations
              </Button>
            </Link>
            <Link href="/instructor/exams/exam-html-css-foundations/monitor">
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-slate-100 hover:text-white hover:bg-white/10">
                <Activity className="w-4 h-4 text-emerald-400" /> Live Monitor
              </Button>
            </Link>
            <Link href="/instructor/submissions">
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-slate-100 hover:text-white hover:bg-white/10">
                <CheckSquare className="w-4 h-4 text-[#FF5800]" /> Submissions &amp; Grading
              </Button>
            </Link>
            <Link href="/instructor/exams/new">
              <Button size="sm" className="gap-1.5 text-xs bg-[#FF5800] hover:bg-[#e04d00] text-white shadow-2xs">
                <PlusCircle className="w-4 h-4" /> Create Examination
              </Button>
            </Link>
            <Link href="/">
              <Button variant="ghost" size="sm" className="gap-1 text-xs text-slate-200 hover:text-white hover:bg-white/10 border border-white/15">
                <ArrowLeft className="w-3.5 h-3.5" /> Home
              </Button>
            </Link>
            <InstructorSignOutButton />
          </nav>
        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 max-w-7xl mx-auto px-6 py-8 w-full">
        {children}
      </main>
    </div>
  );
}
