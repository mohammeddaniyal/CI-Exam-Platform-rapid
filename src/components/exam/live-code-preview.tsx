'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Play } from 'lucide-react';
import { buildPreviewDocument } from '@/lib/preview/build-preview-document';

interface LiveCodePreviewProps {
  html: string;
  css: string;
  previewKey?: string | number;
  refreshTrigger?: number;
  title?: string;
  headerLabel?: string;
  emptyHtmlMessage?: string;
  heightClassName?: string;
  debounceMs?: number;
  className?: string;
}

/**
 * Isolated sandboxed preview iframe for student HTML & CSS submissions.
 *
 * Security & Reliability invariants:
 * - Always renders a complete `<!DOCTYPE html>` `srcDoc` synchronously on mount
 *   (never starts as `""`, avoiding Chromium `about:srcdoc` empty-frame mount races).
 * - Strictly enforces `sandbox="allow-scripts"` without `allow-same-origin` so
 *   student HTML/CSS executes in an isolated opaque origin.
 * - Remounts cleanly when `refreshTrigger` or `previewKey` changes so manual
 *   Refresh Preview always updates even if the generated document is identical.
 */
export function LiveCodePreview({
  html,
  css,
  previewKey = 'default',
  refreshTrigger = 0,
  title = 'Code Preview',
  headerLabel = 'Browser Preview (Isolated Sandbox)',
  emptyHtmlMessage,
  heightClassName = 'h-64',
  debounceMs = 150,
  className = '',
}: LiveCodePreviewProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [debouncedCode, setDebouncedCode] = useState<{ html: string; css: string }>({ html, css });
  const [runtimeNotice, setRuntimeNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  // Immediately flush latest HTML & CSS on question switch or manual refresh trigger
  useEffect(() => {
    setDebouncedCode({ html, css });
    setRuntimeNotice(null);
    // Intentionally sync on explicit refreshTrigger / previewKey reset
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey, refreshTrigger]);

  // Debounce live typing updates cleanly without dropping edits across HTML/CSS tab switches
  useEffect(() => {
    if (debounceMs <= 0) {
      setDebouncedCode({ html, css });
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedCode({ html, css });
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [html, css, debounceMs]);

  const previewResult = useMemo(
    () => buildPreviewDocument(debouncedCode.html, debouncedCode.css, { emptyHtmlMessage }),
    [debouncedCode.html, debouncedCode.css, emptyHtmlMessage]
  );

  // Listen strictly to messages originating from our sandboxed preview iframe
  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = event.data;
      if (!data || typeof data !== 'object' || data.source !== 'code-impact-preview') {
        return;
      }

      if (data.type === 'runtime-error') {
        setRuntimeNotice({
          kind: 'error',
          text: typeof data.message === 'string' ? data.message : 'Preview encountered an error.',
        });
      } else if (data.type === 'link-click') {
        const href = typeof data.href === 'string' ? data.href : '';
        setRuntimeNotice({
          kind: 'info',
          text: `Link verified in preview: href="${href}"`,
        });
      } else if (data.type === 'form-submit') {
        setRuntimeNotice({
          kind: 'info',
          text: 'Form submit verified cleanly inside sandboxed preview.',
        });
      }
    }

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Ensure iframe DOM property stays synchronized cleanly across React commits
  useEffect(() => {
    if (iframeRef.current && iframeRef.current.srcdoc !== previewResult.srcDoc) {
      iframeRef.current.srcdoc = previewResult.srcDoc;
    }
  }, [previewResult.srcDoc, refreshTrigger, previewKey]);

  return (
    <div className={`flex flex-col border border-gray-300 rounded-xl overflow-hidden bg-white ${className}`}>
      <div className="px-3 py-1.5 bg-gray-100 text-[11px] font-mono text-gray-600 flex items-center justify-between border-b border-gray-200">
        <span>{headerLabel}</span>
        <Play className="w-3 h-3 text-green-600" />
      </div>

      {previewResult.warnings.length > 0 && (
        <div
          role="status"
          className="px-3 py-2 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900 space-y-0.5"
        >
          <div className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Preview Syntax Notice</span>
          </div>
          {previewResult.warnings.map((w, idx) => (
            <div key={idx} className="pl-5 text-amber-800">
              {w}
            </div>
          ))}
        </div>
      )}

      <iframe
        key={`${previewKey}-${refreshTrigger}`}
        ref={iframeRef}
        title={title}
        sandbox="allow-scripts"
        srcDoc={previewResult.srcDoc}
        className={`w-full ${heightClassName} border-none bg-white`}
      />

      {runtimeNotice && (
        <div
          role="status"
          className={`px-3 py-1.5 border-t text-[11px] flex items-center justify-between ${
            runtimeNotice.kind === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-slate-50 border-gray-200 text-slate-700'
          }`}
        >
          <span className="flex items-center gap-1.5 truncate">
            {runtimeNotice.kind === 'error' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            )}
            <span className="truncate">{runtimeNotice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setRuntimeNotice(null)}
            className="text-[10px] font-semibold underline ml-2 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
