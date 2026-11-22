'use client';

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CodeBlockProps {
  code: string;
  language?: string;
  fileName?: string;
  className?: string;
  showCopy?: boolean;
}

/**
 * Lightweight, safe syntax highlighter for HTML, CSS, and JavaScript.
 * Generates pure React elements without dangerouslySetInnerHTML or external libraries.
 */
function highlightCode(code: string, language?: string): React.ReactNode[] {
  const lang = (language || '').toLowerCase().trim();

  if (lang === 'html' || lang === 'xml') {
    return highlightHtml(code);
  }
  if (lang === 'css') {
    return highlightCss(code);
  }
  if (lang === 'js' || lang === 'javascript') {
    return highlightJs(code);
  }

  // Generic fallback: preserve lines and indentation safely
  return [code];
}

function highlightHtml(code: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Tokenize HTML: comments, doctype, tags, attributes, strings, text
  const regex = /(<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<\/?[a-zA-Z0-9:-]+(?:\s+[^>]*)?\/?>|[^<]+)/g;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(code)) !== null) {
    const token = match[1];

    if (token.startsWith('<!--')) {
      nodes.push(
        <span key={keyIdx++} className="text-slate-500 italic">
          {token}
        </span>
      );
    } else if (token.toUpperCase().startsWith('<!DOCTYPE')) {
      nodes.push(
        <span key={keyIdx++} className="text-amber-400 font-bold">
          {token}
        </span>
      );
    } else if (token.startsWith('<')) {
      // Parse tag contents: <tag attr="val">
      const tagMatch = token.match(/^(<\/?[a-zA-Z0-9:-]+)([\s\S]*?)(\/?>)$/);
      if (tagMatch) {
        const [, openTag, attrs, closeTag] = tagMatch;
        nodes.push(
          <span key={keyIdx++} className="text-purple-400 font-semibold">
            {openTag}
          </span>
        );

        if (attrs) {
          // Parse attributes inside tag: name="value" or name
          const attrRegex = /([a-zA-Z0-9:-]+)(?:(=)(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?|(\s+)/g;
          let aMatch: RegExpExecArray | null;
          while ((aMatch = attrRegex.exec(attrs)) !== null) {
            const [raw, attrName, eq, doubleVal, singleVal, unquotedVal, space] = aMatch;
            if (space) {
              nodes.push(<span key={keyIdx++}>{space}</span>);
            } else if (attrName) {
              nodes.push(
                <span key={keyIdx++} className="text-sky-300">
                  {attrName}
                </span>
              );
              if (eq) {
                nodes.push(
                  <span key={keyIdx++} className="text-slate-400">
                    =
                  </span>
                );
                const val = doubleVal !== undefined ? `"${doubleVal}"` : singleVal !== undefined ? `'${singleVal}'` : unquotedVal;
                nodes.push(
                  <span key={keyIdx++} className="text-emerald-300">
                    {val}
                  </span>
                );
              }
            } else {
              nodes.push(<span key={keyIdx++}>{raw}</span>);
            }
          }
        }

        nodes.push(
          <span key={keyIdx++} className="text-purple-400 font-semibold">
            {closeTag}
          </span>
        );
      } else {
        nodes.push(
          <span key={keyIdx++} className="text-purple-400">
            {token}
          </span>
        );
      }
    } else {
      nodes.push(<span key={keyIdx++}>{token}</span>);
    }
  }

  return nodes.length > 0 ? nodes : [code];
}

function highlightCss(code: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Tokenize CSS lines: comments, selectors, properties, values
  const lines = code.split('\n');

  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      nodes.push('\n');
    }

    const trimmed = line.trim();
    if (trimmed.startsWith('/*')) {
      nodes.push(
        <span key={`l-${lineIdx}`} className="text-slate-500 italic">
          {line}
        </span>
      );
      return;
    }

    // Selector with opening brace: .class, #id, tag, pseudo-classes {
    const selMatch = line.match(/^(\s*)([^{]+)(\{.*)$/);
    if (selMatch) {
      const [, indent, selector, rest] = selMatch;
      nodes.push(<span key={`ind-${lineIdx}`}>{indent}</span>);
      nodes.push(
        <span key={`s-${lineIdx}`} className="text-amber-300 font-medium">
          {selector}
        </span>
      );
      nodes.push(
        <span key={`r-${lineIdx}`} className="text-slate-400">
          {rest}
        </span>
      );
      return;
    }

    // Property: value;
    const propMatch = line.match(/^(\s*)([a-zA-Z0-9-]+)(\s*:\s*)([^;]+)(;?.*)$/);
    if (propMatch) {
      const [, indent, prop, colon, value, rest] = propMatch;
      nodes.push(<span key={`ind-${lineIdx}`}>{indent}</span>);
      nodes.push(
        <span key={`p-${lineIdx}`} className="text-sky-300">
          {prop}
        </span>
      );
      nodes.push(
        <span key={`c-${lineIdx}`} className="text-slate-400">
          {colon}
        </span>
      );
      nodes.push(
        <span key={`v-${lineIdx}`} className="text-emerald-300">
          {value}
        </span>
      );
      if (rest) {
        nodes.push(
          <span key={`r-${lineIdx}`} className="text-slate-400">
            {rest}
          </span>
        );
      }
      return;
    }

    nodes.push(<span key={`line-${lineIdx}`}>{line}</span>);
  });

  return nodes;
}

function highlightJs(code: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const lines = code.split('\n');

  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      nodes.push('\n');
    }
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*')) {
      nodes.push(
        <span key={`c-${lineIdx}`} className="text-slate-500 italic">
          {line}
        </span>
      );
    } else {
      nodes.push(<span key={`j-${lineIdx}`}>{line}</span>);
    }
  });

  return nodes;
}

export function CodeBlock({
  code,
  language = 'code',
  fileName,
  className = '',
  showCopy = true,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const cleanCode = (code || '').trimEnd();
  const displayLang = (language || 'code').toUpperCase();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cleanCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div
      className={`my-3 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-sm ${className}`}
      style={{ colorScheme: 'dark' }}
    >
      {/* Code Header Bar with Language Badge and Copy Control */}
      <div className="flex items-center justify-between px-3.5 py-1.5 bg-slate-800/90 border-b border-slate-800 text-[11px] font-mono text-slate-300 select-none">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-700 inline-block" />
          <span className="font-bold tracking-wider text-[10px] text-blue-400 bg-blue-950/60 px-2 py-0.5 rounded border border-blue-800/50">
            {displayLang}
          </span>
          {fileName && <span className="text-slate-400 text-[11px]">{fileName}</span>}
        </div>

        {showCopy && (
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-slate-700/80 text-slate-400 hover:text-slate-200 transition-colors focus:outline-none focus:ring-1 focus:ring-blue-400"
            title="Copy code snippet"
            aria-label="Copy code snippet to clipboard"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400 text-[10px] font-semibold">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span className="text-[10px]">Copy</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Code Pre Container */}
      <div className="p-4 overflow-x-auto text-xs sm:text-sm font-mono leading-relaxed text-slate-100">
        <pre className="whitespace-pre m-0 p-0 font-mono">
          <code>{highlightCode(cleanCode, language)}</code>
        </pre>
      </div>
    </div>
  );
}
