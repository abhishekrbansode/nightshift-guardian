import { reportStyles } from './briefer-style.js';
import { recipes } from './recipes.js';
import type { Attempt, Checkpoint } from './types.js';

interface ReportOptions { logText?: string }
interface Timeline {
  lines: string[];
  latest: string;
  duration?: string;
  patrols: number;
}

const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const phases = new Set(['queued', 'scouting', 'fixing', 'testing', 'publishing', 'verified', 'rolled_back',
  'reporting_markdown', 'reporting_html', 'reported']);
const cloudNote = 'Local fixes do not close cloud issues until reanalysis.';

function parseLogLine(line: string) {
  // Only the timestamp and up to four header tokens are needed; the message is untouched apart from its leading whitespace.
  const [stamp, first, second, third, fourth] = line.matchAll(/\S+/g);
  if (stamp?.index !== 0 || !isoTimestamp.test(stamp[0])) return undefined;
  const timestamp = stamp[0];

  function readEntry(shiftId: string | undefined, phase: string | undefined, finding: string | undefined,
    separator: RegExpExecArray | undefined) {
    if (!phase || !phases.has(phase) || separator?.[0] !== '·' || separator.index + 1 >= line.length) return undefined;
    const message = line.slice(separator.index + 1).trimStart();
    if (/[\r\n\u2028\u2029]/.test(message)) return undefined;
    return { timestamp, shiftId, phase, finding, message };
  }

  // Preserve the original preference for interpreting tokens as shift ID and finding before omitting either.
  return readEntry(first?.[0], second?.[0], third?.[0], fourth)
    ?? readEntry(first?.[0], second?.[0], undefined, third)
    ?? readEntry(undefined, first?.[0], second?.[0], third)
    ?? readEntry(undefined, first?.[0], undefined, second);
}

function timelineFromLog(state: Checkpoint, logText?: string): Timeline | undefined {
  const lines: string[] = [];
  let latest = '';
  let end = -Infinity;
  let patrols = 0;
  for (const line of logText?.split(/\r?\n/) ?? []) {
    const entry = parseLogLine(line);
    if (!entry) continue;
    const { timestamp, shiftId, phase, finding, message } = entry;
    const time = Date.parse(timestamp);
    if ((shiftId && shiftId !== state.id) || !Number.isFinite(time)) continue;
    lines.push(line);
    if (phase === 'reported' && !finding && message === 'HTML report written.') patrols++;
    if (time > end) {
      end = time;
      latest = timestamp;
    }
  }
  if (!lines.length) return undefined;
  const minutes = Math.floor((end - Date.parse(state.created)) / 60_000);
  const duration = minutes >= 0 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : undefined;
  return { lines, latest, duration, patrols };
}

function evidence(state: Checkpoint, options?: ReportOptions) {
  return {
    fixed: state.attempts.filter(item => item.outcome === 'verified'),
    rejected: state.attempts.filter(item => item.outcome === 'rolled_back'),
    recovery: state.recoveries.map(event => `${event.timestamp} — resumed ${event.phase}${event.findingId ? ` (${event.findingId})` : ''}.`),
    approvals: state.approvals,
    sonar: state.scan?.sonar ?? 'Not checked.',
    baseline: state.scan?.local ?? 'Not checked.',
    timeline: timelineFromLog(state, options?.logText),
  };
}

type Briefing = ReturnType<typeof evidence>;

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function markdownText(text: string): string {
  return escapeHtml(text).replaceAll(/([\\`*_\[\]])/g, '\\$1').replaceAll(/[\r\n]+/g, ' ');
}

function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function summary({ fixed, rejected, timeline, recovery }: Briefing): string {
  const fixes = countLabel(fixed.length, 'fix', 'fixes');
  const patrols = timeline ? `The audit log records ${countLabel(timeline.patrols, 'completed patrol')}` : 'Patrol timing is unavailable';
  return `Vitest verified ${fixes}, and the Worker left ${countLabel(rejected.length, 'rejected attempt')} unapplied. ` +
    `${patrols}; the checkpoint records ${countLabel(recovery.length, 'crash recovery event')}.`;
}

function diffLines(attempt: Attempt): { marker: '-' | '+'; text: string }[] {
  const recipe = recipes.find(entry => entry.id === attempt.finding.id);
  if (!recipe) return [];
  const lines = (snippet: string, marker: '-' | '+') => snippet ?
    snippet.replace(/\n$/, '').split('\n').map(text => ({ marker, text })) : [];
  return [...lines(recipe.before, '-'), ...lines(recipe.after, '+')];
}

function markdownDiff(attempt: Attempt): string {
  const diff = diffLines(attempt).map(({ marker, text }) => `${marker} ${text}`).join('\n');
  return diff ? `\n\n\`\`\`diff\n${diff}\n\`\`\`` : '\n\nNo matching recipe snippet recorded.';
}

function attemptMarkdown(attempt: Attempt): string {
  const { finding, engine, detail } = attempt;
  const sonar = finding.sonarKeys.length ? ` · Sonar: ${finding.sonarKeys.join(', ')}` : '';
  return `### ${markdownText(finding.title)}\n\n${markdownText(`${finding.file} · ${engine}${sonar}`)}\n\n${markdownText(detail)}`;
}

function markdownList(rows: string[]): string {
  return rows.length ? rows.map(row => `- ${markdownText(row)}`).join('\n') : 'None recorded.';
}

export function markdown(state: Checkpoint, options?: ReportOptions): string {
  const data = evidence(state, options);
  const { timeline, fixed, rejected } = data;
  const timing = timeline ? `\n- Latest log entry: ${timeline.latest}\n- Elapsed: **${timeline.duration ?? 'Unavailable'}**\n- Completed patrol cycles: **${timeline.patrols}**` : '';
  const fixes = fixed.map(attempt => attemptMarkdown(attempt) + markdownDiff(attempt)).join('\n\n');
  const rollbacks = rejected.map(attempt => `${attemptMarkdown(attempt)}\n\n**Live source untouched by the Worker.**`).join('\n\n');
  return `# NightShift Guardian · Morning report\n\n${summary(data)}\n\n` +
    `- Shift started: ${markdownText(state.created)} (UTC)${timing}\n\n` +
    `## Verified fixes\n\n${fixes || 'None recorded.'}\n\n## Rejected / rolled back\n\n${rollbacks || 'None recorded.'}\n\n` +
    `## Crash recovery\n\n${markdownList(data.recovery)}\n\n` +
    `## SonarQube Cloud & local checks\n\n${markdownList([data.sonar, `Baseline: ${data.baseline}`, cloudNote])}\n\n` +
    `## Human approval\n\n${markdownList(data.approvals.map(item => `${item.title} — ${item.reason}`))}\n`;
}

function pill(text: string, tone = ''): string {
  return `<span class="pill ${tone}">${escapeHtml(text)}</span>`;
}

function metric(label: string, value: number | undefined, tone: string): string {
  return `<div class="metric"><dt>${label}</dt><dd>${pill(value?.toString() ?? 'Not recorded', tone)}</dd></div>`;
}

function htmlDiff(attempt: Attempt): string {
  const lines = diffLines(attempt).map(({ marker, text }) =>
    `<span class="${marker === '-' ? 'del' : 'add'}">${marker} ${escapeHtml(text)}</span>`);
  return lines.length ? `<pre class="diff" aria-label="Before and after recipe diff"><code>${lines.join('')}</code></pre>` :
    '<p class="detail">No matching recipe snippet recorded.</p>';
}

function attemptCard(attempt: Attempt): string {
  const { finding, engine, detail } = attempt;
  const verified = attempt.outcome === 'verified';
  const sonar = finding.sonarKeys.length ? ` · Sonar: ${escapeHtml(finding.sonarKeys.join(', '))}` : '';
  return `<article class="card${verified ? '' : ' rejected'}">
  <div class="card-head"><h3>${escapeHtml(finding.title)}</h3>${pill(engine)}</div>
  <p class="meta"><code>${escapeHtml(finding.file)}</code>${sonar}</p>
  <p class="detail"><strong>${verified ? 'Vitest verification' : 'Why it was not applied'}:</strong> ${escapeHtml(detail)}</p>
  ${verified ? htmlDiff(attempt) : `<p class="meta">${pill('Live source untouched', 'ok')} <span>by the Worker</span></p>`}
</article>`;
}

function cardGrid(attempts: Attempt[], empty: string): string {
  return attempts.length ? `<div class="grid">${attempts.map(attemptCard).join('\n')}</div>` : `<p>${empty}</p>`;
}

function timingHtml(state: Checkpoint, timeline?: Timeline): string {
  return `<dl class="timing">
  <div><dt class="label">Shift started (UTC)</dt><dd><time>${escapeHtml(state.created)}</time></dd></div>
  <div><dt class="label">Latest log entry</dt><dd>${timeline ? `<time>${escapeHtml(timeline.latest)}</time>` : 'Not recorded'}</dd></div>
  <div><dt class="label">Elapsed through latest entry</dt><dd>${timeline?.duration ?? 'Not recorded'}</dd></div>
</dl>`;
}

function auditHtml(timeline?: Timeline): string {
  if (!timeline) return '<p>No timestamped audit entries available for this shift.</p>';
  return `<details><summary>Patrol audit log · ${countLabel(timeline.lines.length, 'line')}</summary>
  <pre class="audit"><code>${escapeHtml(timeline.lines.join('\n'))}</code></pre></details>`;
}

function statusCards({ recovery, sonar, baseline, approvals }: Briefing): string {
  const recoveryBody = recovery.length ? `<ul>${recovery.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ul>` :
    '<p>No crash recovery events recorded.</p>';
  const approvalBody = approvals.length ? `<ul>${approvals.map(({ title, reason }) =>
    `<li><strong>${escapeHtml(title)}</strong> — ${escapeHtml(reason)}</li>`).join('')}</ul>` :
    '<p>No approval items recorded in the checkpoint.</p>';
  return `<div class="status-grid">
  <article class="status"><h3>Crash Recovery</h3>${pill(recovery.length ? 'Resume recorded' : 'None recorded', recovery.length ? '' : 'off')}
  ${recoveryBody}</article>
  <article class="status"><h3>SonarQube Cloud &amp; Local Checks</h3>${pill('Scan status')}
  <p>${escapeHtml(sonar)}</p><p><strong>Local baseline:</strong> ${escapeHtml(baseline)}</p><p>${cloudNote}</p></article>
  <article class="status"><h3>Human Approval</h3>${pill(approvals.length ? 'Review requested' : 'None requested', approvals.length ? 'warn' : 'off')}
  ${approvalBody}</article></div>`;
}

function morningActions(rejectedCount: number): string {
  const review = rejectedCount ? `<li>Review ${rejectedCount === 1 ? 'the rolled-back item' : `the ${rejectedCount} rolled-back items`} manually before attempting a broader fix.</li>` : '';
  return `<aside class="status"><h2>Next Morning Actions</h2><ul class="checklist">
    <li>Inspect <code>git diff -- target-app</code> before accepting the verified edits.</li>${review}
    <li>Run SonarQube Cloud reanalysis on the revision you intend to keep and check its quality gate.</li>
  </ul></aside>`;
}

export function html(state: Checkpoint, options?: ReportOptions): string {
  const data = evidence(state, options);
  const { fixed, rejected, timeline, recovery, approvals } = data;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Good Morning Briefing | NightShift Guardian</title><style>${reportStyles}</style></head>
<body><header class="shell"><p class="eyebrow">NightShift Guardian / overnight engineering report</p>
<h1>Good Morning Briefing</h1><p class="summary">${escapeHtml(summary(data))}</p>${timingHtml(state, timeline)}</header>
<main class="shell">
<dl class="metrics" aria-label="Shift at a glance">
  ${metric('Verified Fixes', fixed.length, 'ok')}
  ${metric('Guardrail Rollbacks', rejected.length, rejected.length ? 'warn' : 'off')}
  ${metric('Patrol Cycles', timeline?.patrols, timeline ? '' : 'off')}
  ${metric('Crash Recoveries', recovery.length, recovery.length ? '' : 'off')}
  ${metric('Human Review', approvals.length, approvals.length ? 'warn' : 'off')}
</dl>
<section class="section"><div class="section-head"><span class="section-id">01 / Repairs</span><h2>Verified Fixes</h2>
  <p class="ledger">${fixed.length} verified · ${rejected.length} rejected</p></div>
  ${cardGrid(fixed, 'No fixes verified this shift.')}</section>
<section class="section"><div class="section-head"><span class="section-id">02 / Guardrails</span><h2>Rejected / Rolled Back</h2></div>
  ${cardGrid(rejected, 'No rejected or rolled-back attempts recorded.')}</section>
<section class="section"><div class="section-head"><span class="section-id">03 / Handoff</span><h2>Shift Status</h2></div>
  ${statusCards(data)}</section>
${morningActions(rejected.length)}
<section class="section"><div class="section-head"><span class="section-id">04 / Evidence</span><h2>Patrol Audit</h2></div>
  ${auditHtml(timeline)}</section>
</main><footer class="shell">Source: shift checkpoint and matching audit-log entries. Diffs show the recorded fixes’ recipe spans.</footer>
</body></html>\n`;
}
