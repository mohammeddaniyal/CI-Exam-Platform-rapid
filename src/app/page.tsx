import Link from 'next/link';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { BookOpen, GraduationCap, ArrowRight, ShieldCheck, FileCheck, Layers, KeyRound, CheckCircle2 } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#FAFAFA]">
      {/* Top Header */}
      <header className="border-b border-gray-200 bg-white sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <CodeImpactLogo size="md" />
          <nav className="flex items-center gap-2 sm:gap-3">
            <Link href="/check-result">
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-gray-700 hover:text-[#FF5800]">
                <FileCheck className="w-3.5 h-3.5 text-[#FF5800]" />
                <span className="hidden sm:inline">Check Examination</span> Result
              </Button>
            </Link>
            <Link href="/instructor/exams">
              <Button variant="outline" size="sm" className="text-xs">
                Instructor Workspace
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-6xl mx-auto px-6 py-12 flex flex-col justify-center">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-50 border border-orange-200 text-[#FF5800] text-xs font-semibold uppercase tracking-wider mb-4">
            Curriculum Assessment Engine
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#05192F] tracking-tight mb-4">
            Precision Frontend Examination Platform
          </h1>
          <p className="text-base text-gray-600 leading-relaxed">
            Lightweight, curriculum-backed examinations for students learning HTML &amp; CSS. Focuses on practical code understanding, mistake identification, and verified technical assessment.
          </p>
        </div>

        {/* Action Gateways - 3 Core Columns */}
        <div className="grid md:grid-cols-3 gap-6 mb-16">
          {/* 1. Student Examination Gateway */}
          <Card className="hover:border-[#FF5800] hover:shadow-md transition-all flex flex-col justify-between border-gray-200">
            <CardHeader className="pb-3">
              <div className="w-10 h-10 rounded-lg bg-orange-100 text-[#FF5800] flex items-center justify-center mb-2">
                <GraduationCap className="w-5 h-5" />
              </div>
              <CardTitle className="text-lg text-[#05192F]">Student Examination</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Take an active examination. Anonymous credential generation generates your Student Reference Number and Private Access Code.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <Link href="/exam/exam-html-css-foundations">
                <Button className="w-full gap-2 bg-[#FF5800] hover:bg-[#e04d00] text-white text-xs font-semibold shadow-xs">
                  Start Examination <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* 2. Result Access Portal Gateway */}
          <Card className="hover:border-[#005075] hover:shadow-md transition-all flex flex-col justify-between border-slate-200 bg-linear-to-b from-white to-slate-50/50">
            <CardHeader className="pb-3">
              <div className="w-10 h-10 rounded-lg bg-[#005075]/10 text-[#005075] flex items-center justify-center mb-2">
                <KeyRound className="w-5 h-5" />
              </div>
              <CardTitle className="text-lg text-[#05192F]">Check Exam Result</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                View your official scorecard and verified performance report using your Student Reference Number and Private Access Code.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <Link href="/check-result">
                <Button variant="outline" className="w-full gap-2 border-[#005075] text-[#005075] hover:bg-[#005075]/10 text-xs font-semibold">
                  Access Result Portal <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* 3. Instructor Workspace Gateway */}
          <Card className="hover:border-[#05192F] hover:shadow-md transition-all flex flex-col justify-between border-gray-200">
            <CardHeader className="pb-3">
              <div className="w-10 h-10 rounded-lg bg-[#05192F]/10 text-[#05192F] flex items-center justify-center mb-2">
                <BookOpen className="w-5 h-5" />
              </div>
              <CardTitle className="text-lg text-[#05192F]">Instructor Workspace</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Review submissions, grade practical challenges against rubrics, publish official scorecards, and audit full answer sheets.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <Link href="/instructor/submissions">
                <Button variant="outline" className="w-full gap-2 border-gray-300 text-gray-800 hover:bg-gray-100 text-xs font-semibold">
                  Instructor Submissions <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Core Principles */}
        <div className="grid sm:grid-cols-3 gap-6 pt-8 border-t border-gray-200 text-center">
          <div className="flex flex-col items-center">
            <ShieldCheck className="w-6 h-6 text-[#FF5800] mb-2" />
            <h4 className="font-semibold text-gray-900 text-sm">Curriculum Authority</h4>
            <p className="text-xs text-gray-500 mt-1">100% of questions are traced back to taught HTML &amp; CSS notes.</p>
          </div>
          <div className="flex flex-col items-center">
            <Layers className="w-6 h-6 text-[#005075] mb-2" />
            <h4 className="font-semibold text-gray-900 text-sm">7 Assessment Formats</h4>
            <p className="text-xs text-gray-500 mt-1">MCQ, output prediction, code completion, matching, and practical challenges.</p>
          </div>
          <div className="flex flex-col items-center">
            <CheckCircle2 className="w-6 h-6 text-[#05192F] mb-2" />
            <h4 className="font-semibold text-gray-900 text-sm">Deterministic Evaluation</h4>
            <p className="text-xs text-gray-500 mt-1">Objective auto-grading + manual practical rubrics with diagnostic topic insights.</p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white py-6 text-center text-xs text-gray-500">
        Code Impact &copy; 2026. All rights reserved.
      </footer>
    </div>
  );
}
