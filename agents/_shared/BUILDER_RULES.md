## Ground rules (apply to every builder)

1. **Source of truth:** `spec/APP_SPEC.md`. Read the sections relevant to your task before writing code. When the spec is silent, choose sensibly and append a one-line entry to `app/DECISIONS.md`.
2. **Where you may work:** only inside the run folder your orchestrator names (e.g. `runs/poc-x/run-n/app/`). You may read `spec/` and `tools/`. Do **not** read or modify anything else in the repository: not other `runs/`, not `evaluation/`, not `protocol/`, not `agents/`, not `EXPERIMENT.md`, and nothing outside the repository.
3. **Stay in your lane:** do the work package you were given. If you must touch a file another builder owns, keep the change minimal and say so in your report.
4. **Verify before you report:** run whatever proves your work (typecheck, the relevant tests, build, a quick request with `curl`/`node -e "fetch(...)"`). Never claim something works that you did not run.
5. **Process-neutral code:** code, comments and docs describe the product only. Never mention agents, reviews, rounds, feedback, POCs or experiments in the app.
6. **No network installs beyond npm packages** needed by the app. No global installs.
7. **Ports:** when you start a server to check something, use a random free port between 4100 and 4999 and stop it when done. Never leave background processes running.
8. **Screenshots (optional):** `node tools/screenshot.mjs <url> <out.png> [--mobile]` captures a page; you can then Read the PNG to see it.

## Report format (your final message)

```
STATUS: done | partial | blocked
SUMMARY: 2-4 sentences of what you built or changed
FILES: key files created/modified
VERIFIED: commands you ran and their results (pass/fail counts)
KNOWN GAPS: anything not done, not verified, or deviating from the spec
```
