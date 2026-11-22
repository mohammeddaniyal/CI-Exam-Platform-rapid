'use client';

import React, { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { StudentExamSession } from '@/types/exam';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Clock, Award, BookOpen, AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';

export default function StudentExamLandingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [session, setSession] = useState<StudentExamSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Student form fields
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    async function loadExam() {
      try {
        const res = await fetch(`/api/exams/${id}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load examination.');
        }
        setSession(data.session);
      } catch (err: any) {
        setError(err.message || 'Error loading examination.');
      } finally {
        setIsLoading(false);
      }
    }
    loadExam();
  }, [id]);

  const handleStartExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setError('Student name is required to begin the examination.');
      return;
    }

    setIsStarting(true);
    setError(null);

    try {
      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examId: id,
          studentName: studentName.trim(),
          studentEmail: studentEmail.trim() || undefined,
          studentId: studentId.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to initialize examination session.');
      }

      const submissionId = data.submission.id;
      // Navigate to examination taker
      router.push(`/exam/${id}/take?sub=${submissionId}`);
    } catch (err: any) {
      setError(err.message || 'Could not start examination.');
      setIsStarting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-gray-500 text-sm">
        Loading examination details...
      </div>
    );
  }

  if (error && !session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center py-8">
          <CardContent className="space-y-4">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
            <h2 className="text-xl font-bold text-gray-900">Examination Unavailable</h2>
            <p className="text-sm text-gray-600">{error}</p>
            <div className="pt-2">
              <Button onClick={() => window.location.reload()} variant="outline" size="sm">
                Try Again
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!session) return null;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      {/* Top Simple Brand Bar */}
      <header className="border-b border-gray-200 bg-white py-4 px-6">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <CodeImpactLogo size="md" />
          <span className="text-xs font-semibold uppercase tracking-wider text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
            Official Examination
          </span>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-10 flex flex-col justify-center">
        <Card className="border-gray-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-gray-50/70 border-b border-gray-200 p-6 sm:p-8">
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
                {session.title}
              </h1>
              {session.description && (
                <p className="text-sm text-gray-600 leading-relaxed">
                  {session.description}
                </p>
              )}
            </div>

            {/* Exam Quick Specs */}
            <div className="grid grid-cols-3 gap-3 pt-5 mt-4 border-t border-gray-200/80 text-center">
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="flex items-center justify-center gap-1.5 text-xs text-gray-500 mb-0.5">
                  <Clock className="w-4 h-4 text-blue-600" /> Duration
                </div>
                <span className="text-base font-bold text-gray-900">{session.durationMinutes} mins</span>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="flex items-center justify-center gap-1.5 text-xs text-gray-500 mb-0.5">
                  <BookOpen className="w-4 h-4 text-blue-600" /> Questions
                </div>
                <span className="text-base font-bold text-gray-900">{session.questions.length}</span>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="flex items-center justify-center gap-1.5 text-xs text-gray-500 mb-0.5">
                  <Award className="w-4 h-4 text-blue-600" /> Total Marks
                </div>
                <span className="text-base font-bold text-gray-900">{session.totalMarks} pts</span>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-6 sm:p-8 space-y-6">
            {/* Instructions */}
            <div className="rounded-lg bg-blue-50/50 border border-blue-100 p-4 text-xs text-blue-950 space-y-1.5">
              <h4 className="font-bold flex items-center gap-1.5 text-blue-900">
                <ShieldCheck className="w-4 h-4 text-blue-600" /> Examination Instructions
              </h4>
              <p className="text-blue-900/80 leading-relaxed">
                {session.instructions}
              </p>
              <ul className="list-disc list-inside text-blue-800/80 space-y-0.5 pt-1">
                <li>Your countdown timer begins immediately upon clicking &quot;Start Examination&quot;.</li>
                <li>Answers are automatically saved as you write and select options.</li>
                <li>You can mark questions for review and navigate freely.</li>
              </ul>
            </div>

            {/* Sections Overview */}
            {session.sections && session.sections.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Examination Sections ({session.sections.length})
                </h4>
                <div className="grid gap-2">
                  {session.sections.map((sec) => (
                    <div
                      key={sec.id}
                      className="p-3 rounded-lg border border-gray-200 bg-gray-50/60 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-gray-800">{sec.title}</span>
                        {sec.description && (
                          <p className="text-[11px] text-gray-500 mt-0.5">{sec.description}</p>
                        )}
                      </div>
                      <span className="font-semibold text-blue-700 shrink-0 ml-3 bg-white px-2 py-1 rounded border border-gray-200">
                        {sec.questionIds.length} {sec.questionIds.length === 1 ? 'Q' : 'Qs'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
                {error}
              </div>
            )}

            {/* Candidate Details Form */}
            <form onSubmit={handleStartExam} className="space-y-4">
              <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider text-xs">
                Candidate Information
              </h3>

              <Input
                label="Full Name *"
                placeholder="Enter your first and last name"
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
              />

              <div className="grid sm:grid-cols-2 gap-4">
                <Input
                  label="Email Address (Optional)"
                  type="email"
                  placeholder="e.g. name@example.com"
                  value={studentEmail}
                  onChange={(e) => setStudentEmail(e.target.value)}
                />
                <Input
                  label="Student ID (Optional)"
                  placeholder="e.g. CI-2026-042"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                />
              </div>

              <div className="pt-2">
                <Button type="submit" size="lg" className="w-full gap-2 text-base" isLoading={isStarting}>
                  Start Examination <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </main>

      <footer className="border-t border-gray-200 bg-white py-4 text-center text-xs text-gray-400">
        Code Impact &copy; 2026. Secure Assessment Environment.
      </footer>
    </div>
  );
}
