import { describe, expect, it } from 'vitest';
import { html, markdown } from '../src/briefer.js';
import type { Attempt, Checkpoint } from '../src/types.js';

function attempt(id: string, overrides: Partial<Attempt> = {}): Attempt {
  return { finding: { id, title: id, file: 'src/dispatch.ts', sonarKeys: [] },
    outcome: 'verified', engine: 'Tirion', detail: 'Tirion returned a replacement. Tests  6 passed (6)', ...overrides };
}

function checkpoint(overrides: Partial<Checkpoint> = {}): Checkpoint {
  return { version: 1, id: 'shift-a', phase: 'reported', created: '2026-12-22T17:00:00.000Z',
    deadline: 0, intervalMs: 60_000, nextTick: 0, pending: [], attempts: [], approvals: [], recoveries: [], ...overrides };
}

describe('Morning Briefer', () => {
  it('renders verified recipe diffs, including pure deletions, with the exact check and engine', () => {
    const state = checkpoint({ attempts: [attempt('cutoff-boundary'), attempt('unused-reservation'), attempt('unknown-recipe')] });
    const page = html(state);
    const document = markdown(state);
    expect(page).toContain('<span class="del">- hour &lt;= cutoffHour</span>');
    expect(page).toContain('<span class="add">+ hour &lt; cutoffHour</span>');
    expect(page).toContain('<span class="del">-   const reserved = loaded * 0.05;</span></code></pre>');
    expect(page).toContain('Tests  6 passed (6)');
    expect(page).toContain('Vitest verified 3 fixes');
    expect(page).toContain('>Tirion</span>');
    expect(page).toContain('<code>src/dispatch.ts</code>');
    expect(document).toContain('```diff\n- hour <= cutoffHour\n+ hour < cutoffHour\n```');
    expect(document).toContain('No matching recipe snippet recorded.');
  });

  it('uses actual timestamps and counts only this shift’s exact completed-patrol records', () => {
    const logText = [
      '2026-12-22T16:00:00.000Z shift-old reported · HTML report written.',
      '2026-12-22T17:00:00.023Z shift-a queued · Shift queued.',
      '2026-12-22T23:30:55.000Z shift-a reported · HTML report written.',
      '2026-12-22T20:00:00.000Z shift-a testing issue-1 · reported · HTML report written.',
      '2026-12-22T20:05:00.000Z shift-a reported issue-1 · HTML report written.',
      '2026-12-22T20:30:00.000Z shift-a reported · HTML report written.',
      '2026-12-22T23:00:00.000Z shift-a reported · HTML report write failed.',
      '2026-12-22T25:00:00.000Z shift-a reported · HTML report written.',
      'not a journal entry',
    ].join('\r\n');
    const state = checkpoint();
    const page = html(state, { logText });
    const document = markdown(state, { logText });
    expect(document).toContain('Shift started: 2026-12-22T17:00:00.000Z');
    expect(document).toContain('Latest log entry: 2026-12-22T23:30:55.000Z');
    expect(document).toContain('Elapsed: **6h 30m**');
    expect(document).toContain('Completed patrol cycles: **2**');
    expect(page).toContain('<details><summary>Patrol audit log · 6 lines</summary>');
    expect(page).toContain('shift-a testing issue-1 · reported · HTML report written.');
    expect(page).not.toContain('shift-old');
    expect(page).not.toContain('25:00:00');
  });

  it('does not invent patrols without evidence and still renders with the one-argument API', () => {
    const state = checkpoint();
    expect(html(state)).toEqual(html(state, {}));
    expect(markdown(state)).toEqual(markdown(state, {}));
    expect(html(state)).toContain('Patrol timing is unavailable');
    expect(html(state)).not.toContain('<details>');
    expect(markdown(state)).not.toContain('Completed patrol cycles:');
    const logText = '2026-12-23T00:00:05.000Z scouting · Starting inspection.';
    expect(markdown(state, { logText })).toContain('Elapsed: **7h 0m**');
    expect(markdown(state, { logText })).toContain('Completed patrol cycles: **0**');
  });

  it('escapes checkpoint and audit input and separates rollbacks from approval items', () => {
    const payload = '<img src=x onerror=alert(1)> & "quoted"';
    const state = checkpoint({ attempts: [attempt('label-branch', {
      finding: { id: 'label-branch', title: payload, file: payload, sonarKeys: [payload] },
      outcome: 'rolled_back', detail: payload, engine: payload,
    })], recoveries: [{ timestamp: '2026-12-22T17:01:00.000Z', phase: 'testing', findingId: payload }],
    scan: { sonar: payload, local: payload, findings: [], approvals: [] },
    approvals: [{ id: 'review', title: payload, reason: payload }] });
    const page = html(state, { logText: `2026-12-22T17:01:00.000Z shift-a testing · ${payload}` });
    expect(page).not.toContain('<img');
    expect(page).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quoted&quot;');
    expect(page).toContain('Live source untouched');
    expect(page).toContain('Review the rolled-back item manually');
    expect(page).toContain('1 crash recovery event');
    expect(page).not.toContain('Before and after recipe diff');
    expect(page).toContain('Local fixes do not close cloud issues until reanalysis.');
    expect(markdown(state)).not.toContain('<img');
  });
});
