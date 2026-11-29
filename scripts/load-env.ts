import fs from 'fs';
import path from 'path';

/**
 * Loads `.env.local` then `.env` into `process.env` for standalone CLI scripts
 * without overriding variables already supplied in the shell environment.
 * Never logs or prints secret values.
 */
export function loadProjectEnv(cwd = process.cwd()): { loadedFiles: string[] } {
  const loadedFiles: string[] = [];
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.resolve(cwd, filename);
    if (!fs.existsSync(filePath)) continue;

    const raw = fs.readFileSync(filePath, 'utf-8');
    loadedFiles.push(filename);

    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;

      const key = trimmed.slice(0, eqIdx).trim();
      if (!key || process.env[key] !== undefined) continue;

      let value = trimmed.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
  return { loadedFiles };
}
