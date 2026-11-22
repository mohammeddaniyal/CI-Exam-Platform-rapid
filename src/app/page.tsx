import Link from 'next/link';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { BookOpen, GraduationCap, ArrowRight, ShieldCheck, FileCheck, Layers } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="flex-1 flex flex-col">
      {/* Top Header */}
      <header className="border-b border-gray-200 bg-white sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <CodeImpactLogo size="md" />
          <nav className="flex items-center gap-4">
            <Link href="/instructor/exams">
              <Button variant="outline" size="sm">
                Instructor Dashboard
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-5xl mx-auto px-6 py-12 flex flex-col justify-center">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold uppercase tracking-wider mb-4">
            Technical Assessment Tool
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 tracking-tight mb-4">
            Precision Frontend Examination Platform
          </h1>
          <p className="text-base text-gray-600 leading-relaxed">
            Lightweight, curriculum-backed examinations for students learning HTML & CSS. Focuses on practical code understanding, mistake identification, and verified technical assessment.
          </p>
        </div>

        {/* Action Gateways */}
        <div className="grid md:grid-cols-2 gap-8 mb-16">
          {/* Student Gateway */}
          <Card className="hover:border-blue-400 hover:shadow-md transition-all">
            <CardHeader className="pb-3">
              <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center mb-2">
                <GraduationCap className="w-5 h-5" />
              </div>
              <CardTitle>Student Examination</CardTitle>
              <CardDescription>
                Take an active examination. No registration or accounts required — simply enter your details and begin.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <Link href="/exam/exam-html-css-foundations">
                <Button className="w-full gap-2">
                  Take Sample Examination <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Instructor Gateway */}
          <Card className="hover:border-blue-400 hover:shadow-md transition-all">
            <CardHeader className="pb-3">
              <div className="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center mb-2">
                <BookOpen className="w-5 h-5" />
              </div>
              <CardTitle>Instructor Workspace</CardTitle>
              <CardDescription>
                Prepare examinations, select questions from the verified curriculum question bank, configure timers, and share links.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <Link href="/instructor/exams">
                <Button variant="outline" className="w-full gap-2">
                  Open Instructor Workspace <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Core Principles */}
        <div className="grid sm:grid-cols-3 gap-6 pt-8 border-t border-gray-200 text-center">
          <div className="flex flex-col items-center">
            <ShieldCheck className="w-6 h-6 text-blue-600 mb-2" />
            <h4 className="font-semibold text-gray-900 text-sm">Curriculum Authority</h4>
            <p className="text-xs text-gray-500 mt-1">100% of questions are traced back to taught HTML & CSS notes.</p>
          </div>
          <div className="flex flex-col items-center">
            <Layers className="w-6 h-6 text-blue-600 mb-2" />
            <h4 className="font-semibold text-gray-900 text-sm">7 Assessment Formats</h4>
            <p className="text-xs text-gray-500 mt-1">MCQ, output prediction, code completion, matching, and practical challenges.</p>
          </div>
          <div className="flex flex-col items-center">
            <FileCheck className="w-6 h-6 text-blue-600 mb-2" />
            <h4 className="font-semibold text-gray-900 text-sm">Deterministic Evaluation</h4>
            <p className="text-xs text-gray-500 mt-1">Precise scoring with topic-level strength and weakness diagnostics.</p>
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
