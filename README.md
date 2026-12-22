# NightShift Guardian

NightShift Guardian is a three-agent Omega crew that checks a warehouse dispatch library overnight, keeps only verified maintenance edits, and leaves a morning briefing. It never commits, pushes, or closes SonarQube issues.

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

## What the crew does

| Agent | Responsibility |
| --- | --- |
| **Scout** | Reads open issues for `abhishekrbansode_nightshift-guardian` with optional Bearer authentication. Runs the target suite and scans for six known findings: fractional billing, exact cutoff, repeated trimming, redundant Boolean comparison, unused reservation, and missing overload coverage. Only a known rule, file, and line can link a Sonar issue to an automatic edit; unmatched issues and failing baselines go to human review. A clean scan can find nothing. |
| **Worker** | Uses Omega's `CommandSubagentRunner` to call `tirion --prompt` in an empty scratch directory with a filtered environment and fail-on-ask permissions. Tirion supplies a text proposal, not a working-tree patch. CLI, quota, and malformed-response failures fall back to a tool-free Omega model if configured. Only an exact preapproved text replacement for the detected span can be tested. The candidate runs in a fresh copy with the target Vitest suite, including focused regression assertions for the two behavior fixes. Rejected candidates never touch live files. |
| **Morning Briefer** | Writes Markdown and self-contained HTML from the journal. Reports distinguish locally verified fixes, discarded attempts, recoveries, Sonar API status and human-review items. A locally verified fix does not mean the cloud issue is closed or the quality gate has passed. |

The three roles execute journal steps through Omega SDK agents with a deterministic tool dispatcher; model inference is needed only for live proposals. The project installs Omega Core, SDK, and Memory from `@future-agi`, and uses TypeScript, tsx, Vitest, V8 coverage, Node file I/O and an OS-backed SQLite lock. Application recovery uses the explicit JSON journal, not conversation memory. The subprocess work directory and environment filtering are not a container sandbox; run only a trusted Tirion binary and trusted local tests.

## Pull the plug

1. Move any completed `runs/demo/` directory aside. In terminal A run `npm run demo -- --pause-at testing`.
2. In terminal B, wait for the `testing` checkpoint and find the **Node process**, not its npm wrapper (e.g. `pgrep -af 'node --import tsx src/main.ts --demo --pause-at testing'`). Run `kill -KILL <node-pid>`.
3. Run `npm run demo` again without the pause flag. Check `runs/demo/runs/night-shift.log` for the recovery line and both reports for `resumed testing`. The saved proposal is reused; Scout and the proposal call for that item do not rerun. The automated recovery test sends a real SIGKILL and asserts these behaviors.

The journal fsyncs and atomically replaces each checkpoint. Proposed bytes are saved before testing; the successful test receipt is saved before publishing. Publishing compares the file with both the original and candidate, so a crash after replacement will not repeat the write, and detected source drift will not be overwritten. A step that dies **before** saving its result can run again (for example a pending provider request or a test); exactly-once external billing is not guaranteed. Do not edit the checkpoint while a shift is active. For a fresh live shift after abandoning an unfinished one, stop its process and archive `state/` first.

## SonarQube Cloud

`sonar-project.properties` identifies the project and includes the crew and target source and tests. From a clean checkout, run `npm run coverage` to generate `coverage/lcov.info`. With analysis permission and an authenticated SonarScanner on `PATH`, run `sonar-scanner -Dsonar.qualitygate.wait=true`. If using CI/manual analysis with LCOV, configure the project to use that analysis method rather than automatic analysis. The target intentionally contains findings; the actual gate depends on the project's active profile, new-code baseline, and analyzed revision. Scout reads issue status only; it does not run or certify cloud analysis.

Omega references: [39 · Crash-safe workflow](https://github.com/future-agi/omega/tree/main/examples/cookbook/39-crash-safe-workflow), [41 · Nightly scheduled agent](https://github.com/future-agi/omega/tree/main/examples/cookbook/41-nightly-scheduled-agent), and [52 · Supervise CLI subagents](https://github.com/future-agi/omega/tree/main/examples/cookbook/52-supervise-cli-subagents).