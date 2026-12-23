# NightShift Guardian

**Omega runs the overnight shift. Tirion proposes the fixes. The Morning Report shows exactly what passed, what was blocked, and what needs a human.** NightShift Guardian maintains a warehouse dispatch library without committing, pushing, or closing SonarQube issues.

## Overnight Shift Proof (7-Hour Autonomous Run)

- **14 automated patrols on a 30-minute cadence.** Started `2026-12-22T17:23:28Z`; the last patrol completed at `2026-12-22T23:54:24Z` (**6h 30m** across the audit log). The next patrol fell past the seven-hour deadline, so the scheduler's normal path was to wait for the deadline and exit. The log ends with a completed report and records **zero crashes or recoveries**; it does not capture a process exit code.
- **4 headless Tirion fixes verified by Vitest:** `fractional-weight`, `cutoff-boundary`, `tracking-trim`, and `unused-reservation`.
- **2 out-of-bounds proposals blocked by the allowlist:** `label-branch` and `overcapacity-test`. Neither ran or touched live source.

**Start with the report:** [Morning Report (HTML)](evidence/overnight-shift/morning-report.html) · [Markdown](evidence/overnight-shift/MORNING_REPORT.md). The HTML puts the before/after diffs and exact Vitest receipts beside each verified fix, explains both rejections, and includes a collapsible timestamped audit trail.

**Verify the run:** [Verified fixes patch](evidence/overnight-shift/verified-fixes.patch) · [Patrol log](evidence/overnight-shift/night-shift.log) ([copy under `runs/`](runs/overnight-shift/night-shift.log)) · [Checkpoint](evidence/overnight-shift/checkpoint.json).

`main` keeps `target-app/` at the pre-shift baseline so `npm run demo` works from a fresh install. The patch preserves the exact overnight edits; `npm run render-evidence` regenerates both reports from the saved checkpoint and log without modifying either input.

## How Omega + Tirion Work Together

| Layer | What it does |
| --- | --- |
| **Omega SDK — Scout, Worker, Morning Briefer** | Scout runs local tests and static checks and can read SonarQube Cloud issues. Worker delegates through Omega's `CommandSubagentRunner`, accepts only an exact allowlisted replacement, then runs Vitest on a staged copy before publishing. Morning Briefer turns the checkpoint and audit log into Markdown and standalone HTML. |
| **Tirion — headless coding worker** | `tirion --prompt` runs in an isolated scratch directory with a filtered environment and fail-on-ask permissions. It returns a text proposal, not a patch applied to the working tree. A tool-free Omega model can be configured as a fallback for CLI, quota, or malformed-response failures. |
| **NightShift runtime — durable supervision** | An atomic, fsynced JSON checkpoint records each step; an OS-backed SQLite lock prevents concurrent shifts against the same journal. A restart resumes from saved progress rather than replaying finished work. |

The scratch directory and filtered environment are not a container sandbox. Run only a trusted Tirion binary and trusted local tests.

## Set up and run

Requires Node.js **22.18+**, npm, and a POSIX host with a writable local filesystem. The live Worker uses an installed, authenticated `tirion` executable on `PATH`. The offline demo needs no credentials.

```sh
npm ci
npm run typecheck
npm test
npm run demo
```

The demo uses explicitly labeled fixture proposals and skips SonarQube Cloud. It copies `target-app/` into `runs/demo/`, leaving the original untouched. Open `runs/demo/morning-report.html` or read `runs/demo/MORNING_REPORT.md`. A finished demo is not replayed; move `runs/demo/` aside to record a fresh demo.

For a live shift:

```sh
cp .env.example .env
# Optionally set SONAR_TOKEN and configure OMEGA_MODEL with its provider credentials.
npm run night-shift -- --hours 6 --interval-min 30
```

Keep the host awake and the process running (for example, in `tmux`). The defaults are six hours and 30 minutes between scans, measured after each report. A scan already underway can finish after the window ends. Restart with the same command after an interruption; an unfinished shift keeps its existing deadline and cadence. Start with a clean checkout, avoid editing the target during the run, and review `git diff -- target-app` in the morning. Reports appear at the repo root, the checkpoint is `state/checkpoint.json`, and timestamped logs append to `runs/night-shift.log`.

## Pull the plug (`SIGKILL` recovery)

1. Move any completed `runs/demo/` directory aside. In terminal A run `npm run demo -- --pause-at testing`.
2. In terminal B, wait for the `testing` checkpoint and find the **Node process**, not its npm wrapper (e.g. `pgrep -af 'node --import tsx src/main.ts --demo --pause-at testing'`). Run `kill -KILL <node-pid>`.
3. Run `npm run demo` again without the pause flag. Check `runs/demo/runs/night-shift.log` for the recovery line and both reports for `resumed testing`. The saved proposal is reused; Scout and the proposal call for that item do not rerun. The automated recovery test sends a real SIGKILL and asserts these behaviors.

The journal fsyncs and atomically replaces each checkpoint. Proposed bytes are saved before testing; the successful test receipt is saved before publishing. Publishing compares the file with both the original and candidate, so a crash after replacement will not repeat the write, and detected source drift will not be overwritten. A step that dies **before** saving its result can run again (for example a pending provider request or a test); exactly-once external billing is not guaranteed. Do not edit the checkpoint while a shift is active. For a fresh live shift after abandoning an unfinished one, stop its process and archive `state/` first.

## SonarQube Cloud

Scout reads open issues for `abhishekrbansode_nightshift-guardian` with optional `SONAR_TOKEN` Bearer auth and falls back to local evidence if the API is unavailable. The saved shift fetched **zero open issue records**; it did **not** check the quality gate. Local fixes do not close cloud issues until reanalysis.

For manual or CI analysis, configure that analysis method in SonarQube Cloud and use an authenticated SonarScanner with analysis permission:

```sh
npm run coverage
sonar-scanner -Dsonar.qualitygate.wait=true
```

Omega references: [39 · Crash-safe workflow](https://github.com/future-agi/omega/tree/main/examples/cookbook/39-crash-safe-workflow), [41 · Nightly scheduled agent](https://github.com/future-agi/omega/tree/main/examples/cookbook/41-nightly-scheduled-agent), and [52 · Supervise CLI subagents](https://github.com/future-agi/omega/tree/main/examples/cookbook/52-supervise-cli-subagents).
## AI Tools Used

- **Tirion (`gpt-6.2-sol`):** Built the codebase interactively and ran headless (`tirion --prompt`) as the overnight Worker.
- **Omega (`@future-agi/omega-core`, `omega-sdk`, `omega-memory`):** Orchestrated the three-agent crew (`Scout`, `Worker`, `Morning Briefer`) and `CommandSubagentRunner` supervision.
- **Gemini:** Used as a planning, architecture-review, and pre-submission QA collaborator.
