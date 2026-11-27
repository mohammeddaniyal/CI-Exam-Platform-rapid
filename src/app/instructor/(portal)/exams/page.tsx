'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Exam } from '@/types/exam';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PlusCircle, Clock, Award, CheckCircle, Copy, ExternalLink, Globe } from 'lucide-react';

export default function InstructorExamsPage() {
  const router = useRouter();
  const [exams, setExams] = useState<Exam[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchExams = async () => {
    try {
      const res = await fetch('/api/exams');
      if (res.status === 401) {
        router.push('/instructor/login?next=%2Finstructor%2Fexams');
        return;
      }
      const data = await res.json();
      if (data.exams) {
        setExams(data.exams);
      }
    } catch (err) {
      console.error('Failed to load exams', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchExams();
  }, []);

  const handlePublish = async (id: string) => {
    try {
      const res = await fetch(`/api/exams/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'publish' }),
      });
      if (res.status === 401) {
        router.push('/instructor/login?next=%2Finstructor%2Fexams');
        return;
      }
      if (res.ok) {
        fetchExams();
      }
    } catch (err) {
      console.error('Failed to publish', err);
    }
  };

  const copyShareLink = (id: string) => {
    const url = `${window.location.origin}/exam/${id}`;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Examinations</h1>
          <p className="text-sm text-gray-500 mt-1">
            Create, manage, and distribute technical examinations for students.
          </p>
        </div>
        <Link href="/instructor/exams/new">
          <Button className="gap-2 bg-[#FF5800] hover:bg-[#e04d00] text-white">
            <PlusCircle className="w-4 h-4" /> New Examination
          </Button>
        </Link>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="py-12 text-center text-gray-500 text-sm">
          Loading examinations...
        </div>
      )}

      {/* Empty state */}
      {!isLoading && exams.length === 0 && (
        <Card className="text-center py-12">
          <CardContent className="space-y-3">
            <Globe className="w-10 h-10 text-gray-400 mx-auto" />
            <h3 className="text-base font-semibold text-gray-900">No Examinations Created Yet</h3>
            <p className="text-sm text-gray-500 max-w-sm mx-auto">
              Select questions from the approved question bank and publish your first examination.
            </p>
            <div className="pt-2">
              <Link href="/instructor/exams/new">
                <Button size="sm">Create First Examination</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Exams Grid */}
      <div className="grid md:grid-cols-2 gap-6">
        {exams.map((exam) => (
          <Card key={exam.id} className="flex flex-col justify-between">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="text-base">{exam.title}</CardTitle>
                <Badge
                  variant={
                    exam.status === 'published'
                      ? 'success'
                      : exam.status === 'closed'
                      ? 'error'
                      : 'warning'
                  }
                >
                  {exam.status.toUpperCase()}
                </Badge>
              </div>
              <CardDescription className="line-clamp-2 mt-1">
                {exam.description || 'No description provided.'}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid grid-cols-3 gap-2 py-3 px-3.5 bg-gray-50 rounded-lg text-center text-xs">
                <div>
                  <div className="flex items-center justify-center gap-1 text-gray-500 mb-0.5">
                    <Clock className="w-3.5 h-3.5" /> Duration
                  </div>
                  <span className="font-semibold text-gray-900">{exam.durationMinutes}m</span>
                </div>
                <div>
                  <div className="flex items-center justify-center gap-1 text-gray-500 mb-0.5">
                    <Award className="w-3.5 h-3.5" /> Marks
                  </div>
                  <span className="font-semibold text-gray-900">{exam.totalMarks} pts</span>
                </div>
                <div>
                  <div className="text-gray-500 mb-0.5">Questions</div>
                  <span className="font-semibold text-gray-900">
                    {exam.sections ? exam.sections.reduce((sum, s) => sum + s.questionIds.length, 0) : (exam.questionIds?.length ?? 0)} items
                  </span>
                </div>
              </div>

              {exam.status === 'published' && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                  <span className="text-[#05192F] font-mono truncate flex-1">
                    {typeof window !== 'undefined' ? `${window.location.origin}/exam/${exam.id}` : `/exam/${exam.id}`}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-[#005075] hover:bg-slate-200"
                    onClick={() => copyShareLink(exam.id)}
                  >
                    {copiedId === exam.id ? (
                      <span className="flex items-center gap-1 text-green-700">
                        <CheckCircle className="w-3.5 h-3.5" /> Copied
                      </span>
                    ) : (
                      <span className="flex items-center gap-1">
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </span>
                    )}
                  </Button>
                </div>
              )}
            </CardContent>

            <CardFooter className="gap-2">
              {exam.status === 'draft' ? (
                <Button size="sm" onClick={() => handlePublish(exam.id)} className="w-full">
                  Publish Examination
                </Button>
              ) : (
                <div className="flex items-center gap-2 w-full">
                  <Link href={`/exam/${exam.id}`} target="_blank" className="flex-1">
                    <Button variant="outline" size="sm" className="w-full gap-1.5">
                      <ExternalLink className="w-3.5 h-3.5" /> Student View
                    </Button>
                  </Link>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => copyShareLink(exam.id)}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
}
