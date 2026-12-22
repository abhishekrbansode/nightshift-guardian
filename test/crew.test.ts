import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { html, markdown } from '../src/briefer.js';
import * as crew from '../src/crew.js';
import { scout } from '../src/scout.js';
import type { Checkpoint } from '../src/types.js';
import { prepare, publish, verify } from '../src/worker.js';
import { fixture } from './fixture.js';

const fractional = { id: 'fractional-weight', title: 'Bill each started kilogram', file: 'src/dispatch.ts', sonarKeys: [] };
const unused = { id: 'unused-reservation', title: 'Remove unused capacity reservation', file: 'src/dispatch.ts', sonarKeys: [] };

async function prepareCandidate(options: Awaited<ReturnType<typeof fixture>>) {
  const result = await prepare(options, fractional);
  if ('reason' in result) throw new Error(result.reason);
  return result;
}

describe('Scout', () => {
  it('links only line-matched known Sonar issues and requests review for others', async () => {
    const options = await fixture();
    vi.stubEnv('SONAR_TOKEN', 'fake');
    try {
      const source = await readFile(join(options.root, unused.file), 'utf8');
      const line = source.split('\n').findIndex(row => row.includes('const reserved')) + 1;
      const issue = { key: 'matched', component: `abhishekrbansode_nightshift-guardian:target-app/${unused.file}`,
        rule: 'typescript:S1854', message: 'Remove the unused assignment', line };
      const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ issues: [issue, { ...issue, key: 'other', line: line + 1 }] }));
      const result = await scout(options.root, false, request);
      expect(request.mock.calls[0][1]?.headers).toEqual({ Authorization: 'Bearer fake' });
      expect(result.findings).toHaveLength(6);
      expect(result.findings.find(item => item.id === unused.id)?.sonarKeys).toEqual(['matched']);
      expect(result.approvals.map(item => item.id)).toEqual(['sonar:other']);
    } finally {
      vi.unstubAllEnvs();
      await options.clean();
    }
  });

  it('finds the six local tasks when the issue service rejects access', async () => {
    const options = await fixture();
    try {
      const result = await scout(options.root, false, async () => new Response(null, { status: 403 }));
      expect(result.sonar).toContain('403');
      expect(result.findings).toHaveLength(6);
      expect(result.local).toContain('5 passed');
    } finally {
      await options.clean();
    }
  });
});

describe('Worker', () => {
  it('keeps the live file unchanged when a staged candidate fails Vitest', async () => {
    const options = await fixture();
    try {
      const candidate = await prepareCandidate(options);
      const result = await verify(options, fractional, { ...candidate, updated: candidate.original });
      expect(result).toMatchObject({ ok: false, detail: expect.stringContaining('checks the repaired boundary') });
      expect(await readFile(join(options.root, fractional.file), 'utf8')).toBe(candidate.original);
    } finally {
      await options.clean();
    }
  });

  it('falls back to the Omega model when headless Tirion reports quota exhaustion', async () => {
    const options = await fixture();
    // A local stand-in exercises Omega's subprocess adapter without calling a paid provider.
    const bin = join(options.home, '.local', 'bin');
    await mkdir(bin, { recursive: true });
    const script = [
      '#!/bin/sh',
      '[ "$1" = "--prompt" ] && [ -d "$HOME/.local/bin" ] || exit 2',
      'case "$PWD" in "$HOME"/state/scratch/tirion-*) ;; *) exit 2 ;; esac',
      '[ -z "${NIGHTSHIFT_PARENT_ONLY+x}" ] || exit 2',
      'echo "quota exhausted" >&2',
      'exit 1',
    ].join('\n');
    await writeFile(join(bin, 'tirion'), script, { mode: 0o700 });
    vi.stubEnv('HOME', options.home);
    vi.stubEnv('PATH', '/usr/bin:/bin');
    vi.stubEnv('NIGHTSHIFT_PARENT_ONLY', 'not inherited');
    vi.stubEnv('OMEGA_MODEL', 'openai:test-model');
    const model = vi.spyOn(crew, 'askWorkerModel').mockResolvedValue('{"replacement":"Math.ceil(parcel.weightKg)"}');
    try {
      const result = await prepare({ ...options, demo: false }, fractional);
      expect(model).toHaveBeenCalledWith('openai:test-model', expect.stringContaining(fractional.title));
      expect(result).toMatchObject({ proposal: { engine: 'Omega model', note: expect.stringContaining('quota') } });
      model.mockResolvedValue('{"replacement":"Math.round(parcel.weightKg)"}');
      const rejected = await prepare({ ...options, demo: false }, fractional);
      expect(rejected).toMatchObject({ engine: 'Omega model', reason: expect.stringContaining('not executed') });
    } finally {
      model.mockRestore();
      vi.unstubAllEnvs();
      await options.clean();
    }
  });

  it('publishes once and refuses to overwrite drift', async () => {
    const options = await fixture();
    try {
      const candidate = await prepareCandidate(options);
      const file = join(options.root, fractional.file);
      await appendFile(file, '\n');
      expect(await publish(options.root, fractional, candidate)).toBe(false);
      await writeFile(file, candidate.original);
      expect((await verify(options, fractional, candidate)).ok).toBe(true);
      expect(await publish(options.root, fractional, candidate)).toBe(true);
      expect(await publish(options.root, fractional, candidate)).toBe(true);
      expect(await readFile(file, 'utf8')).toBe(candidate.updated);
    } finally {
      await options.clean();
    }
  });
});

it('escapes Sonar-controlled report text and never presents a rollback as fixed', () => {
  const state: Checkpoint = { version: 1, phase: 'reported', id: 'test', created: '2026-12-22T02:00:00.000Z',
    nextTick: 0, intervalMs: 60_000, deadline: 0, pending: [], recoveries: [],
    approvals: [{ id: 'sonar:script', title: '<script>alert(1)</script>', reason: 'Needs review' }],
    attempts: [{ finding: fractional, engine: 'Test', outcome: 'rolled_back', detail: 'Vitest failed.' }] };
  expect(html(state)).not.toContain('<script>');
  expect(html(state)).toContain('0 verified · 1 rejected');
  expect(markdown(state)).toContain('Rejected / rolled back');
  expect(markdown(state)).toContain('&lt;script&gt;');
});
