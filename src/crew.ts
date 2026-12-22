import type { ModelProvider } from '@future-agi/omega-core';
import { agent, runAgent, tool } from '@future-agi/omega-sdk';

const roles = {
  Scout: { id: 'scout', instructions: 'Gather bounded, evidence-backed maintenance findings.' },
  Worker: { id: 'worker', instructions: 'Propose and verify a single bounded maintenance edit.' },
  'Morning Briefer': { id: 'morning-briefer', instructions: 'Report only the facts recorded in the shift journal.' },
};

export async function runCrewStep<T>(role: keyof typeof roles, action: () => Promise<T>): Promise<T> {
  let result: { ok: true; value: T } | { ok: false; error: unknown } | undefined;
  const step = tool({
    name: 'run_shift_step',
    description: 'Run the single assigned, deterministic step.',
    inputSchema: { type: 'object', additionalProperties: false },
    async execute() {
      try {
        result = { ok: true, value: await action() };
        return { completed: true };
      } catch (error) {
        result = { ok: false, error };
        return { completed: false };
      }
    },
  });
  let requested = false;
  const provider: ModelProvider = {
    id: 'nightshift-scripted',
    supports: ['text'],
    async generate() {
      if (requested) return { content: 'Step returned.' };
      requested = true;
      return { content: '', toolCalls: [{ id: 'shift-step', name: step.name, arguments: {} }] };
    },
  };
  await runAgent(agent({ ...roles[role], name: role, model: provider.id, tools: [step] }),
    'Execute this journal step once.', { providers: [provider], maxTurns: 3 });
  if (!result) throw new Error(`${role} did not execute its step.`);
  if (!result.ok) throw result.error;
  return result.value;
}

export async function askWorkerModel(model: string, prompt: string): Promise<string> {
  const response = await runAgent(agent({ ...roles.Worker, name: 'Worker', model, tools: [] }), prompt,
    { maxTurns: 1, providerDefaults: false, run: { signal: AbortSignal.timeout(90_000) } });
  if (response.stopReason || typeof response.content !== 'string') {
    throw new Error('Omega provider did not return a completed text proposal.');
  }
  return response.content;
}
