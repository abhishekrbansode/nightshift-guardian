import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';
import { readJson } from '../src/journal.js';
import type { Checkpoint } from '../src/types.js';
import { fixture } from './fixture.js';

const entry = fileURLToPath(new URL('../src/main.ts', import.meta.url));

it('resumes after SIGKILL without scouting or obtaining the saved proposal again', async () => {
  const options = await fixture();
  const checkpoint = join(options.home, 'runs/demo/state/checkpoint.json');
  const start = (...flags: string[]) => {
    const child = spawn(process.execPath, ['--import', 'tsx', entry, '--demo', ...flags], { cwd: options.home });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += String(chunk); });
    return { child, stderr: () => stderr, exited: once(child, 'exit') };
  };
  const first = start('--pause-at', 'testing');
  let second: ReturnType<typeof start> | undefined;
  try {
    await vi.waitFor(async () => {
      expect((await readJson<Checkpoint>(checkpoint))?.phase, first.stderr()).toBe('testing');
    }, { timeout: 15_000 });
    first.child.kill('SIGKILL');
    expect(await first.exited).toEqual([null, 'SIGKILL']);
    second = start();
    const exit = await second.exited;
    expect(exit, second.stderr()).toEqual([0, null]);
    const state = await readJson<Checkpoint>(checkpoint);
    expect(state?.phase).toBe('reported');
    expect(state?.attempts).toHaveLength(6);
    expect(state?.attempts.every(item => item.outcome === 'verified')).toBe(true);
    expect(state?.recoveries).toEqual([{ timestamp: expect.any(String), phase: 'testing', findingId: 'fractional-weight' }]);
    const log = await readFile(join(options.home, 'runs/demo/runs/night-shift.log'), 'utf8');
    expect(log.match(/Starting SonarQube/g)).toHaveLength(1);
    expect(log.match(/fixing fractional-weight/g)).toHaveLength(1);
    const reportHome = join(options.home, 'runs/demo');
    const markdown = await readFile(join(reportHome, 'MORNING_REPORT.md'), 'utf8');
    const html = await readFile(join(reportHome, 'morning-report.html'), 'utf8');
    expect(markdown).toContain('resumed testing');
    expect(markdown).toContain('Completed patrol cycles: **1**');
    expect(html).toContain('resumed testing');
    expect(html).toContain('1 completed patrol');
    expect(html).toContain('reported · HTML report written.');
    expect(await readFile(join(options.root, 'src/dispatch.ts'), 'utf8')).toContain('Math.floor');
  } finally {
    first.child.kill('SIGKILL');
    second?.child.kill('SIGKILL');
    await options.clean();
  }
}, 45_000);
