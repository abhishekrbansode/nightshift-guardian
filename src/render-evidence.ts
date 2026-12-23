import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { html, markdown } from './briefer.js';
import { atomicWrite } from './journal.js';
import type { Checkpoint } from './types.js';

const evidence = new URL('../evidence/overnight-shift/', import.meta.url);
const [checkpointText, logText] = await Promise.all([
  readFile(new URL('checkpoint.json', evidence), 'utf8'),
  readFile(new URL('night-shift.log', evidence), 'utf8'),
]);
const state = JSON.parse(checkpointText) as Checkpoint;
if (state.version !== 1) throw new Error('Unsupported evidence checkpoint version.');
const options = { logText };
await Promise.all([
  atomicWrite(fileURLToPath(new URL('MORNING_REPORT.md', evidence)), markdown(state, options)),
  atomicWrite(fileURLToPath(new URL('morning-report.html', evidence)), html(state, options)),
]);
console.log('Rendered Markdown and HTML in evidence/overnight-shift/.');
