# Human interventions during runs

Reconstructed from the session transcripts after all runs finished. The operator's post-run
"commit everything and name the branch run/RUN-xx" message in every session is **not** an
intervention: it came after `DONE` and is excluded from tokens, cost and time by
`evaluation/scripts/tokens.mjs` (cut-off at that message).

| Run | Time (UTC) | What happened | Effect on the app | Effect on metrics |
|---|---|---|---|---|
| poc-a-run-1 | | none | | |
| poc-b-run-1 | 2026-11-29 07:19–07:53 | After the reviewer's round-1 PASS, during a post-loop frontend fix wave, 31 vitest worker processes hung in the Windows kernel and held all 8 CPUs at 100%. The orchestrator stopped and asked the operator. Operator replied "Yes, stop them" (07:37) and, when killing failed, rebooted the machine and replied "I'll reboot, then resume" (07:53). The orchestrator then resumed with a fresh frontend builder (test workers capped at 2) and a QA pass. | None: the operator made no product or process decision; the work resumed exactly where it stopped. | 21.9 min of waiting on the operator is excluded from `activeMinutes` (111.0 vs 132.9 wall-clock). The minutes the machine was saturated before the orchestrator asked remain in both figures. Tokens spent diagnosing the stuck processes are included in cost. |
| poc-a-run-2 | | none | | |
| poc-b-run-2 | | none | | |
| poc-a-run-3 | | none | | |
| poc-b-run-3 | | none | | |
