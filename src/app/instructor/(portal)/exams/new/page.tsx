'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SAMPLE_QUESTIONS } from '@/data/sample-questions';
import { Question } from '@/types/question';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { InlineContent } from '@/components/content/inline-content';
import { ArrowLeft, Check, Layers, Clock, Award, HelpCircle } from 'lucide-react';
import Link from 'next/link';

export default function NewExamPage() {
  const router = useRouter();

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('Answer all questions carefully. You may navigate between questions in any order.');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [passingPercentage, setPassingPercentage] = useState(60);

  // Question selection states
  const approvedQuestions = SAMPLE_QUESTIONS.filter((q) => q.status === 'approved');
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>(
    approvedQuestions.slice(0, 8).map((q) => q.id)
  );

  // Filters
  const [domainFilter, setDomainFilter] = useState<'all' | 'html' | 'css'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filtered list
  const filteredQuestions = approvedQuestions.filter((q) => {
    if (domainFilter !== 'all' && q.domain !== domainFilter) return false;
    if (typeFilter !== 'all' && q.type !== typeFilter) return false;
    return true;
  });

  const toggleQuestion = (id: string) => {
    if (selectedQuestionIds.includes(id)) {
      setSelectedQuestionIds(selectedQuestionIds.filter((item) => item !== id));
    } else {
      setSelectedQuestionIds([...selectedQuestionIds, id]);
    }
  };

  const selectAllFiltered = () => {
    const idsToAdd = filteredQuestions.map((q) => q.id);
    const combined = Array.from(new Set([...selectedQuestionIds, ...idsToAdd]));
    setSelectedQuestionIds(combined);
  };

  const clearSelection = () => {
    setSelectedQuestionIds([]);
  };

  const totalSelectedMarks = selectedQuestionIds.reduce((sum, qId) => {
    const q = approvedQuestions.find((item) => item.id === qId);
    return sum + (q ? q.marks : 0);
  }, 0);

  const buildSectionsFromQuestions = (qIds: string[]) => {
    const qList = approvedQuestions.filter((q) => qIds.includes(q.id));

    const sec1 = qList.filter(
      (q) =>
        q.type !== 'practical' &&
        (q.id.startsWith('HTML-D00') || q.id.startsWith('HTML-D01') || q.id.startsWith('HTML-D02'))
    );
    const sec2 = qList.filter(
      (q) =>
        q.type !== 'practical' &&
        (q.id.startsWith('HTML-D03') || q.id.startsWith('HTML-D04'))
    );
    const sec3 = qList.filter(
      (q) => q.type !== 'practical' && q.id.startsWith('CSS-D05')
    );
    const sec4 = qList.filter(
      (q) =>
        q.type !== 'practical' &&
        (q.id.startsWith('CSS-D06') || q.id.startsWith('CSS-D07'))
    );
    const sec5 = qList.filter(
      (q) =>
        q.type !== 'practical' &&
        (q.id.startsWith('CSS-D08') || q.id.startsWith('CSS-D09') || q.id.startsWith('CSS-D12'))
    );
    const sec6 = qList.filter(
      (q) =>
        q.type !== 'practical' &&
        (q.id.startsWith('CSS-D10') ||
          q.id.startsWith('CSS-D11') ||
          q.id.startsWith('CSS-D13') ||
          q.id.startsWith('CSS-D14') ||
          q.id.startsWith('CSS-D15'))
    );
    const sec7 = qList.filter((q) => q.type === 'practical');

    const result: Array<{
      id: string;
      title: string;
      description?: string;
      instructions?: string;
      questionIds: string[];
      order: number;
      marks?: number;
    }> = [];
    let order = 1;

    if (sec1.length > 0) {
      result.push({
        id: 'sec-1',
        title: 'Section 1: HTML Fundamentals',
        description: 'Document structure, headings, lists, links, and media.',
        instructions: 'Answer all single-choice and multi-select questions.',
        questionIds: sec1.map((q) => q.id),
        order: order++,
        marks: sec1.reduce((sum, q) => sum + q.marks, 0),
      });
    }
    if (sec2.length > 0) {
      result.push({
        id: 'sec-2',
        title: 'Section 2: HTML Semantics & Forms',
        description: 'Semantic landmarks and form input binding.',
        instructions: 'Inspect the code snippets and identify binding and semantic roles.',
        questionIds: sec2.map((q) => q.id),
        order: order++,
        marks: sec2.reduce((sum, q) => sum + q.marks, 0),
      });
    }
    if (sec3.length > 0) {
      result.push({
        id: 'sec-3',
        title: 'Section 3: CSS Foundations & Selectors',
        description: 'CSS syntax, selectors, and core styling rules.',
        instructions: 'Choose the most accurate selector rules.',
        questionIds: sec3.map((q) => q.id),
        order: order++,
        marks: sec3.reduce((sum, q) => sum + q.marks, 0),
      });
    }
    if (sec4.length > 0) {
      result.push({
        id: 'sec-4',
        title: 'Section 4: Box Model & Display Mechanics',
        description: 'Box model sizing, margin, padding, border-radius, and display types.',
        instructions: 'Analyze visual outcomes and box calculations.',
        questionIds: sec4.map((q) => q.id),
        order: order++,
        marks: sec4.reduce((sum, q) => sum + q.marks, 0),
      });
    }
    if (sec5.length > 0) {
      result.push({
        id: 'sec-5',
        title: 'Section 5: CSS Layout Systems (Flex & Grid)',
        description: 'Flexbox main/cross axes and Grid layout structures.',
        instructions: 'Determine main vs cross axis behavior and computed styles.',
        questionIds: sec5.map((q) => q.id),
        order: order++,
        marks: sec5.reduce((sum, q) => sum + q.marks, 0),
      });
    }
    if (sec6.length > 0) {
      result.push({
        id: 'sec-6',
        title: 'Section 6: Positioning, Pseudo-Classes & Modern Features',
        description: 'Position offsets, pseudo-classes, and CSS custom properties.',
        instructions: 'Evaluate syntax rules and browser rendering behavior.',
        questionIds: sec6.map((q) => q.id),
        order: order++,
        marks: sec6.reduce((sum, q) => sum + q.marks, 0),
      });
    }
    if (sec7.length > 0) {
      result.push({
        id: 'sec-7',
        title: 'Section 7: Practical Coding Challenges',
        description: 'Implementation challenges with dual code editors and live preview.',
        instructions: 'Write clean semantic HTML and CSS. Use the live sandboxed preview to verify your work.',
        questionIds: sec7.map((q) => q.id),
        order: order++,
        marks: sec7.reduce((sum, q) => sum + q.marks, 0),
      });
    }

    const assigned = new Set(result.flatMap((s) => s.questionIds));
    const remaining = qList.filter((q) => !assigned.has(q.id));
    if (remaining.length > 0) {
      result.push({
        id: `sec-${order}`,
        title: `Section ${order}: Additional Questions`,
        questionIds: remaining.map((q) => q.id),
        order: order++,
        marks: remaining.reduce((sum, q) => sum + q.marks, 0),
      });
    }

    return result;
  };

  const handleSubmit = async (publishImmediately: boolean) => {
    if (!title.trim()) {
      setError('Examination title is required.');
      return;
    }
    if (selectedQuestionIds.length === 0) {
      setError('Please select at least one question for the examination.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const dynamicSections = buildSectionsFromQuestions(selectedQuestionIds);

      const res = await fetch('/api/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          instructions: instructions.trim(),
          durationMinutes: Number(durationMinutes),
          passingPercentage: Number(passingPercentage),
          sections: dynamicSections,
          questionIds: selectedQuestionIds,
          status: publishImmediately ? 'published' : 'draft',
        }),
      });

      if (res.status === 401) {
        router.push('/instructor/login?next=%2Finstructor%2Fexams%2Fnew');
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create examination.');
      }

      router.push('/instructor/exams');
    } catch (err: any) {
      setError(err.message || 'Error creating examination');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Back button */}
      <div>
        <Link href="/instructor/exams">
          <Button variant="ghost" size="sm" className="gap-1.5 text-gray-500">
            <ArrowLeft className="w-4 h-4" /> Back to Examinations
          </Button>
        </Link>
      </div>

      <div className="pb-4 border-b border-gray-200">
        <h1 className="text-2xl font-bold text-gray-900">Create New Examination</h1>
        <p className="text-sm text-gray-500 mt-1">
          Configure examination parameters and select verified questions from the curriculum.
        </p>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {error}
        </div>
      )}

      {/* Step 1: Examination Parameters */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">1. Examination Details</CardTitle>
          <CardDescription>Define title, duration, and instructions displayed to students.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            label="Examination Title *"
            placeholder="e.g. Frontend HTML & CSS Mid-Term Assessment"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Duration (minutes) *"
              type="number"
              min={5}
              max={180}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
            />
            <Input
              label="Passing Threshold (%)"
              type="number"
              min={10}
              max={100}
              value={passingPercentage}
              onChange={(e) => setPassingPercentage(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description (Optional)
            </label>
            <textarea
              className="w-full px-3.5 py-2 text-sm bg-white border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              rows={2}
              placeholder="Brief overview of topics covered in this examination."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Student Instructions
            </label>
            <textarea
              className="w-full px-3.5 py-2 text-sm bg-white border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Step 2: Question Selector */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base">2. Select Questions from Approved Bank</CardTitle>
            <CardDescription>
              Only approved, curriculum-traced questions are assessable.
            </CardDescription>
          </div>
          <div className="flex items-center gap-3 bg-blue-50 px-4 py-2 rounded-lg border border-blue-200">
            <div className="text-center">
              <span className="block text-xs text-blue-700 font-medium">Selected</span>
              <span className="text-base font-bold text-blue-900">{selectedQuestionIds.length}</span>
            </div>
            <div className="h-6 w-px bg-blue-200" />
            <div className="text-center">
              <span className="block text-xs text-blue-700 font-medium">Total Marks</span>
              <span className="text-base font-bold text-blue-900">{totalSelectedMarks} pts</span>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-gray-50 rounded-lg text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-gray-500 uppercase">Domain:</span>
              {(['all', 'html', 'css'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDomainFilter(d)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                    domainFilter === d
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {d.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={selectAllFiltered}>
                Select Filtered
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={clearSelection}>
                Clear
              </Button>
            </div>
          </div>

          {/* Question List */}
          <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
            {filteredQuestions.map((q) => {
              const isSelected = selectedQuestionIds.includes(q.id);
              return (
                <div
                  key={q.id}
                  onClick={() => toggleQuestion(q.id)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 select-none ${
                    isSelected
                      ? 'border-blue-500 bg-blue-50/40 shadow-sm'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <div
                    className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-gray-300 bg-white'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-bold text-gray-700">{q.id}</span>
                      <Badge variant="outline" className="uppercase text-[10px]">
                        {q.domain}
                      </Badge>
                      <Badge variant="default" className="text-[10px]">
                        {q.type}
                      </Badge>
                      <span className="text-xs text-gray-500">
                        {q.source.file} &bull; {q.topic}
                      </span>
                      <span className="ml-auto font-bold text-xs text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                        {q.marks} {q.marks === 1 ? 'mark' : 'marks'}
                      </span>
                    </div>

                    <div className="text-sm font-medium text-gray-900 leading-snug line-clamp-2">
                      <InlineContent text={q.statement.replace(/```[a-z]*\n[\s\S]*?```/g, '[Code Snippet]')} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Submission Buttons */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
        <Link href="/instructor/exams">
          <Button variant="outline" type="button" disabled={isSubmitting}>
            Cancel
          </Button>
        </Link>
        <Button
          type="button"
          variant="secondary"
          disabled={isSubmitting}
          onClick={() => handleSubmit(false)}
        >
          Save as Draft
        </Button>
        <Button
          type="button"
          disabled={isSubmitting}
          onClick={() => handleSubmit(true)}
          className="gap-2"
        >
          Publish &amp; Generate Link
        </Button>
      </div>
    </div>
  );
}
