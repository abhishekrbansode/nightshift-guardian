import type { Checkpoint } from './types.js';

interface Section { title: string; rows: string[] }

function evidence(state: Checkpoint): Section[] {
  const attempts = (outcome: 'verified' | 'rolled_back') => state.attempts.filter(item => item.outcome === outcome)
    .map(({ finding, engine, detail }) => `${finding.title} [${engine}] — ${detail}${finding.sonarKeys.length ? ` (Sonar: ${finding.sonarKeys.join(', ')})` : ''}`);
  return [
    { title: 'Verified fixes', rows: attempts('verified') },
    { title: 'Rejected / rolled back', rows: attempts('rolled_back') },
    { title: 'Crash recovery', rows: state.recoveries.map(event => `${event.timestamp} — resumed ${event.phase}${event.findingId ? ` (${event.findingId})` : ''}.`) },
    { title: 'SonarQube Cloud & local checks', rows: [state.scan?.sonar ?? 'Not checked.',
      `Baseline: ${state.scan?.local ?? 'Not checked.'}`, 'Local fixes do not close cloud issues until reanalysis.'] },
    { title: 'Human approval', rows: state.approvals.map(item => `${item.title} — ${item.reason}`) },
  ];
}

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function markdownText(text: string): string {
  return escapeHtml(text).replaceAll(/([\\`*_\[\]])/g, '\\$1').replaceAll(/\s+/g, ' ');
}

export function markdown(state: Checkpoint): string {
  const sections = evidence(state).map(({ title, rows }) =>
    `## ${title}\n\n${rows.length ? rows.map(row => `- ${markdownText(row)}`).join('\n') : '- None recorded.'}`);
  return `# NightShift Guardian · Morning report\n\nShift started ${state.created} (UTC).\n\n${sections.join('\n\n')}\n`;
}

export function html(state: Checkpoint): string {
  const fixed = state.attempts.filter(item => item.outcome === 'verified').length;
  const sections = evidence(state).map(({ title, rows }) => `<section><h2>${escapeHtml(title)}</h2>${rows.length
    ? `<ul>${rows.map(row => `<li>${escapeHtml(row)}</li>`).join('')}</ul>` : '<p>None recorded.</p>'}</section>`);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>NightShift Guardian | Morning report</title>
<style>
:root{color-scheme:dark;background:#10151f;color:#ebf2ff;font:1rem/1.55 system-ui,sans-serif}
body{width:min(70rem,92%);margin:3rem auto}header{border-bottom:1px solid #3b5068;padding-bottom:1.5rem}
h1{font-size:clamp(2rem,6vw,4rem);line-height:1.05;margin:.2em 0}h2{font-size:1.1rem;margin:0 0 .5rem}
p,li{color:#c4d3e7}ul{padding-left:1.2rem}li+li{margin-top:.6em}.eyebrow{color:#83e2cb;letter-spacing:.15em;text-transform:uppercase}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,23rem),1fr));gap:1rem;margin-top:1.5rem}
section{border:1px solid #3b5068;background:#192434;border-radius:1rem;padding:1rem 1.35rem;overflow-wrap:anywhere}
</style></head><body><header><p class="eyebrow">Warehouse maintenance / shift briefing</p>
<h1>NightShift Guardian</h1><p>${fixed} verified · ${state.attempts.length - fixed} rejected · ${state.recoveries.length} recoveries · ${state.approvals.length} for review</p>
<p>Shift started ${escapeHtml(state.created)} (UTC).</p></header><main>${sections.join('\n')}</main></body></html>\n`;
}
