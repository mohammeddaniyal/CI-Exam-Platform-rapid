import JSCPP from 'JSCPP';

export const C_MAX_CODE_CHARS = 20_000;
export const C_MAX_STDIN_CHARS = 4_096;
export const C_MAX_STDOUT_CHARS = 16_384;
export const C_DEFAULT_TIMEOUT_MS = 2_000;

export type CExecutionErrorType = 'validation' | 'compilation' | 'runtime' | 'timeout' | null;

export interface CExecutionResult {
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  truncated: boolean;
  errorType: CExecutionErrorType;
  errorMessage: string | null;
  durationMs: number;
}

export function codeUsesStandardInput(code: string): boolean {
  return /\b(scanf|gets|fgets|getchar|sscanf)\s*\(/.test(code);
}

/**
 * Compiles and executes a C program inside the pure-JavaScript JSCPP interpreter
 * with strict code size, stdin size, output buffer, and execution timeout caps.
 *
 * Safe for browser Web Workers and unit tests without invoking server shell binaries.
 */
export function runCProgram(
  code: string,
  stdin = '',
  options: { timeoutMs?: number; maxOutputChars?: number } = {}
): CExecutionResult {
  const start = Date.now();
  const timeoutMs = Math.min(5_000, Math.max(250, options.timeoutMs ?? C_DEFAULT_TIMEOUT_MS));
  const maxOutputChars = Math.max(256, options.maxOutputChars ?? C_MAX_STDOUT_CHARS);

  if (typeof code !== 'string' || !code.trim()) {
    return {
      ok: false,
      exitCode: null,
      stdout: '',
      truncated: false,
      errorType: 'validation',
      errorMessage: 'Please write a C program before running.',
      durationMs: Date.now() - start,
    };
  }

  if (code.length > C_MAX_CODE_CHARS) {
    return {
      ok: false,
      exitCode: null,
      stdout: '',
      truncated: false,
      errorType: 'validation',
      errorMessage: `Source code exceeds the ${C_MAX_CODE_CHARS}-character sandbox limit.`,
      durationMs: Date.now() - start,
    };
  }

  if (typeof stdin !== 'string' || stdin.length > C_MAX_STDIN_CHARS) {
    return {
      ok: false,
      exitCode: null,
      stdout: '',
      truncated: false,
      errorType: 'validation',
      errorMessage: `Standard input exceeds the ${C_MAX_STDIN_CHARS}-character sandbox limit.`,
      durationMs: Date.now() - start,
    };
  }

  // Ensure stdin ends with a trailing newline so trailing numeric scanf reads flush reliably.
  const normalizedInput = stdin.length > 0 && !stdin.endsWith('\n') ? `${stdin}\n` : stdin;

  let stdout = '';
  let truncated = false;

  try {
    const exitCode = JSCPP.run(code, normalizedInput, {
      maxTimeout: timeoutMs,
      unsigned_overflow: 'warn',
      stdio: {
        write: (chunk: string) => {
          if (stdout.length >= maxOutputChars) {
            truncated = true;
            return;
          }
          const remaining = maxOutputChars - stdout.length;
          if (chunk.length > remaining) {
            stdout += chunk.slice(0, remaining);
            truncated = true;
          } else {
            stdout += chunk;
          }
        },
      },
    });

    return {
      ok: true,
      exitCode: typeof exitCode === 'number' ? exitCode : 0,
      stdout,
      truncated,
      errorType: null,
      errorMessage: null,
      durationMs: Date.now() - start,
    };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isTimeout = /time limit exceeded/i.test(rawMsg);
    const isCompile =
      /parsing failure|syntax|expected|undeclared|not declared|undefined|cannot find|incompatible type|redefinition/i.test(
        rawMsg
      );

    return {
      ok: false,
      exitCode: null,
      stdout,
      truncated,
      errorType: isTimeout ? 'timeout' : isCompile ? 'compilation' : 'runtime',
      errorMessage: isTimeout
        ? `Execution timed out after ${timeoutMs} ms. Check for infinite loops or missing input.`
        : rawMsg,
      durationMs: Date.now() - start,
    };
  }
}
