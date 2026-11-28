# POC A: orchestrator + builders (no feedback agent)

Follow `protocol/ORCHESTRATOR_COMMON.md`.

## How you verify
Verify the way you normally would: run the build, run the tests, start the app, probe the API,
look at screenshots, and use your builders (for example `qa-engineer`) to test and fix. You are
responsible for quality.

**Don't use the `feedback-reviewer` agent in this run.**

`run.json` → `"poc": "A"`, `"feedbackRounds": 0`.
