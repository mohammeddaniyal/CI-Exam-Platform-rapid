import Link from 'next/link';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileCheck,
  KeyRound,
  Link2,
  ShieldCheck,
} from 'lucide-react';

export default function HomePage() {
  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#FAFAFA]">
      {/* Top Institutional Header */}
      <header className="bg-[#0A1A2B] border-b border-[#18314E] text-white sticky top-0 z-30 shadow-xs">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CodeImpactLogo size="md" theme="dark" />
            <span className="hidden sm:inline-block text-xs font-semibold tracking-wide text-slate-200 bg-white/10 border border-white/15 px-2.5 py-0.5 rounded">
              Code Impact Academy
            </span>
          </div>
          <nav className="flex items-center gap-2 sm:gap-3">
            <Link href="/check-result">
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-slate-100 hover:text-white hover:bg-white/10">
                <FileCheck className="w-3.5 h-3.5 text-[#FF5800]" />
                <span>Check Result</span>
              </Button>
            </Link>
            <Link href="/instructor/sessions" prefetch={false}>
              <Button size="sm" className="text-xs bg-[#FF5800] hover:bg-[#e04d00] text-white font-semibold">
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
            Invitation-Based Examination Portal
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#05192F] tracking-tight mb-4">
            Assessments. Learning. Progress.
          </h1>
          <p className="text-base text-gray-600 leading-relaxed">
            A secure examination platform for Code Impact Academy students.
          </p>
        </div>

        {/* Portal Gateways (Invitation Guidance, Result Verification, Protected Instructor Workspace) */}
        <div className="grid md:grid-cols-3 gap-6 mb-16">
          {/* 1. Student Invitation Guidance */}
          <Card className="border-orange-200 bg-white flex flex-col justify-between shadow-xs">
            <CardHeader className="pb-3">
              <div className="w-10 h-10 rounded-lg bg-orange-100 text-[#FF5800] flex items-center justify-center mb-2">
                <Link2 className="w-5 h-5" />
              </div>
              <CardTitle className="text-lg text-[#05192F]">
                Have an examination invitation?
              </CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Examinations are accessed exclusively through a private invitation link and session access code shared by your instructor.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="p-3 rounded-lg bg-orange-50/70 border border-orange-100 text-xs text-gray-700 space-y-1">
                <p className="font-semibold text-[#05192F]">To begin your examination:</p>
                <p>Open your instructor-generated invitation link, verify the session access code, and enter your full name and enrollment number.</p>
              </div>
            </CardContent>
          </Card>

          {/* 2. Result Access Portal Gateway (Unchanged Workflow) */}
          <Card className="hover:border-[#005075] hover:shadow-md transition-all flex flex-col justify-between border-slate-200 bg-linear-to-b from-white to-slate-50/50">
            <CardHeader className="pb-3">
              <div className="w-10 h-10 rounded-lg bg-[#005075]/10 text-[#005075] flex items-center justify-center mb-2">
                <KeyRound className="w-5 h-5" />
              </div>
              <CardTitle className="text-lg text-[#05192F]">Check Your Result</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Access your published examination scorecard and diagnostic feedback using your Student Reference Number and Private Result Access Code.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <Link href="/check-result">
                <Button variant="outline" className="w-full gap-2 border-[#005075] text-[#005075] hover:bg-[#005075]/10 text-xs font-semibold">
                  Check Result <ArrowRight className="w-3.5 h-3.5" />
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
                Sign in to create examination sessions, generate student invitation links, grade responses, and publish results.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <Link href="/instructor/sessions" prefetch={false}>
                <Button variant="outline" className="w-full gap-2 border-gray-300 text-gray-800 hover:bg-gray-100 text-xs font-semibold">
                  Instructor Workspace <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Institutional Guarantees */}
        <div className="grid sm:grid-cols-3 gap-6 pt-8 border-t border-gray-200 text-center">
          <div className="flex flex-col items-center">
            <ShieldCheck className="w-6 h-6 text-[#FF5800] mb-2" />
            <h4 className="font-semibold text-gray-900 text-sm">Controlled Session Access</h4>
            <p className="text-xs text-gray-500 mt-1">Assessments open strictly through instructor-issued invitation links and session access codes.</p>
          </div>
          <div className="flex flex-col items-center">
            <KeyRound className="w-6 h-6 text-[#005075] mb-2" />
            <h4 className="font-semibold text-gray-900 text-sm">Private Result Verification</h4>
            <p className="text-xs text-gray-500 mt-1">Published results remain protected behind student reference numbers and private access codes.</p>
          </div>
          <div className="flex flex-col items-center">
            <CheckCircle2 className="w-6 h-6 text-[#05192F] mb-2" />
            <h4 className="font-semibold text-gray-900 text-sm">Instructor-Reviewed Grading</h4>
            <p className="text-xs text-gray-500 mt-1">Combines objective evaluation with instructor rubric review before official publication.</p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white py-6 text-center text-xs text-gray-500">
        Code Impact Academy &copy; 2026. All rights reserved.
      </footer>
    </div>
  );
}
