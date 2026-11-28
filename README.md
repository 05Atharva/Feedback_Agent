# Feedback Agent POC

**Does an independent feedback agent make a team of AI coding agents better?**

Two Claude Code workflows build the same medium-sized full-stack app, **Ledgerly**, a personal
finance and expense tracker (React + Express + SQLite, full CRUD, dashboard, budgets, CSV export).

| | POC A: open loop | POC B: closed loop |
|---|---|---|
| Orchestrator | Claude Opus 5.5 | Claude Opus 5.5 |
| Builders (parallel subagents) | Claude Sonnet 5.5: backend, frontend, QA | same |
| Feedback agent | none | independent Sonnet 5.5 reviewer: measures the output against the spec and feeds the error signal back to the orchestrator |

```
            setpoint                          plant                output
spec ───► orchestrator ───► builder subagents ───► app ──┬──►
               ▲                                         │
               └──────── feedback agent (sensor) ◄───────┘   (POC B only)
```

Each arm runs **3 times** in fresh, isolated sessions. Both are scored with the same scripts:
hidden acceptance tests, a blind judge, static analysis, coverage, Lighthouse/axe, and exact
token cost from the Claude Code transcripts.

## Repository map

| Path | What it is |
|---|---|
| [EXPERIMENT.md](EXPERIMENT.md) | Pre-registration: hypotheses, design, metrics, analysis rules (frozen before any run) |
| [spec/APP_SPEC.md](spec/APP_SPEC.md) | The app spec, the single source of truth for every agent |
| [agents/](agents/) | Each agent's `SOUL.md` (identity and values) and `AGENT.md` (operating prompt) |
| `.claude/agents/` | Generated Claude Code subagent definitions (`npm run build-agents --prefix evaluation`) |
| [protocol/](protocol/) | Orchestrator protocols for POC A and B, the runbook, the evaluation steps |
| [evaluation/](evaluation/) | Metrics, token accounting, blinding, comparison scripts, judge rubric, pricing |
| [tools/](tools/) | Screenshot helper, available equally to every agent in both arms |
| `runs/` | Run outputs: `runs/poc-{a,b}/run-{1,2,3}/` with `app/`, `RUN_LOG.md`, `run.json`, `feedback/` (B) |
| `report/` | Results tables, charts and write-up (generated after the runs) |

## How to reproduce
1. `npm install --prefix tools` and `npm install --prefix evaluation`
2. Run the 6 sessions as described in [protocol/RUNBOOK.md](protocol/RUNBOOK.md).
3. Evaluate with [protocol/EVALUATION.md](protocol/EVALUATION.md).

The hidden acceptance tests stay sealed outside the repo until all runs finish. Their SHA-256
is committed in `evaluation/SEALED_TESTS.sha256`, so anyone can check they weren't changed
after the results came in.
