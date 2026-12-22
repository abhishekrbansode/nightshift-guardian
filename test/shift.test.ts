import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { readJson, withRunLock } from '../src/journal.js';
import { runCli } from '../src/main.js';
import { recipes } from '../src/recipes.js';
import { runShift } from '../src/shift.js';
import type { Checkpoint } from '../src/types.js';
import { fixture } from './fixture.js';

it('records a failed check as rolled back and never publishes the staged edit', async () => {
  const options = await fixture();
  const target = join(options.root, 'src/dispatch.ts');
  const checkpoint = join(options.home, 'state/checkpoint.json');
  try {
    for (const recipe of recipes.slice(1)) {
      const path = join(options.root, recipe.file);
      await writeFile(path, (await readFile(path, 'utf8')).replace(recipe.before, () => recipe.after));
    }
    await appendFile(join(options.root, 'test/dispatch.test.ts'),
      "\nit('simulates an unrelated regression', () => expect(1).toBe(2));\n");
    const original = await readFile(target, 'utf8');
    await runShift({ ...options, hours: 1, intervalMs: 60_000 });
    const state = await readJson<Checkpoint>(checkpoint);
    expect(state?.attempts).toEqual([expect.objectContaining({ outcome: 'rolled_back',
      detail: expect.stringContaining('Live source unchanged') })]);
    expect(state?.approvals[0].id).toBe('failing-baseline');
    expect(await readFile(target, 'utf8')).toBe(original);
    expect(await readFile(join(options.home, 'MORNING_REPORT.md'), 'utf8')).toContain('Vitest failed');
    await runShift({ ...options, hours: 1, intervalMs: 60_000 });
    expect(await readJson(checkpoint)).toEqual(state);
  } finally {
    await options.clean();
  }
}, 25_000);

it('runs one remaining fix in an isolated demo and rejects invalid CLI options', async () => {
  const options = await fixture();
  try {
    await expect(runCli(['--hours', 'NaN'], options.home)).rejects.toThrow('--hours');
    await expect(runCli(['--pause-at', 'testing'], options.home)).rejects.toThrow('demo mode');
    for (const recipe of recipes.slice(1)) {
      const path = join(options.root, recipe.file);
      await writeFile(path, (await readFile(path, 'utf8')).replace(recipe.before, () => recipe.after));
    }
    expect(await runCli(['--demo'], options.home)).toContain('morning-report.html');
    const home = join(options.home, 'runs/demo');
    const state = await readJson<Checkpoint>(join(home, 'state/checkpoint.json'));
    expect(state?.attempts).toEqual([expect.objectContaining({ outcome: 'verified' })]);
    expect(await readFile(join(home, 'target-app/src/dispatch.ts'), 'utf8')).toContain('Math.ceil');
    expect(await readFile(join(options.root, 'src/dispatch.ts'), 'utf8')).toContain('Math.floor');
  } finally {
    await options.clean();
  }
}, 25_000);

it('rejects a concurrent shift against the same journal', async () => {
  const options = await fixture();
  const path = join(options.home, 'state/shift-lock.sqlite');
  try {
    await withRunLock(path, async () => {
      await expect(withRunLock(path, async () => undefined)).rejects.toThrow('another running process');
    });
    await expect(withRunLock(path, async () => 'released')).resolves.toBe('released');
  } finally {
    await options.clean();
  }
});
