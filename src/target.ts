import { execFile } from 'node:child_process';
import { readFile, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const vitest = fileURLToPath(new URL('./vitest.mjs', import.meta.resolve('vitest/package.json')));

export async function readTarget(root: string, file: string): Promise<string> {
  const path = resolve(root, file);
  if (await realpath(path) !== path) throw new Error(`Refusing a redirected target path: ${file}`);
  return readFile(path, 'utf8');
}

export async function checkTests(root: string): Promise<{ ok: boolean; detail: string }> {
  try {
    const { stdout } = await execute(process.execPath, [vitest, 'run', 'test', '--reporter=dot'], {
      cwd: root, timeout: 60_000, maxBuffer: 1024 * 1024,
      env: { PATH: process.env.PATH, CI: '1', NO_COLOR: '1' },
    });
    const summary = stdout.split('\n').find(line => /^\s*Tests\s/.test(line));
    return { ok: true, detail: summary?.trim() ?? 'Vitest passed (exit 0).' };
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    const diagnostics = 'stderr' in error && typeof error.stderr === 'string' ? error.stderr : '';
    const code = 'code' in error && error.code != null ? `exit ${String(error.code)}` : 'timeout or process failure';
    const detail = diagnostics.split('\n').filter(Boolean).slice(-8).join(' ').slice(0, 450);
    return { ok: false, detail: `Vitest failed (${code}). ${detail}`.trim() };
  }
}
