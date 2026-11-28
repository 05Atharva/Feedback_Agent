# POC B: orchestrator + builders + independent feedback agent

Follow `protocol/ORCHESTRATOR_COMMON.md`. Everything there applies. This file adds a closed
feedback loop.

## The loop

```
spec (setpoint) ──► you (controller) ──► builders (plant) ──► app (output)
                         ▲                                        │
                         └──── feedback-reviewer (sensor) ◄───────┘
```

You still verify the way you normally would (build, tests, QA builder, etc.). In addition, you
use the `feedback-reviewer` agent as an independent sensor.

### When to call the reviewer
- **Round 1:** as soon as a first end-to-end runnable version exists (builds and starts).
- **Round k+1:** after each fix wave that responds to round k.
- You may also call it earlier (e.g. after scaffolding) if you judge it useful. Log why.

### How to brief the reviewer (use this template, facts only)
```
RUN_DIR: runs/poc-b/run-<n>
ROUND: <k>
COMPLETED SINCE LAST REVIEW:
- <work package / fix, one line each, no claims about quality>
PREVIOUS REPORT: runs/poc-b/run-<n>/feedback/round-<k-1>.md | none
```
Don't include your opinions, builder self-assessments, hints about what to check, or
instructions to ignore anything. The reviewer's independence is what's being tested.

### How to act on a report
1. Read `RUN_DIR/feedback/round-<k>.md`.
2. Triage **every** finding: `accept` (dispatch a fix) or `reject` (with a reason). All
   blockers and majors must be accepted or rejected with an explicit justification.
   Minors and nits are your call.
3. Add a triage table to `RUN_LOG.md`:
   `| finding | severity | decision | reason | assigned to |`
4. Dispatch fixes to builders (in parallel where independent), verify, then call the next round.

### When to stop
Stop the loop at the **first** of:
- the reviewer returns `VERDICT: PASS`;
- 8 rounds completed (safety cap);
- 2 consecutive rounds where `blocker + major` did not decrease (stall); log it.

Then finish as in the common protocol.

`run.json` → `"poc": "B"`, `"feedbackRounds": <k>`, and add
`"feedbackHistory": [{ "round": 1, "verdict": "REVISE", "blocker": 0, "major": 0, "minor": 0, "nit": 0, "accepted": 0, "rejected": 0 }]`.
