import Link from 'next/link';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { PlusCircle, FileText, CheckSquare, ArrowLeft } from 'lucide-react';

export default function InstructorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      {/* Instructor Header */}
      <header className="border-b border-gray-200 bg-white sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/">
              <CodeImpactLogo size="md" />
            </Link>
            <span className="hidden sm:inline-block px-2.5 py-0.5 rounded text-xs font-semibold bg-gray-100 text-gray-700">
              Instructor Portal
            </span>
          </div>

          <nav className="flex items-center gap-3">
            <Link href="/instructor/exams">
              <Button variant="ghost" size="sm" className="gap-2">
                <FileText className="w-4 h-4" /> Examinations
              </Button>
            </Link>
            <Link href="/instructor/submissions">
              <Button variant="ghost" size="sm" className="gap-2">
                <CheckSquare className="w-4 h-4" /> Submissions &amp; Grading
              </Button>
            </Link>
            <Link href="/instructor/exams/new">
              <Button size="sm" className="gap-1.5">
                <PlusCircle className="w-4 h-4" /> Create Examination
              </Button>
            </Link>
            <Link href="/">
              <Button variant="outline" size="sm" className="gap-1 text-xs">
                <ArrowLeft className="w-3.5 h-3.5" /> Home
              </Button>
            </Link>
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
