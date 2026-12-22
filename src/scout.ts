import { hasFinding, recipes } from './recipes.js';
import { checkTests, readTarget } from './target.js';
import type { Approval, Finding, Scan } from './types.js';

const issuesUrl = 'https://sonarcloud.io/api/issues/search?componentKeys=abhishekrbansode_nightshift-guardian&resolved=false';
const pageSize = 100;
const maxPages = 5;

interface SonarIssue {
  key: string;
  component: string;
  rule: string;
  message: string;
  line?: number;
}

function parseIssue(data: unknown): SonarIssue {
  if (!data || typeof data !== 'object' || !('key' in data) || typeof data.key !== 'string' ||
      !('component' in data) || typeof data.component !== 'string' ||
      !('rule' in data) || typeof data.rule !== 'string' ||
      !('message' in data) || typeof data.message !== 'string') {
    throw new Error('Unexpected SonarQube issue record');
  }
  return { key: data.key, component: data.component, rule: data.rule, message: data.message.slice(0, 300),
    line: 'line' in data && typeof data.line === 'number' ? data.line : undefined };
}

async function sonarIssues(demo: boolean, fetcher: typeof fetch): Promise<{ status: string; issues: SonarIssue[] }> {
  if (demo) return { status: 'Skipped in offline demo; quality gate not checked.', issues: [] };
  const headers = process.env.SONAR_TOKEN ? { Authorization: `Bearer ${process.env.SONAR_TOKEN}` } : undefined;
  const issues: SonarIssue[] = [];
  try {
    for (let page = 1; page <= maxPages; page++) {
      const response = await fetcher(`${issuesUrl}&ps=${pageSize}&p=${page}`, {
        headers, signal: AbortSignal.timeout(8_000), redirect: 'error',
      });
      if (!response.ok) return { status: `Issue fetch returned HTTP ${response.status}; using local evidence.`, issues };
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || !('issues' in data) || !Array.isArray(data.issues)) {
        throw new Error('Unexpected SonarQube page');
      }
      issues.push(...data.issues.map(parseIssue));
      if (data.issues.length < pageSize) {
        return { status: `${issues.length} open issue records fetched; quality gate not checked.`, issues };
      }
    }
    return { status: `${issues.length} issue records fetched (page limit reached); quality gate not checked.`, issues };
  } catch {
    return { status: 'Issue API unavailable or returned invalid data; using local evidence.', issues };
  }
}

export async function scout(root: string, demo: boolean, fetcher = fetch): Promise<Scan> {
  const [remote, local] = await Promise.all([sonarIssues(demo, fetcher), checkTests(root)]);
  const findings: Finding[] = [];
  const approvals: Approval[] = [];
  const mapped = new Set<string>();
  if (!local.ok) approvals.push({ id: 'failing-baseline', title: 'Investigate the failing baseline', reason: local.detail });
  for (const entry of recipes) {
    const source = await readTarget(root, entry.file);
    if (!hasFinding(source, entry)) continue;
    const line = source.slice(0, source.indexOf(entry.before)).split('\n').length;
    const sonarKeys = remote.issues.filter(issue => entry.rules?.includes(issue.rule.split(':').at(-1) ?? '') &&
      issue.component.endsWith(`:target-app/${entry.file}`) && issue.line === line).map(issue => issue.key);
    sonarKeys.forEach(key => mapped.add(key));
    findings.push({ id: entry.id, title: entry.title, file: entry.file, sonarKeys });
  }
  for (const issue of remote.issues) {
    if (!mapped.has(issue.key)) {
      approvals.push({ id: `sonar:${issue.key}`, title: issue.message,
        reason: `${issue.rule} · ${issue.component}${issue.line ? `:${issue.line}` : ''} · No matching allowlisted edit; review against current source.` });
    }
  }
  return { sonar: remote.status, local: local.detail, findings, approvals };
}
