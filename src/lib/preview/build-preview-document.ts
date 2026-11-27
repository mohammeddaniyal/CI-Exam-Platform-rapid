export interface PracticalCodeValue {
  html: string;
  css: string;
}

export interface PreviewDocumentResult {
  srcDoc: string;
  warnings: string[];
  hasHtml: boolean;
  hasCss: boolean;
}

const DEFAULT_FALLBACK_HTML = '<div class="container">\n  <h1>Hello Code Impact</h1>\n</div>';
const DEFAULT_FALLBACK_CSS = '/* Write your CSS styles here */\n';

/**
 * Resolves initial practical code state for a question from any previously saved
 * submission answer or canonical question starter code, preserving line breaks.
 */
export function resolvePracticalCode(
  question: {
    starterHtml?: string;
    starterCss?: string;
    starterCode?: string;
    codeLanguage?: string;
  } | undefined,
  existingAnswer: unknown
): PracticalCodeValue {
  if (
    existingAnswer &&
    typeof existingAnswer === 'object' &&
    !Array.isArray(existingAnswer) &&
    ('html' in existingAnswer || 'css' in existingAnswer)
  ) {
    const record = existingAnswer as { html?: unknown; css?: unknown };
    return {
      html: typeof record.html === 'string' ? record.html : '',
      css: typeof record.css === 'string' ? record.css : '',
    };
  }

  return {
    html:
      question?.starterHtml ??
      (question?.codeLanguage === 'css'
        ? DEFAULT_FALLBACK_HTML
        : question?.starterCode || DEFAULT_FALLBACK_HTML),
    css:
      question?.starterCss ??
      (question?.codeLanguage === 'css'
        ? question?.starterCode || DEFAULT_FALLBACK_CSS
        : DEFAULT_FALLBACK_CSS),
  };
}

/**
 * Checks whether a CSS snippet has unbalanced braces or unclosed comments.
 */
function inspectCssSyntax(css: string): string[] {
  const warnings: string[] = [];

  if (/<\/?style\b/i.test(css)) {
    warnings.push('Remove <style> HTML tags from the CSS editor; write CSS rules directly.');
  }

  // Strip strings and balanced comments when counting braces
  let openBraces = 0;
  let inComment = false;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    const next = css[i + 1];

    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i++;
      }
      continue;
    }

    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      inComment = true;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (ch === '{') openBraces++;
    else if (ch === '}') openBraces--;
  }

  if (inComment) {
    warnings.push('Unclosed CSS comment detected (missing closing "*/").');
  }
  if (quote) {
    warnings.push('Unclosed string quote in CSS.');
  }
  if (openBraces > 0) {
    warnings.push(`Missing ${openBraces} closing "}" brace(s) in CSS.`);
  } else if (openBraces < 0) {
    warnings.push(`Unexpected extra closing "}" brace(s) in CSS.`);
  }

  return warnings;
}

/**
 * Checks HTML markup for common unclosed tags/comments or disallowed script elements
 * without blocking forgiving browser rendering of valid fragments.
 */
function inspectAndSanitizeHtml(html: string): { sanitizedHtml: string; warnings: string[] } {
  const warnings: string[] = [];
  let sanitizedHtml = html;

  if (/<script\b/i.test(html)) {
    warnings.push('JavaScript <script> tags are disabled in HTML & CSS practical previews.');
    sanitizedHtml = sanitizedHtml.replace(/<script\b[\s\S]*?(?:<\/script>|$)/gi, '');
  }

  // Strip inline on* event handlers for defense-in-depth inside sandbox
  if (/\son[a-z]+\s*=/i.test(sanitizedHtml)) {
    warnings.push('Inline JavaScript event attributes are disabled in practical previews.');
    sanitizedHtml = sanitizedHtml.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  }

  // Detect unclosed HTML comments
  const openComments = (sanitizedHtml.match(/<!--/g) || []).length;
  const closeComments = (sanitizedHtml.match(/-->/g) || []).length;
  if (openComments > closeComments) {
    warnings.push('Unclosed HTML comment detected (missing closing "-->").');
  }

  // Detect obviously unclosed "<" bracket before EOF
  const withoutComments = sanitizedHtml.replace(/<!--[\s\S]*?(?:-->|$)/g, '');
  const lastOpenAngle = withoutComments.lastIndexOf('<');
  const lastCloseAngle = withoutComments.lastIndexOf('>');
  if (lastOpenAngle > lastCloseAngle) {
    warnings.push('Incomplete HTML tag detected (missing closing ">").');
  }

  return { sanitizedHtml, warnings };
}

/**
 * Builds a complete, isolated HTML document string suitable for an iframe
 * configured with `sandbox="allow-scripts"`.
 *
 * - Never returns an empty string (prevents initial `srcdoc=""` mount races).
 * - Preserves original student formatting and line breaks.
 * - Escapes `</style` in CSS so malformed CSS cannot break out of `<style>`.
 * - Intercepts anchor navigation inside the iframe so clicking relative links
 *   like `href="html.html"` does not replace the preview with a 404 page.
 */
export function buildPreviewDocument(
  rawHtml: string,
  rawCss: string,
  options: { emptyHtmlMessage?: string } = {}
): PreviewDocumentResult {
  const html = typeof rawHtml === 'string' ? rawHtml : '';
  const css = typeof rawCss === 'string' ? rawCss : '';

  const trimmedHtml = html.trim();
  const trimmedCss = css.trim();
  const hasHtml = trimmedHtml.length > 0;
  const hasCss = trimmedCss.length > 0;

  const { sanitizedHtml, warnings: htmlWarnings } = inspectAndSanitizeHtml(html);
  const cssWarnings = inspectCssSyntax(css);
  const warnings = [...htmlWarnings, ...cssWarnings];

  // Prevent CSS from terminating the <style> raw-text block
  const safeCss = css.replace(/<\/style/gi, '\\3C/style');

  const emptyMessage =
    options.emptyHtmlMessage ??
    (hasCss
      ? 'CSS styles are active. Add HTML elements in the HTML editor to preview styled components.'
      : 'No HTML or CSS code to render yet.');

  const bodyContent = hasHtml
    ? sanitizedHtml
    : `<p data-preview-empty="true" style="color:#64748b;font-size:13px;font-family:sans-serif;margin:0;">${emptyMessage}</p>`;

  const srcDoc = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <style>',
    '    *, *::before, *::after { box-sizing: border-box; }',
    '    body { margin: 12px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #ffffff; }',
    safeCss,
    '  </style>',
    '  <script>',
    '    (function () {',
    '      window.addEventListener("error", function (event) {',
    '        try {',
    '          window.parent.postMessage({ source: "code-impact-preview", type: "runtime-error", message: String(event.message || "Preview error") }, "*");',
    '        } catch (e) {}',
    '      });',
    '      document.addEventListener("click", function (event) {',
    '        var anchor = event.target && event.target.closest ? event.target.closest("a[href]") : null;',
    '        if (anchor) {',
    '          event.preventDefault();',
    '          try {',
    '            window.parent.postMessage({ source: "code-impact-preview", type: "link-click", href: anchor.getAttribute("href") || "" }, "*");',
    '          } catch (e) {}',
    '        }',
    '      }, true);',
    '      document.addEventListener("submit", function (event) {',
    '        event.preventDefault();',
    '        try {',
    '          window.parent.postMessage({ source: "code-impact-preview", type: "form-submit" }, "*");',
    '        } catch (e) {}',
    '      }, true);',
    '      document.addEventListener("DOMContentLoaded", function () {',
    '        try {',
    '          window.parent.postMessage({ source: "code-impact-preview", type: "rendered" }, "*");',
    '        } catch (e) {}',
    '      });',
    '    })();',
    '  </script>',
    '</head>',
    '<body>',
    bodyContent,
    '</body>',
    '</html>',
  ].join('\n');

  return {
    srcDoc,
    warnings,
    hasHtml,
    hasCss,
  };
}
