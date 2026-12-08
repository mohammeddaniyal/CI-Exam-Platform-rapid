'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ShieldCheck, KeyRound, Lock, Eye, EyeOff, ArrowLeft, AlertTriangle } from 'lucide-react';

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/instructor') || raw.startsWith('/instructor/login') || raw.startsWith('//')) {
    return '/instructor/submissions';
  }
  return raw;
}

function InstructorLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get('next'));

  const [accessKey, setAccessKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessKey.trim()) {
      setErrorMsg('Please enter the Instructor Access Key.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/instructor/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessKey }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Access denied. Verify your instructor access key.');
      }

      router.push(nextPath);
      router.refresh();
    } catch (err: any) {
      setErrorMsg(err.message || 'Authentication failed.');
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="max-w-md w-full border-gray-200 shadow-lg bg-white overflow-hidden">
      <CardHeader className="bg-gradient-to-br from-[#05192F] to-[#003452] text-white p-6 space-y-2">
        <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center">
          <ShieldCheck className="w-6 h-6 text-[#FF5800]" />
        </div>
        <CardTitle className="text-xl font-extrabold text-white">
          Instructor Portal Access
        </CardTitle>
        <CardDescription className="text-slate-300 text-xs leading-relaxed">
          Authorized instructors only (Mohammed Daniyal / Sachin Sharma). Enter your personal Instructor Access Key to manage examination sessions, review submissions, grade rubrics, and publish results.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="instructor-access-key"
              className="block text-xs font-semibold text-gray-700"
            >
              Instructor Access Key
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <KeyRound className="w-4 h-4 text-gray-400" />
              </div>
              <input
                id="instructor-access-key"
                name="accessKey"
                type={showKey ? 'text' : 'password'}
                autoComplete="current-password"
                autoFocus
                required
                value={accessKey}
                onChange={(e) => setAccessKey(e.target.value)}
                placeholder="Enter instructor access key"
                className="w-full pl-9 pr-10 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#005075] focus:border-[#005075] font-mono bg-white text-gray-900"
              />
              <button
                type="button"
                aria-label={showKey ? 'Hide access key' : 'Show access key'}
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full gap-2 bg-[#FF5800] hover:bg-[#e04d00] text-white font-semibold py-2.5 shadow-sm"
          >
            <Lock className="w-4 h-4" />
            <span>{isSubmitting ? 'Verifying Access Key...' : 'Unlock Instructor Portal'}</span>
          </Button>
        </form>
      </CardContent>

      <CardFooter className="border-t border-gray-100 bg-gray-50/70 px-6 py-3 flex items-center justify-between text-xs text-gray-500">
        <span>HttpOnly Server Session</span>
        <Link href="/" className="inline-flex items-center gap-1 text-[#005075] hover:underline font-medium">
          <ArrowLeft className="w-3.5 h-3.5" /> Back Home
        </Link>
      </CardFooter>
    </Card>
  );
}

export default function InstructorLoginPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <header className="bg-[#0A1A2B] border-b border-[#18314E] text-white">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/">
            <CodeImpactLogo size="md" theme="dark" />
          </Link>
          <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-white/10 text-slate-100 border border-white/15">
            Protected Workspace
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <Suspense
          fallback={
            <div className="text-sm text-gray-500">Loading Instructor Portal verification...</div>
          }
        >
          <InstructorLoginForm />
        </Suspense>
      </main>

      <footer className="border-t border-gray-200 bg-white py-4 text-center text-xs text-gray-400">
        Code Impact &copy; {new Date().getFullYear()} &bull; Internal Assessment Platform
      </footer>
    </div>
  );
}
