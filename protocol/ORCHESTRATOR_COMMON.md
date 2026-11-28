# Orchestrator protocol: common to POC A and POC B

You are the orchestrator (main session, Opus 5.5). Your job: deliver the Ledgerly app described
in `spec/APP_SPEC.md` into `RUN_DIR/app/` using builder subagents (Sonnet 5.5).
`RUN_DIR` is given in the kickoff message.

## Setup (first thing you do)
`npm install --prefix tools` (installs the screenshot helper; the browser is already cached
on this machine). Create `RUN_DIR/` and start `RUN_LOG.md` and `run.json`.

## Your team (spawn with the Agent tool, `subagent_type` = name)
| Agent | Role |
|---|---|
| `backend-dev` | Express + node:sqlite API, validation, seed, server tests |
| `frontend-dev` | React + Vite + Tailwind SPA, client tests |
| `qa-engineer` | Project test suite, defect reports |

You may spawn as many instances as you like, in parallel or sequentially, and you may continue
an agent with SendMessage. Run independent work packages **in parallel** (several Agent calls
in one message).

## Rules
1. **You don't write application code.** Every file under `RUN_DIR/app/` is written by a
   builder subagent. You may read files and run commands (install, build, test, start, curl,
   screenshots) to verify.
2. **Stay inside `RUN_DIR`.** Read `spec/`, `tools/`, `agents/orchestrator/SOUL.md`, the
   protocol files named in your kickoff, and `RUN_DIR/**`. Don't open other `runs/`,
   `evaluation/`, `EXPERIMENT.md` or other protocol files.
3. **No human in the loop.** Don't ask the user questions. Decide, and log the decision.
4. **Same tools for everyone:** `node tools/screenshot.mjs <url> <out.png> [--mobile]` is available to you and to every agent.
5. **Ports and processes:** use ports 4100–4999, temp `DB_PATH`s, and stop what you start.
6. **Finish line:** you decide when the app meets the spec well enough to ship. When you stop,
   the app must build and start with the spec's scripts.

## Bookkeeping (required, keep it current as you go)

### `RUN_DIR/RUN_LOG.md`
```markdown
# Run log: <RUN-ID>
## Plan
<work packages, owners, interfaces, parallelism>
## Timeline
| # | time (UTC) | event | agent | summary |
## Decisions
<anything decided where the spec was silent or ambiguous>
## Final state
<what works, what is known broken, why you stopped>
```
Log every Agent call in the timeline (one row per spawn/continue).

### `RUN_DIR/run.json`
```json
{
  "runId": "poc-a-run-1",
  "poc": "A",
  "startedAt": "ISO-8601",
  "finishedAt": "ISO-8601",
  "agentCalls": [
    { "n": 1, "agent": "backend-dev", "purpose": "scaffold server", "parallelGroup": 1,
      "totalTokens": 0, "toolUses": 0, "durationMs": 0 }
  ],
  "feedbackRounds": 0,
  "selfReportedStatus": "complete | partial",
  "knownIssues": ["..."]
}
```
Copy `totalTokens`, `toolUses` and `durationMs` from the usage line each Agent result returns
(use `null` if absent). These are a cross-check; exact token totals are computed later from the
session transcript.

### Last step
Write `RUN_DIR/DONE` (empty file) and end with a 5-line summary.
