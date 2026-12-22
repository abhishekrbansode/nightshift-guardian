export type Phase = 'queued' | 'scouting' | 'fixing' | 'testing' | 'publishing' |
  'verified' | 'rolled_back' | 'reporting_markdown' | 'reporting_html' | 'reported';

export interface Finding {
  id: string;
  title: string;
  file: string;
  sonarKeys: string[];
}

export interface Approval {
  id: string;
  title: string;
  reason: string;
}

export interface Scan {
  sonar: string;
  local: string;
  findings: Finding[];
  approvals: Approval[];
}

export type Proposal = { engine: 'Tirion' | 'Omega model' | 'Demo fixture'; replacement: string; note: string };
export interface Candidate {
  original: string;
  updated: string;
  proposal: Proposal;
}

export interface Attempt {
  finding: Finding;
  outcome: 'verified' | 'rolled_back';
  engine: string;
  detail: string;
}

export interface Checkpoint {
  version: 1;
  id: string;
  phase: Phase;
  created: string;
  deadline: number;
  intervalMs: number;
  nextTick: number;
  scan?: Scan;
  pending: Finding[];
  current?: Finding;
  candidate?: Candidate;
  testDetail?: string;
  attempts: Attempt[];
  approvals: Approval[];
  recoveries: { timestamp: string; phase: Phase; findingId?: string }[];
}
