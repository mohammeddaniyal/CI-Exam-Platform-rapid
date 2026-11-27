import { describe, it, expect } from 'vitest';
import {
  buildPreviewDocument,
  resolvePracticalCode,
} from '../src/lib/preview/build-preview-document';

describe('Sandboxed Live Coding Preview Document Builder', () => {
  it('renders HTML-only code with starter heading intact and non-empty srcDoc', () => {
    const html = '<section class="resource-box">\n  <h2>Study Links</h2>\n</section>';
    const result = buildPreviewDocument(html, '');

    expect(result.srcDoc).toContain('<!DOCTYPE html>');
    expect(result.srcDoc).toContain('<h2>Study Links</h2>');
    expect(result.hasHtml).toBe(true);
    expect(result.hasCss).toBe(false);
    expect(result.warnings).toEqual([]);
  });

  it('renders CSS-only code cleanly alongside paired HTML and gracefully when HTML is empty', () => {
    const css = '.notice-card {\n  padding: 20px;\n  border: 2px solid black;\n}';
    const paired = buildPreviewDocument('<div class="notice-card">Notice</div>', css);
    expect(paired.srcDoc).toContain('padding: 20px;');
    expect(paired.srcDoc).toContain('<div class="notice-card">Notice</div>');
    expect(paired.warnings).toEqual([]);

    const cssOnly = buildPreviewDocument('', css);
    expect(cssOnly.srcDoc).toContain('padding: 20px;');
    expect(cssOnly.srcDoc).toContain('data-preview-empty="true"');
    expect(cssOnly.hasHtml).toBe(false);
    expect(cssOnly.hasCss).toBe(true);
  });

  it('preserves exact line breaks and formatting for combined HTML and CSS', () => {
    const html = '<div class="layout">\n  <div class="main">Main Content</div>\n  <div class="sidebar">Sidebar</div>\n</div>';
    const css = '.layout {\n  display: grid;\n  grid-template-columns: 2fr 1fr;\n  gap: 16px;\n}';
    const result = buildPreviewDocument(html, css);

    expect(result.srcDoc).toContain(html);
    expect(result.srcDoc).toContain(css);
    expect(result.warnings).toEqual([]);
  });

  it('escapes closing style tags in CSS and disables student script tags inside HTML', () => {
    const result = buildPreviewDocument(
      '<div>Safe</div><script>window.parent.document.body.innerHTML="pwn"</script><p onclick="alert(1)">Hi</p>',
      'body { color: black; } </style><img src=x onerror=alert(1)>'
    );

    expect(result.srcDoc).toContain('<div>Safe</div>');
    expect(result.srcDoc).not.toContain('window.parent.document.body');
    expect(result.srcDoc).not.toContain('onclick=');
    // Notice our own fixed closing </style> tag exists once, while injected closing tag in CSS is escaped
    expect(result.srcDoc.match(/<\/style>/gi)?.length).toBe(1);
    expect(result.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('surfaces non-crashing warnings for malformed CSS braces/comments and incomplete HTML tags', () => {
    const unclosedBrace = buildPreviewDocument(
      '<!-- Unclosed comment <section',
      '.box { color: red;'
    );

    expect(unclosedBrace.srcDoc).toContain('<!DOCTYPE html>');
    expect(unclosedBrace.warnings.some((w) => w.includes('closing "}" brace'))).toBe(true);
    expect(unclosedBrace.warnings.some((w) => w.includes('Unclosed HTML comment'))).toBe(true);

    const unclosedComment = buildPreviewDocument('<div>Ok</div>', '/* unclosed comment');
    expect(unclosedComment.warnings.some((w) => w.includes('Unclosed CSS comment'))).toBe(true);
  });

  it('never produces an empty document even when both HTML and CSS are empty', () => {
    const result = buildPreviewDocument('', '');
    expect(result.srcDoc.trim().length).toBeGreaterThan(50);
    expect(result.srcDoc).toContain('No HTML or CSS code to render yet.');
  });

  it('resolves initial starter code or saved HTML+CSS without overwriting either tab', () => {
    const starterQuestion = {
      starterHtml: '<section class="resource-box">\n  <h2>Study Links</h2>\n</section>',
      starterCss: '.resource-box {\n  padding: 16px;\n}',
      codeLanguage: 'html',
    };

    const initial = resolvePracticalCode(starterQuestion, undefined);
    expect(initial.html).toBe(starterQuestion.starterHtml);
    expect(initial.css).toBe(starterQuestion.starterCss);

    const saved = resolvePracticalCode(starterQuestion, {
      html: '<ul><li>One</li></ul>',
      css: '.resource-box { border: 1px solid red; }',
    });
    expect(saved.html).toBe('<ul><li>One</li></ul>');
    expect(saved.css).toBe('.resource-box { border: 1px solid red; }');
  });
});
