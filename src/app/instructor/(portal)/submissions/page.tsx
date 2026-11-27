'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExamSubmission, Exam } from '@/types/exam';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  CheckSquare,
  Clock,
  Download,
  ExternalLink,
  Filter,
  Search,
  User,
  AlertCircle,
  FileText
} from 'lucide-react';

export default function SubmissionsListPage() {
  const router = useRouter();
  const [submissions, setSubmissions] = useState<ExamSubmission[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedExamId, setSelectedExamId] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    async function loadData() {
      try {
        const [subRes, examRes] = await Promise.all([
          fetch('/api/submissions'),
          fetch('/api/exams')
        ]);
        if (subRes.status === 401 || examRes.status === 401) {
          router.push('/instructor/login?next=%2Finstructor%2Fsubmissions');
          return;
        }
        const subData = await subRes.json();
        const examData = await examRes.json();

        if (subData.submissions) setSubmissions(subData.submissions);
        if (examData.exams) setExams(examData.exams);
      } catch (err) {
        console.error('Failed to load submissions', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, [router]);

  const examMap = new Map(exams.map(e => [e.id, e.title]));

  const filteredSubmissions = submissions.filter(sub => {
    if (selectedExamId !== 'all' && sub.examId !== selectedExamId) return false;
    if (selectedStatus === 'pending') {
      const isPending = Boolean(sub.isPendingReview || sub.evaluationStatus === 'needs_manual_review' || sub.evaluationStatus === 'pending_review');
      if (!isPending) return false;
    } else if (selectedStatus === 'under_review') {
      if (sub.evaluationStatus !== 'under_review') return false;
    } else if (selectedStatus === 'ready_to_publish') {
      if (sub.evaluationStatus !== 'ready_to_publish') return false;
    } else if (selectedStatus === 'published') {
      if (sub.evaluationStatus !== 'published') return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = sub.studentName?.toLowerCase().includes(q);
      const matchEmail = sub.studentEmail?.toLowerCase().includes(q);
      const matchRef = (sub.studentReference || sub.studentId || '').toLowerCase().includes(q);
      const matchId = sub.id?.toLowerCase().includes(q);
      const matchExam = (examMap.get(sub.examId) || '').toLowerCase().includes(q);
      return matchName || matchEmail || matchRef || matchId || matchExam;
    }

    return true;
  });

  const pendingCount = submissions.filter(s => Boolean(s.isPendingReview || s.evaluationStatus === 'needs_manual_review' || s.evaluationStatus === 'pending_review')).length;
  const publishedCount = submissions.filter(s => s.evaluationStatus === 'published').length;
  const readyCount = submissions.filter(s => s.evaluationStatus === 'ready_to_publish').length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Submissions &amp; Evaluation
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Review student examination submissions, grade practical coding tasks, and export audit reports.
          </p>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-gray-200 bg-white">
          <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">
            Total Submissions
          </div>
          <div className="text-2xl font-extrabold text-gray-900 mt-1">
            {submissions.length}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-700">
            Pending Practical Review
          </div>
          <div className="text-2xl font-extrabold text-amber-800 mt-1">
            {pendingCount}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-green-200 bg-green-50/50">
          <div className="text-xs font-semibold uppercase tracking-wider text-green-700">
            Published Results
          </div>
          <div className="text-2xl font-extrabold text-green-800 mt-1">
            {publishedCount}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-white p-3 rounded-xl border border-gray-200">
        <div className="flex items-center gap-2 flex-1 max-w-sm">
          <Search className="w-4 h-4 text-gray-400 shrink-0" />
          <input
            type="text"
            placeholder="Search candidate name, email, ID..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full text-sm outline-none bg-transparent placeholder-gray-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedExamId}
            onChange={e => setSelectedExamId(e.target.value)}
            aria-label="Filter by Examination"
            className="text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white text-gray-700 outline-none"
          >
            <option value="all">All Examinations</option>
            {exams.map(e => (
              <option key={e.id} value={e.id}>{e.title}</option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={e => setSelectedStatus(e.target.value)}
            aria-label="Filter by Status"
            className="text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white text-gray-700 outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Practical Review</option>
            <option value="under_review">Under Review</option>
            <option value="ready_to_publish">Ready to Publish</option>
            <option value="published">Published</option>
          </select>
        </div>
      </div>

      {/* Submissions Table */}
      {isLoading ? (
        <div className="p-12 text-center text-sm text-gray-500">
          Loading candidate submissions...
        </div>
      ) : filteredSubmissions.length === 0 ? (
        <Card className="text-center py-12">
          <CardContent className="space-y-3">
            <CheckSquare className="w-10 h-10 text-gray-400 mx-auto" />
            <div className="text-sm font-semibold text-gray-900">
              No examination submissions found.
            </div>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              {searchQuery || selectedExamId !== 'all' || selectedStatus !== 'all'
                ? 'Try adjusting your filters or search query.'
                : 'Share an examination link with students to begin collecting submissions.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Candidate</th>
                  <th className="py-3 px-4">Examination</th>
                  <th className="py-3 px-4">Submitted At</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredSubmissions.map(sub => {
                  const examTitle = examMap.get(sub.examId) || sub.examId;
                  const isPending = Boolean(sub.isPendingReview || sub.evaluationStatus === 'needs_manual_review');
                  const isFinalized = sub.evaluationStatus === 'finalized';

                  return (
                    <tr key={sub.id} className="hover:bg-gray-50/75 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-gray-900">{sub.studentName}</div>
                        <div className="text-xs font-mono text-[#005075] font-medium">
                          {sub.studentReference || sub.studentId || sub.id}
                        </div>
                        {sub.studentEmail && (
                          <div className="text-[11px] text-gray-400">
                            {sub.studentEmail}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-gray-700">
                        <span className="font-medium text-xs bg-gray-100 px-2 py-0.5 rounded">
                          {examTitle}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-gray-500">
                        {sub.submittedAt ? (
                          <div>
                            <div>{new Date(sub.submittedAt).toLocaleDateString()}</div>
                            <div className="text-[11px] text-gray-400">{new Date(sub.submittedAt).toLocaleTimeString()}</div>
                          </div>
                        ) : (
                          <span className="text-gray-400">In Progress</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-gray-900">
                          {sub.marksObtained ?? 0} <span className="text-xs text-gray-400 font-normal">/ {sub.totalMarks}</span>
                        </div>
                        <div className="text-xs text-blue-600 font-semibold">
                          {sub.percentage ?? 0}%
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {sub.evaluationStatus === 'published' ? (
                          <Badge variant="success">Published (v{sub.resultVersion || 1})</Badge>
                        ) : sub.evaluationStatus === 'ready_to_publish' ? (
                          <Badge variant="default" className="bg-[#005075] text-white">Ready to Publish</Badge>
                        ) : sub.evaluationStatus === 'under_review' ? (
                          <Badge variant="warning" className="bg-purple-100 text-purple-800 border-purple-200">Under Review</Badge>
                        ) : isPending ? (
                          <Badge variant="warning">Pending Practical</Badge>
                        ) : (
                          <Badge variant="default">Evaluated</Badge>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link href={`/instructor/submissions/${sub.id}`}>
                            <Button size="sm" variant={isPending ? 'primary' : 'outline'} className="gap-1 text-xs h-8">
                              {isPending ? 'Grade Practical' : 'Review Audit'}
                            </Button>
                          </Link>

                          {/* Quick PDF links */}
                          <a
                            href={`/api/reports/${sub.id}?type=instructor`}
                            download
                            title="Download Instructor Audit PDF"
                            className="p-1.5 text-gray-500 hover:text-gray-900 rounded hover:bg-gray-100 transition-colors"
                          >
                            <FileText className="w-4 h-4" />
                          </a>
                          <a
                            href={`/api/reports/${sub.id}?type=student`}
                            download
                            title="Download Student Report PDF"
                            className="p-1.5 text-gray-500 hover:text-[#FF5800] rounded hover:bg-gray-100 transition-colors"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
