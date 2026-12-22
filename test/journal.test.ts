import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { log } from '../src/journal.js';

it('writes identical timestamped lines to the journal and live stdout, but stays quiet under Vitest', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nightshift-journal-'));
  const path = join(directory, 'runs', 'night-shift.log');
  const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  try {
    vi.stubEnv('VITEST', 'true');
    await log(path, 'quiet');
    expect(stdout).not.toHaveBeenCalled();
    vi.stubEnv('VITEST', undefined);
    await log(path, 'live');
    const lines = (await readFile(path, 'utf8')).match(/[^\n]+\n/g);
    expect(lines).toEqual([expect.stringMatching(/^\d{4}-\d\d-\d\dT\S+Z quiet\n$/),
      expect.stringMatching(/^\d{4}-\d\d-\d\dT\S+Z live\n$/)]);
    expect(stdout).toHaveBeenCalledExactlyOnceWith(lines?.[1]);
  } finally {
    stdout.mockRestore();
    vi.unstubAllEnvs();
    await rm(directory, { recursive: true, force: true });
  }
});
