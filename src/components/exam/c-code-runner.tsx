'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Play,
  Terminal,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Keyboard,
  Loader2,
} from 'lucide-react';
import {
  C_DEFAULT_TIMEOUT_MS,
  codeUsesStandardInput,
  runCProgram,
  type CExecutionResult,
} from '@/lib/sandbox/c-runner';

interface CCodeRunnerProps {
  code: string;
  questionId: string;
}

const WORKER_HARD_TIMEOUT_MS = C_DEFAULT_TIMEOUT_MS + 500;

export function CCodeRunner({ code, questionId }: CCodeRunnerProps) {
  const [stdinText, setStdinText] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<CExecutionResult | null>(null);
  const activeWorkerRef = useRef<Worker | null>(null);
  const timeoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const terminateActiveWorker = () => {
    if (timeoutTimerRef.current) {
      clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
    if (activeWorkerRef.current) {
      activeWorkerRef.current.terminate();
      activeWorkerRef.current = null;
    }
  };

  useEffect(() => {
    setResult(null);
    setIsRunning(false);
    terminateActiveWorker();
    return () => terminateActiveWorker();
  }, [questionId]);

  const handleRun = () => {
    if (isRunning) return;
    terminateActiveWorker();
    setIsRunning(true);

    if (typeof Worker === 'undefined') {
      const syncResult = runCProgram(code, stdinText, { timeoutMs: C_DEFAULT_TIMEOUT_MS });
      setResult(syncResult);
      setIsRunning(false);
      return;
    }

    const requestId = `c-run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let worker: Worker;
    try {
      worker = new Worker(new URL('../../lib/sandbox/c-sandbox.worker.ts', import.meta.url));
    } catch {
      const fallbackResult = runCProgram(code, stdinText, { timeoutMs: C_DEFAULT_TIMEOUT_MS });
      setResult(fallbackResult);
      setIsRunning(false);
      return;
    }

    activeWorkerRef.current = worker;

    timeoutTimerRef.current = setTimeout(() => {
      terminateActiveWorker();
      setResult({
        ok: false,
        exitCode: null,
        stdout: '',
        truncated: false,
        errorType: 'timeout',
        errorMessage: `Execution timed out after ${WORKER_HARD_TIMEOUT_MS} ms. Check for infinite loops or missing stdin input.`,
        durationMs: WORKER_HARD_TIMEOUT_MS,
      });
      setIsRunning(false);
    }, WORKER_HARD_TIMEOUT_MS);

    worker.onmessage = (event: MessageEvent<{ requestId: string; result: CExecutionResult }>) => {
      if (event.data?.requestId !== requestId) return;
      terminateActiveWorker();
      setResult(event.data.result);
      setIsRunning(false);
    };

    worker.onerror = (err) => {
      terminateActiveWorker();
      setResult({
        ok: false,
        exitCode: null,
        stdout: '',
        truncated: false,
        errorType: 'runtime',
        errorMessage: err.message || 'Sandbox execution failed cleanly.',
        durationMs: 0,
      });
      setIsRunning(false);
    };

    worker.postMessage({
      requestId,
      code,
      stdin: stdinText,
      timeoutMs: C_DEFAULT_TIMEOUT_MS,
    });
  };

  const expectsInput = codeUsesStandardInput(code);

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
          <Terminal className="w-4 h-4 text-[#005075]" />
          <span>Isolated C Execution Console</span>
          <span className="text-[11px] font-normal text-slate-500 hidden sm:inline">
            (Browser Worker Sandbox &bull; Manual Grading)
          </span>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={handleRun}
          disabled={isRunning}
          className="gap-1.5 text-xs h-8 bg-[#05192F] hover:bg-[#0b2a4a] text-white"
        >
          {isRunning ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Running...
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 text-[#FF5800]" /> Run Code
            </>
          )}
        </Button>
      </div>

      <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
        {/* Standard Input Panel */}
        <div className="p-3.5 space-y-2 bg-slate-50/40">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`c-stdin-${questionId}`}
              className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
            >
              <Keyboard className="w-3.5 h-3.5 text-slate-500" />
              <span>Standard Input (stdin)</span>
            </label>
            {expectsInput && (
              <span className="text-[10px] font-semibold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                Input detected (scanf)
              </span>
            )}
          </div>
          <textarea
            id={`c-stdin-${questionId}`}
            rows={4}
            spellCheck={false}
            value={stdinText}
            onChange={(e) => setStdinText(e.target.value)}
            placeholder={
              expectsInput
                ? 'Enter inputs separated by spaces or new lines (e.g.\n10\n20)'
                : 'Optional input for scanf / getchar (one value per line or space-separated)'
            }
            className="w-full p-2.5 text-xs font-mono rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#005075] resize-y"
          />
          <p className="text-[11px] text-slate-500">
            Provide all inputs your program reads via <code className="font-mono">scanf</code> before clicking <strong>Run Code</strong>.
          </p>
        </div>

        {/* Program Output Panel */}
        <div className="p-3.5 space-y-2 bg-[#071322] text-slate-100">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-200">Program Output &amp; Diagnostics</span>
            {result && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400">
                  <Clock className="w-3 h-3" /> {result.durationMs}ms
                </span>
                {result.ok ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-700/60 px-2 py-0.5 rounded">
                    <CheckCircle2 className="w-3 h-3" /> Exit {result.exitCode ?? 0}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-rose-950/90 text-rose-300 border border-rose-700/60 px-2 py-0.5 rounded uppercase">
                    <AlertTriangle className="w-3 h-3" /> {result.errorType || 'Error'}
                  </span>
                )}
              </div>
            )}
          </div>

          {!result ? (
            <div className="h-24 flex items-center justify-center text-xs text-slate-400 font-mono border border-slate-800 rounded-lg bg-[#050e1a] p-3 text-center">
              Click &ldquo;Run Code&rdquo; to compile and test your C program safely.
            </div>
          ) : (
            <div className="space-y-2">
              {result.stdout && (
                <pre
                  data-testid="c-runner-stdout"
                  className="p-2.5 rounded-lg bg-[#050e1a] border border-slate-800 font-mono text-xs text-emerald-300 whitespace-pre-wrap max-h-36 overflow-y-auto"
                >
                  {result.stdout}
                </pre>
              )}

              {result.ok && !result.stdout && (
                <div className="p-2.5 rounded-lg bg-[#050e1a] border border-slate-800 font-mono text-xs text-slate-400 italic">
                  Program compiled and exited cleanly with no printed output.
                </div>
              )}

              {result.truncated && (
                <p className="text-[11px] text-amber-300">
                  Output exceeded sandbox display limit and was truncated.
                </p>
              )}

              {result.errorMessage && (
                <pre
                  data-testid="c-runner-error"
                  className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-800/70 font-mono text-[11px] text-rose-200 whitespace-pre-wrap max-h-36 overflow-y-auto"
                >
                  {result.errorMessage}
                </pre>
              )}
            </div>
          )}

          <p className="text-[10px] text-slate-400">
            Test execution verifies output locally in your browser sandbox and does not assign marks automatically.
          </p>
        </div>
      </div>
    </div>
  );
}
