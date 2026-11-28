# Runbook: how to execute the 6 runs

## Order (interleaved, so drift in time affects both arms equally)

| # | Run ID | RUN_DIR | Protocol file |
|---|---|---|---|
| 1 | `poc-a-run-1` | `runs/poc-a/run-1` | `protocol/POC_A_BASELINE.md` |
| 2 | `poc-b-run-1` | `runs/poc-b/run-1` | `protocol/POC_B_FEEDBACK.md` |
| 3 | `poc-a-run-2` | `runs/poc-a/run-2` | `protocol/POC_A_BASELINE.md` |
| 4 | `poc-b-run-2` | `runs/poc-b/run-2` | `protocol/POC_B_FEEDBACK.md` |
| 5 | `poc-a-run-3` | `runs/poc-a/run-3` | `protocol/POC_A_BASELINE.md` |
| 6 | `poc-b-run-3` | `runs/poc-b/run-3` | `protocol/POC_B_FEEDBACK.md` |

## For each run

1. **New session** in the Claude desktop app (Code tab) on this repository, with **worktree
   enabled** (each run gets its own branch off `main`, so no run can see another run's code).
2. Model **Opus 5.5**, same effort level and same permission mode (auto) for every run. Don't
   change settings between runs.
3. Paste the kickoff prompt below, replacing the three placeholders.
4. **Don't intervene.** If you have to (a permission prompt, a crash), note what and when in
   `runs/INTERVENTIONS.md` on `main` afterwards.
5. When it finishes (`RUN_DIR/DONE` exists): commit everything in the worktree on its branch
   (the app names the branch; renaming it to `run/<RUN-ID>` makes the evaluation easier).
   **Don't merge into `main` until all 6 runs are done.**
6. Write down the session id (the transcript file name under
   `~/.claude/projects/<project>/`). `evaluation/scripts/tokens.mjs` can also find it from the
   `RUN-ID:` line.

## Kickoff prompt (copy exactly)

```
RUN-ID: <RUN-ID>
RUN_DIR: <RUN_DIR>

You are the orchestrator for this run. Read, in order:
1. agents/orchestrator/SOUL.md
2. protocol/ORCHESTRATOR_COMMON.md
3. <PROTOCOL FILE>
4. spec/APP_SPEC.md

Then execute the run end to end, autonomously. Don't ask me anything. When something is
ambiguous, decide and log it in RUN_LOG.md.
```

## After all 6 runs
Follow `protocol/EVALUATION.md`.
