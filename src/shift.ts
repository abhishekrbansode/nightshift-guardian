import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { html, markdown } from './briefer.js';
import { runCrewStep } from './crew.js';
import { atomicWrite, isMissing, log, readJson, saveJson } from './journal.js';
import { scout } from './scout.js';
import type { Checkpoint, Phase } from './types.js';
import { prepare, publish, verify } from './worker.js';

export interface ShiftOptions {
  home: string;
  root: string;
  hours: number;
  intervalMs: number;
  demo: boolean;
  pauseAt?: Phase;
}

export async function runShift(options: ShiftOptions): Promise<void> {
  const checkpoint = join(options.home, 'state', 'checkpoint.json');
  const logFile = join(options.home, 'runs', 'night-shift.log');
  const worker = { ...options, scratch: join(options.home, 'state', 'scratch') };
  const previous = await readJson<Checkpoint>(checkpoint);
  if (previous && previous.version !== 1) throw new Error('Unsupported checkpoint version.');
  const now = Date.now();
  const canResume = previous && (options.demo || previous.phase !== 'reported' || previous.deadline > now);
  const state: Checkpoint = canResume ? previous : {
    version: 1, id: randomUUID(), phase: 'queued', created: new Date(now).toISOString(),
    deadline: options.demo ? now : now + options.hours * 3_600_000,
    intervalMs: options.intervalMs, nextTick: now, pending: [], attempts: [], approvals: [], recoveries: [],
  };

  async function persist(message: string): Promise<void> {
    await saveJson(checkpoint, state);
    await log(logFile, `${state.id} ${state.phase}${state.current ? ` ${state.current.id}` : ''} · ${message}`);
  }

  async function transition(phase: Phase, message: string): Promise<void> {
    state.phase = phase;
    await persist(message);
  }

  function current() {
    if (!state.current) throw new Error(`Missing current finding for ${state.phase}.`);
    return state.current;
  }

  function candidate() {
    if (!state.candidate) throw new Error(`Missing candidate for ${state.phase}.`);
    return state.candidate;
  }

  async function reportOptions() {
    try {
      return { logText: await readFile(logFile, 'utf8') };
    } catch (error) {
      if (!isMissing(error)) throw error;
      return {};
    }
  }

  function writeMarkdown(evidence: { logText?: string }) {
    return atomicWrite(join(options.home, 'MORNING_REPORT.md'), markdown(state, evidence));
  }

  function writeHtml(evidence: { logText?: string }) {
    return atomicWrite(join(options.home, 'morning-report.html'), html(state, evidence));
  }

  async function finish(outcome: 'verified' | 'rolled_back', engine: string, detail: string): Promise<void> {
    state.attempts.push({ finding: current(), outcome, engine, detail });
    await transition(outcome, detail.replaceAll(/\s+/g, ' '));
  }

  if (canResume && state.phase !== 'reported') {
    state.recoveries.push({ timestamp: new Date().toISOString(), phase: state.phase, findingId: state.current?.id });
    await persist('Recovery: continuing from the last durable step.');
    if (state.phase === 'reporting_html') {
      // Refresh an already-published report only because recovery added new evidence.
      await runCrewStep('Morning Briefer', async () => writeMarkdown(await reportOptions()));
    }
  } else if (!canResume) {
    await persist('Shift queued.');
  }

  while (true) {
    if (options.pauseAt === state.phase) await wait(2_147_483_647);
    switch (state.phase) {
      case 'queued':
        await transition('scouting', 'Starting SonarQube and local inspection.');
        break;
      case 'scouting': {
        state.scan = await runCrewStep('Scout', () => scout(options.root, options.demo));
        const attempted = new Set(state.attempts.map(item => item.finding.id));
        state.pending = state.scan.findings.filter(item => !attempted.has(item.id));
        const approvals = new Map(state.approvals.map(item => [item.id, item]));
        for (const item of state.scan.approvals) approvals.set(item.id, item);
        state.approvals = [...approvals.values()];
        await nextFinding();
        break;
      }
      case 'fixing': {
        const result = await runCrewStep('Worker', () => prepare(worker, current()));
        if ('reason' in result) {
          await finish('rolled_back', result.engine, `${result.reason} Live source unchanged.`);
        } else {
          state.candidate = result;
          await transition('testing', `Proposal staged in checkpoint (${result.proposal.engine}).`);
        }
        break;
      }
      case 'testing': {
        const proposal = candidate().proposal;
        const result = await runCrewStep('Worker', () => verify(worker, current(), candidate()));
        if (result.ok) {
          state.testDetail = result.detail;
          await transition('publishing', result.detail);
        } else {
          await finish('rolled_back', proposal.engine, `${proposal.note} ${result.detail} Live source unchanged.`);
        }
        break;
      }
      case 'publishing': {
        const proposal = candidate().proposal;
        const kept = await publish(options.root, current(), candidate());
        if (kept) {
          await finish('verified', proposal.engine, `${proposal.note} ${state.testDetail}`);
        } else {
          await finish('rolled_back', proposal.engine, 'Source changed after the proposal was staged; the current file was not overwritten.');
        }
        break;
      }
      case 'verified':
      case 'rolled_back':
        await nextFinding();
        break;
      case 'reporting_markdown':
        await runCrewStep('Morning Briefer', async () => writeMarkdown(await reportOptions()));
        await transition('reporting_html', 'Markdown report written.');
        break;
      case 'reporting_html':
        await runCrewStep('Morning Briefer', async () => writeHtml(await reportOptions()));
        state.nextTick = Date.now() + state.intervalMs;
        await transition('reported', 'HTML report written.');
        break;
      case 'reported':
        // The completion line only exists after the initial HTML write. Refresh both
        // from the real log, also covering restarts between that line and this refresh.
        await runCrewStep('Morning Briefer', async () => {
          const evidence = await reportOptions();
          await writeMarkdown(evidence);
          await writeHtml(evidence);
        });
        if (options.demo || state.nextTick >= state.deadline || Date.now() >= state.deadline) {
          if (!options.demo) await wait(Math.max(0, state.deadline - Date.now()));
          return;
        }
        await wait(Math.max(0, state.nextTick - Date.now()));
        await transition('queued', 'Next scan queued.');
        break;
      default:
        throw new Error(`Unknown checkpoint phase: ${String(state.phase)}`);
    }
  }

  async function nextFinding(): Promise<void> {
    state.current = state.pending.shift();
    state.candidate = undefined;
    state.testDetail = undefined;
    if (state.current) await transition('fixing', 'Starting bounded repair.');
    else await transition('reporting_markdown', 'Queue drained; compiling evidence.');
  }
}
