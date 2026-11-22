'use client';

import React from 'react';
import { CodeBlock } from './code-block';
import { InlineContent } from './inline-content';

interface QuestionContentProps {
  content?: string;
  statement?: string; // alias for content
  codeSnippet?: string;
  codeLanguage?: string;
  className?: string;
}

interface BlockToken {
  type: 'paragraph' | 'fenced-code' | 'heading' | 'ordered-list' | 'unordered-list' | 'blockquote' | 'table';
  content?: string;
  language?: string;
  level?: number;
  items?: string[];
  headers?: string[];
  rows?: string[][];
}

/**
 * Tokenizes markdown-formatted question content into block-level elements.
 * Handles multiple fenced code blocks, lists, tables, blockquotes, and headings.
 */
function parseBlocks(rawText: string): BlockToken[] {
  if (!rawText) return [];

  const blocks: BlockToken[] = [];
  const lines = rawText.split(/\r?\n/);
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // 1. Fenced Code Block
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      // Skip the closing ```
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i++;
      }
      blocks.push({
        type: 'fenced-code',
        language: language || 'code',
        content: codeLines.join('\n'),
      });
      continue;
    }

    // 2. Empty line -> skip
    if (!trimmed) {
      i++;
      continue;
    }

    // 3. Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        content: headingMatch[2],
      });
      i++;
      continue;
    }

    // 4. Blockquotes (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({
        type: 'blockquote',
        content: quoteLines.join(' '),
      });
      continue;
    }

    // 5. Unordered List (- or *)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push({
        type: 'unordered-list',
        items,
      });
      continue;
    }

    // 6. Ordered List (1., 2., etc.)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push({
        type: 'ordered-list',
        items,
      });
      continue;
    }

    // 7. Markdown Table (| col 1 | col 2 |)
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && i + 1 < lines.length && lines[i + 1].includes('---')) {
      const headers = trimmed
        .split('|')
        .slice(1, -1)
        .map((h) => h.trim());
      i += 2; // skip header and delimiter row (---|---)

      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const cells = lines[i]
          .trim()
          .split('|')
          .slice(1, -1)
          .map((c) => c.trim());
        rows.push(cells);
        i++;
      }

      blocks.push({
        type: 'table',
        headers,
        rows,
      });
      continue;
    }

    // 8. Normal Paragraph (accumulate consecutive non-empty lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().startsWith('|') && i + 1 < lines.length && lines[i + 1].includes('---'))
    ) {
      paraLines.push(lines[i]);
      i++;
    }

    if (paraLines.length > 0) {
      blocks.push({
        type: 'paragraph',
        content: paraLines.join('\n'),
      });
    }
  }

  return blocks;
}

export function QuestionContent({
  content,
  statement,
  codeSnippet,
  codeLanguage,
  className = '',
}: QuestionContentProps) {
  const rawText = (content || statement || '').trim();
  const blocks = parseBlocks(rawText);

  // Check if statement already contains the codeSnippet to avoid duplicate rendering
  const statementAlreadyHasSnippet =
    Boolean(codeSnippet && rawText && (rawText.includes(codeSnippet.trim()) || blocks.some((b) => b.type === 'fenced-code')));

  return (
    <div className={`space-y-3.5 text-gray-900 leading-relaxed ${className}`}>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'fenced-code':
            return (
              <CodeBlock
                key={`block-${idx}`}
                code={block.content || ''}
                language={block.language || 'code'}
              />
            );

          case 'heading': {
            const level = block.level || 3;
            if (level === 1) {
              return (
                <h3 key={`block-${idx}`} className="text-lg font-bold text-gray-950 mt-4 mb-2">
                  <InlineContent text={block.content || ''} />
                </h3>
              );
            }
            if (level === 2) {
              return (
                <h4 key={`block-${idx}`} className="text-base font-bold text-gray-900 mt-3 mb-1.5">
                  <InlineContent text={block.content || ''} />
                </h4>
              );
            }
            return (
              <h5 key={`block-${idx}`} className="text-sm font-semibold text-gray-900 mt-2 mb-1">
                <InlineContent text={block.content || ''} />
              </h5>
            );
          }

          case 'unordered-list':
            return (
              <ul key={`block-${idx}`} className="list-disc list-outside pl-5 space-y-1 my-2 text-sm text-gray-800">
                {block.items?.map((item, itemIdx) => (
                  <li key={`item-${itemIdx}`}>
                    <InlineContent text={item} />
                  </li>
                ))}
              </ul>
            );

          case 'ordered-list':
            return (
              <ol key={`block-${idx}`} className="list-decimal list-outside pl-5 space-y-1 my-2 text-sm text-gray-800">
                {block.items?.map((item, itemIdx) => (
                  <li key={`item-${itemIdx}`}>
                    <InlineContent text={item} />
                  </li>
                ))}
              </ol>
            );

          case 'blockquote':
            return (
              <blockquote
                key={`block-${idx}`}
                className="border-l-4 border-blue-500 pl-4 py-1.5 my-2 bg-slate-50 text-slate-700 text-sm italic rounded-r"
              >
                <InlineContent text={block.content || ''} />
              </blockquote>
            );

          case 'table':
            return (
              <div key={`block-${idx}`} className="my-3 overflow-x-auto rounded-xl border border-gray-200 shadow-xs">
                <table className="min-w-full divide-y divide-gray-200 text-xs">
                  {block.headers && (
                    <thead className="bg-gray-50 font-bold text-gray-700">
                      <tr>
                        {block.headers.map((h, hIdx) => (
                          <th key={`th-${hIdx}`} className="px-3.5 py-2.5 text-left font-semibold">
                            <InlineContent text={h} />
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {block.rows?.map((row, rIdx) => (
                      <tr key={`tr-${rIdx}`} className="hover:bg-gray-50/50">
                        {row.map((cell, cIdx) => (
                          <td key={`td-${cIdx}`} className="px-3.5 py-2 text-gray-800">
                            <InlineContent text={cell} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );

          case 'paragraph':
          default:
            return (
              <p key={`block-${idx}`} className="text-sm sm:text-base font-normal leading-relaxed text-gray-900 whitespace-pre-line">
                <InlineContent text={block.content || ''} />
              </p>
            );
        }
      })}

      {/* Render standalone codeSnippet if not already embedded in the statement */}
      {codeSnippet && !statementAlreadyHasSnippet && (
        <CodeBlock
          code={codeSnippet}
          language={codeLanguage || 'html'}
        />
      )}
    </div>
  );
}
