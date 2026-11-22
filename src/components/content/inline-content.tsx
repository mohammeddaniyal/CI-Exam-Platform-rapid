import React from 'react';

interface InlineContentProps {
  text: string;
  className?: string;
}

/**
 * Parses and renders inline markdown tokens safely into React nodes.
 * Supports inline code (`...`), bold (**...** / __...__), and italic (*...* / _..._).
 * Immune to XSS because all tokens render as standard React children.
 */
export function formatInlineText(text: string): React.ReactNode[] {
  if (!text) return [];

  const nodes: React.ReactNode[] = [];
  // Tokenizer regex for inline code (`code`), bold (**bold**), and italic (*italic*)
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g;
  const parts = text.split(regex);
  let keyIdx = 0;

  for (const part of parts) {
    if (!part) continue;

    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      const codeContent = part.slice(1, -1);
      nodes.push(
        <code
          key={`code-${keyIdx++}`}
          className="font-mono bg-slate-100 text-blue-700 px-1.5 py-0.5 rounded border border-slate-200 text-xs font-semibold mx-0.5 break-words select-all"
        >
          {codeContent}
        </code>
      );
    } else if (
      (part.startsWith('**') && part.endsWith('**') && part.length >= 4) ||
      (part.startsWith('__') && part.endsWith('__') && part.length >= 4)
    ) {
      const boldContent = part.slice(2, -2);
      nodes.push(
        <strong key={`bold-${keyIdx++}`} className="font-bold text-gray-950">
          {boldContent}
        </strong>
      );
    } else if (
      (part.startsWith('*') && part.endsWith('*') && part.length >= 2) ||
      (part.startsWith('_') && part.endsWith('_') && part.length >= 2)
    ) {
      const italicContent = part.slice(1, -1);
      nodes.push(
        <em key={`em-${keyIdx++}`} className="italic">
          {italicContent}
        </em>
      );
    } else {
      nodes.push(part);
    }
  }

  return nodes.length > 0 ? nodes : [text];
}

export function InlineContent({ text, className = '' }: InlineContentProps) {
  return <span className={className}>{formatInlineText(text)}</span>;
}
