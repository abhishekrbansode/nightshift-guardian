import { cp, mkdir, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { isMissing, withRunLock } from './journal.js';
import { runShift } from './shift.js';

function positive(value: string, name: string, max: number): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0 || number > max) {
    throw new Error(`${name} must be a positive number no greater than ${max}.`);
  }
  return number;
}

export async function runCli(args: string[], directory = process.cwd()): Promise<string> {
  const { values } = parseArgs({ args, options: {
    demo: { type: 'boolean', default: false },
    hours: { type: 'string', default: '6' },
    'interval-min': { type: 'string', default: '30' },
    'pause-at': { type: 'string' },
  } });
  if (values['pause-at'] && (!values.demo || values['pause-at'] !== 'testing')) {
    throw new Error('--pause-at testing is supported only in demo mode.');
  }
  const workspace = await realpath(directory);
  const home = values.demo ? join(workspace, 'runs', 'demo') : workspace;
  const hours = positive(values.hours, '--hours', 168);
  const intervalMs = positive(values['interval-min'], '--interval-min', 10_080) * 60_000;
  await withRunLock(join(home, 'state', 'shift-lock.sqlite'), async () => {
    const root = join(home, 'target-app');
    if (values.demo) await initializeDemo(join(workspace, 'target-app'), root);
    await runShift({ home, root, hours, intervalMs, demo: values.demo,
      pauseAt: values['pause-at'] ? 'testing' : undefined });
  });
  return `Reports: ${join(home, 'MORNING_REPORT.md')} and ${join(home, 'morning-report.html')}`;
}

async function initializeDemo(source: string, root: string): Promise<void> {
  // Only used before the first durable shift step; a restart can finish this copy.
  try {
    await stat(join(root, '..', 'state', 'checkpoint.json'));
  } catch (error) {
    if (!isMissing(error)) throw error;
    await mkdir(root, { recursive: true });
    for (const name of ['package.json', 'src', 'test']) {
      await cp(join(source, name), join(root, name), { recursive: true, verbatimSymlinks: true });
    }
  }
}

if (import.meta.main) {
  runCli(process.argv.slice(2)).then(message => console.log(message)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'NightShift Guardian failed.');
    process.exitCode = 1;
  });
}
