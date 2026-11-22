import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { QuestionContent } from '../src/components/content/question-content';
import { InlineContent } from '../src/components/content/inline-content';

describe('Question Content & Markdown Rendering System', () => {
  it('correctly renders Question 47 with multiple fenced code blocks without literal backticks', () => {
    const q47Statement = `In an ordered list with 4 items:

\`\`\`html
<ol>
  <li>Alpha</li>
  <li>Beta</li>
  <li>Gamma</li>
  <li>Delta</li>
</ol>
\`\`\`
\`\`\`css
li:nth-child(even) {
  background-color: #E2E8F0;
}
\`\`\`

Which items will have the background color applied?`;

    const html = renderToString(React.createElement(QuestionContent, { statement: q47Statement }));

    // 1. Literal markdown fences must NOT appear in output
    expect(html).not.toContain('```html');
    expect(html).not.toContain('```css');
    expect(html).not.toContain('```');

    // 2. Both language badges must appear
    expect(html).toContain('HTML');
    expect(html).toContain('CSS');

    // 3. HTML tags must be safely encoded/escaped as text, not active DOM
    expect(html).toContain('&lt;ol');
    expect(html).toContain('&lt;li');
    expect(html).toContain('Alpha');
    expect(html).toContain('Beta');

    // 4. CSS selectors and properties must be present
    expect(html).toContain('li:nth-child(even)');
    expect(html).toContain('background-color');
  });

  it('formats inline code, bold, and italic in answer options without backticks', () => {
    const optionText = '`display: none` because 480px is **less than or equal** to the threshold.';
    const html = renderToString(React.createElement(InlineContent, { text: optionText }));

    // Backticks must be stripped and replaced with <code> tag
    expect(html).not.toContain('`');
    expect(html).toContain('<code class="font-mono');
    expect(html).toContain('display: none');
    expect(html).toContain('<strong class="font-bold');
    expect(html).toContain('less than or equal');
  });

  it('renders unordered and ordered lists properly', () => {
    const listStatement = `Review the following points:
- Item One
- Item Two
- Item Three`;

    const html = renderToString(React.createElement(QuestionContent, { statement: listStatement }));
    expect(html).toContain('<ul class="list-disc');
    expect(html).toContain('Item One');
    expect(html).toContain('Item Two');
    expect(html).toContain('Item Three');
  });

  it('renders tables properly', () => {
    const tableStatement = `| Property | Default Value |
| --- | --- |
| display | inline |
| position | static |`;

    const html = renderToString(React.createElement(QuestionContent, { statement: tableStatement }));
    expect(html).toContain('<table class="min-w-full');
    expect(html).toContain('display');
    expect(html).toContain('inline');
    expect(html).toContain('static');
  });

  it('renders blockquotes properly', () => {
    const quoteStatement = `> Notice: CSS custom properties are case-sensitive.`;
    const html = renderToString(React.createElement(QuestionContent, { statement: quoteStatement }));
    expect(html).toContain('<blockquote class="border-l-4');
    expect(html).toContain('Notice: CSS custom properties are case-sensitive.');
  });

  it('deduplicates codeSnippet when statement already contains it', () => {
    const statementWithCode = `Inspect the following rule:

\`\`\`css
p {
  color: red;
}
\`\`\``;
    const redundantSnippet = `p {\n  color: red;\n}`;

    const html = renderToString(
      React.createElement(QuestionContent, {
        statement: statementWithCode,
        codeSnippet: redundantSnippet,
        codeLanguage: 'css'
      })
    );

    // Should only have 1 code block header, not 2
    const matches = html.match(/CSS/g);
    expect(matches?.length).toBe(1);
  });

  it('renders standalone codeSnippet when not present in statement', () => {
    const statement = 'Inspect the form markup below:';
    const snippet = '<form><input type="text" /></form>';

    const html = renderToString(
      React.createElement(QuestionContent, {
        statement,
        codeSnippet: snippet,
        codeLanguage: 'html'
      })
    );

    expect(html).toContain('HTML');
    expect(html).toContain('&lt;form');
    expect(html).toContain('&lt;input');
  });

  it('safely escapes malicious scripts and HTML in question text (XSS immunity)', () => {
    const maliciousStatement = `<script>alert('XSS')</script><img src="x" onerror="alert(1)">`;
    const html = renderToString(React.createElement(QuestionContent, { statement: maliciousStatement }));

    // Must be escaped into HTML entities, never executed as live script tags
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;img');
  });
});
