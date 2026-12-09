'use client';

import React, { useState, useMemo } from 'react';
import { Copy, Check, Code2, Sparkles, FileCode, AlignLeft, Maximize2, Minimize2 } from 'lucide-react';
import { CodeBlock } from './code-block';

interface CodeReviewViewerProps {
  html?: string;
  css?: string;
  js?: string;
  language?: 'html-css' | 'c';
  className?: string;
}

/**
 * Non-destructive beautifier for HTML code to assist instructors reviewing minified/single-line submissions.
 */
function beautifyHtml(raw: string): string {
  if (!raw) return '';
  // Void elements that do not require closing tags
  const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
  
  let formatted = '';
  let indentLevel = 0;
  const indentStr = '  ';

  // Normalize spaces around tags
  const tokens = raw.replace(/>\s*</g, '><').match(/(<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<\/?[a-zA-Z0-9:-]+(?:\s+[^>]*)?\/?>|[^<]+)/g) || [raw];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i].trim();
    if (!token) continue;

    if (token.startsWith('</')) {
      // Closing tag
      indentLevel = Math.max(0, indentLevel - 1);
      formatted += (formatted ? '\n' : '') + indentStr.repeat(indentLevel) + token;
    } else if (token.startsWith('<') && !token.startsWith('<!--') && !token.toUpperCase().startsWith('<!DOCTYPE')) {
      // Opening tag
      formatted += (formatted ? '\n' : '') + indentStr.repeat(indentLevel) + token;
      const tagMatch = token.match(/^<([a-zA-Z0-9:-]+)/);
      const isSelfClosing = token.endsWith('/>');
      const tagName = tagMatch ? tagMatch[1].toLowerCase() : '';
      if (!isSelfClosing && !voidTags.has(tagName)) {
        indentLevel++;
      }
    } else {
      // Text or comment
      formatted += (formatted ? '\n' : '') + indentStr.repeat(indentLevel) + token;
    }
  }

  return formatted || raw;
}

/**
 * Non-destructive beautifier for CSS code to assist instructors reviewing minified/single-line submissions.
 */
function beautifyCss(raw: string): string {
  if (!raw) return '';
  let formatted = '';
  let indentLevel = 0;
  const indentStr = '  ';

  const chars = raw.split('');
  let inString = false;
  let stringChar = '';

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];

    if ((ch === '"' || ch === "'") && (i === 0 || chars[i - 1] !== '\\')) {
      if (inString && ch === stringChar) {
        inString = false;
      } else if (!inString) {
        inString = true;
        stringChar = ch;
      }
      formatted += ch;
      continue;
    }

    if (inString) {
      formatted += ch;
      continue;
    }

    if (ch === '{') {
      formatted = formatted.trimEnd() + ' {\n';
      indentLevel++;
      formatted += indentStr.repeat(indentLevel);
    } else if (ch === '}') {
      indentLevel = Math.max(0, indentLevel - 1);
      formatted = formatted.trimEnd() + '\n' + indentStr.repeat(indentLevel) + '}\n' + indentStr.repeat(indentLevel);
    } else if (ch === ';') {
      formatted += ';\n' + indentStr.repeat(indentLevel);
    } else if (ch === '\n') {
      formatted = formatted.trimEnd() + '\n' + indentStr.repeat(indentLevel);
    } else {
      formatted += ch;
    }
  }

  return formatted.trim();
}

export function CodeReviewViewer({
  html = '',
  css = '',
  js = '',
  language = 'html-css',
  className = '',
}: CodeReviewViewerProps) {
  const isCMode = language === 'c';
  const [activeTab, setActiveTab] = useState<'html' | 'css' | 'js'>('html');
  const [isPrettified, setIsPrettified] = useState(false);
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(true);

  const activeRawCode = isCMode
    ? html
    : activeTab === 'html'
    ? html
    : activeTab === 'css'
    ? css
    : js;
  const activeFileName = isCMode
    ? 'main.c'
    : activeTab === 'html'
    ? 'index.html'
    : activeTab === 'css'
    ? 'style.css'
    : 'script.js';
  const activeLang = isCMode
    ? 'c'
    : activeTab === 'html'
    ? 'html'
    : activeTab === 'css'
    ? 'css'
    : 'javascript';

  const displayCode = useMemo(() => {
    if (isCMode || !isPrettified) return activeRawCode;
    if (activeTab === 'html') return beautifyHtml(activeRawCode);
    if (activeTab === 'css') return beautifyCss(activeRawCode);
    return activeRawCode;
  }, [activeRawCode, isCMode, isPrettified, activeTab]);

  const lines = useMemo(() => {
    return (displayCode || '').split('\n');
  }, [displayCode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayCode || activeRawCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const hasSingleLineIssue = (activeRawCode || '').trim().length > 40 && !activeRawCode.includes('\n');

  return (
    <div className={`flex flex-col rounded-xl border border-slate-700/80 bg-[#071322] shadow-sm overflow-hidden ${className}`}>
      {/* Top Header Bar with Tabs and Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#05192F] border-b border-slate-700/80 text-xs text-slate-300">
        {/* File Tabs */}
        <div className="flex items-center gap-1">
          {isCMode ? (
            <div className="px-3 py-1 rounded-md text-xs font-mono font-semibold bg-[#FF5800] text-white shadow-xs flex items-center gap-1.5">
              <FileCode className="w-3.5 h-3.5" />
              <span>main.c</span>
              {html && <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 ml-0.5" />}
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('html')}
                className={`px-3 py-1 rounded-md text-xs font-mono font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'html'
                    ? 'bg-[#FF5800] text-white shadow-xs'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <FileCode className="w-3.5 h-3.5" />
                <span>index.html</span>
                {html && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 ml-0.5" />}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('css')}
                className={`px-3 py-1 rounded-md text-xs font-mono font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'css'
                    ? 'bg-[#FF5800] text-white shadow-xs'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>style.css</span>
                {css && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 ml-0.5" />}
              </button>

              {js && (
                <button
                  type="button"
                  onClick={() => setActiveTab('js')}
                  className={`px-3 py-1 rounded-md text-xs font-mono font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'js'
                      ? 'bg-[#FF5800] text-white shadow-xs'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <span>script.js</span>
                </button>
              )}
            </>
          )}
        </div>

        {/* Action Controls: Beautify / Wrap / Copy */}
        <div className="flex items-center gap-2">
          {!isCMode && hasSingleLineIssue && !isPrettified && (
            <span className="hidden sm:inline-block text-[10px] text-amber-400 bg-amber-950/70 border border-amber-700/60 px-2 py-0.5 rounded font-mono">
              Single-line code detected
            </span>
          )}

          {!isCMode && (
            <button
              type="button"
              onClick={() => setIsPrettified(prev => !prev)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-colors border cursor-pointer ${
                isPrettified
                  ? 'bg-[#005075] border-[#0070A0] text-white font-semibold'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Toggle between raw submitted code and formatted view"
            >
              <Sparkles className="w-3 h-3 text-[#FF5800]" />
              <span>{isPrettified ? 'Formatted View' : 'Format Code'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setWrapLines(prev => !prev)}
            className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors border cursor-pointer ${
              wrapLines
                ? 'bg-slate-800 border-slate-600 text-slate-200'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Toggle word wrap"
          >
            <AlignLeft className="w-3 h-3" />
            <span className="hidden md:inline">{wrapLines ? 'Wrap' : 'No Wrap'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors border border-slate-700 cursor-pointer"
            title="Copy code to clipboard"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3 text-slate-400" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Code Display Area with Line Numbers */}
      <div className="relative flex-1 min-h-[220px] max-h-[460px] overflow-auto dark-scrollbar font-mono text-xs text-slate-100 bg-[#071322]">
        {!activeRawCode ? (
          <div className="p-8 text-center text-slate-500 italic">
            No {activeTab.toUpperCase()} code was submitted for this challenge.
          </div>
        ) : (
          <div className="flex">
            {/* Line Numbers Gutter */}
            <div className="py-3 pl-3 pr-2 select-none text-right text-slate-600 bg-[#05111E] border-r border-slate-800/80 font-mono text-[11px] min-w-[36px]">
              {lines.map((_, i) => (
                <div key={i} className="leading-relaxed">
                  {i + 1}
                </div>
              ))}
            </div>

            {/* Code Content */}
            <div className={`p-3 pl-4 flex-1 ${wrapLines ? 'whitespace-pre-wrap break-all' : 'whitespace-pre overflow-x-auto'}`}>
              <pre className="font-mono leading-relaxed m-0 p-0">
                <code>{displayCode}</code>
              </pre>
            </div>
          </div>
        )}
      </div>

      {/* Status Footer */}
      <div className="px-3 py-1.5 bg-[#05111E] border-t border-slate-800 text-[10px] font-mono text-slate-400 flex items-center justify-between">
        <span>{activeFileName} &bull; {lines.length} lines &bull; {activeRawCode.length} characters</span>
        <span className="text-slate-500">
          {isPrettified ? 'Viewing non-destructive formatted representation' : 'Viewing raw submitted source'}
        </span>
      </div>
    </div>
  );
}
