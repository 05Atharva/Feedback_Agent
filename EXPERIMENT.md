# Pre-registration: does an independent feedback agent improve a multi-agent build?

**Status:** frozen at the commit tagged `prereg-v1`. Everything below was fixed before any run
started. Any later deviation is logged in the "Deviations" section at the bottom, never by
editing the text above it.

## 1. Question
In a Claude Code orchestrator + parallel-subagent workflow, does adding an **independent
feedback agent** (a "sensor" that reviews the subagents' output and reports errors to the
orchestrator, closing the loop like a feedback controller) change the **quality** of the
delivered software, and at what **token cost**?

## 2. Hypotheses (directional, stated in advance)
- **H1 (correctness):** POC B passes more hidden acceptance tests than POC A.
- **H2 (quality):** POC B scores higher with the blind judge and has fewer static-analysis defects.
- **H3 (cost):** POC B uses more tokens and more wall-clock time than POC A.
- **H0:** no meaningful difference in quality; B just costs more.

All outcomes get reported, including null or negative results for B.

## 3. Design

| | POC A: open loop | POC B: closed loop |
|---|---|---|
| Orchestrator | Opus 5.5 main session | Opus 5.5 main session |
| Builders | `backend-dev`, `frontend-dev`, `qa-engineer` (Sonnet 5.5) | same agents, same prompts |
| Self-verification | Orchestrator verifies as it normally would (build, tests, QA builder) | same |
| Feedback agent | none | `feedback-reviewer` (Sonnet 5.5), independent, read-only |
| Protocol | `protocol/POC_A_BASELINE.md` | `protocol/POC_B_FEEDBACK.md` |

**The only manipulated variable is the independent feedback loop.** POC A isn't a strawman: its
orchestrator may test and fix as much as it likes, including through the QA builder.

The feedback agent runs on **Sonnet 5.5, the same model as the builders**, so any gain comes
from the loop structure (independence, fresh context, evidence-driven error signal), not from
a stronger model.

### Controls
- Identical spec (`spec/APP_SPEC.md` v1.0), agent definitions, tools, permission mode, effort and model.
- Fresh session per run, each in its own git worktree off `prereg-v1`, so no run can see another run's code.
- Runs interleaved A1, B1, A2, B2, A3, B3, so drift over time affects both arms.
- No human intervention during runs; any unavoidable intervention is logged in `runs/INTERVENTIONS.md`.
- Builders, orchestrator and feedback agent never see the hidden tests, the rubric or this file.

### Replication
3 runs per arm (n=3). With n=3 we report means, standard deviations and ranges. We call a
difference **clear** only when the two arms' ranges don't overlap. We don't claim statistical
significance.

## 4. Outcome measures (all computed by scripts, identically for every app)

**Primary:** hidden acceptance test pass rate (`evaluation/hidden-tests`, sealed; SHA-256 below).
110 Playwright tests: 68 API contract, 12 UI testability contract, 30 E2E (18 behavioural
flows, 4 mobile-overflow, 4 mobile-navigation and 4 axe accessibility checks, one per route).

**Secondary, quality:**
- Blind judge (Opus 5.5, fresh session) mean score over 8 rubric criteria (`evaluation/rubric.md`), on anonymised apps.
- TypeScript errors (`npm run typecheck`), shared-lint errors/warnings and complexity (`evaluation/eslint.config.mjs`, same config for all), duplicated-lines % (jscpd).
- Builder-written tests: count, failures, line and branch coverage.
- Lighthouse performance / accessibility / best practices (desktop), axe serious+critical violations, browser console errors.

**Secondary, cost and process:**
- Tokens (input, cache write, cache read, output) and API-equivalent USD cost from Claude Code transcripts (`evaluation/scripts/tokens.mjs`, prices in `evaluation/pricing.json`).
- Wall-clock time, subagent spawns, feedback rounds, findings per round by severity (convergence).
- Derived: cost per hidden test passed.

## 5. Analysis rules (fixed now)
1. Every run is included. A run that fails to produce a building app scores 0 on hidden tests and gets measured as-is. No reruns, unless the infrastructure itself crashed (logged as a deviation).
2. **Test validity audit:** after unsealing, a hidden test that fails on **all 6** apps is reviewed for spec ambiguity. It's excluded only if the spec text supports more than one reading. Exclusions are listed with reasons, and results are reported both with and without them.
3. The judge sees only `blind/app-XXXX` folders. The key stays in `../Feedback_Agent_sealed/blind-key.json` until all scores are written.
4. No metric gets added, removed or redefined after unsealing without being reported as a deviation.

## 6. Pre-registered artefacts
- Hidden tests SHA-256: see `evaluation/SEALED_TESTS.sha256` (recompute with `node evaluation/scripts/seal-hash.mjs`).
- Spec, agents, protocols, rubric and scripts: as of tag `prereg-v1`.

## 7. Known limitations (stated up front)
- n=3 per arm; LLM runs are high-variance.
- The orchestrator is the same model family that designed the experiment. Mitigated by fixed protocols, hidden tests, scripted metrics and blind judging, but not eliminated.
- One app and one stack; results may not generalise.
- Token totals include Claude Code's own system prompt and tool overhead, identical in both arms.
- Hidden tests were written against the spec without a reference implementation. Rule 5.2 handles defective tests.

## Deviations
Logged after all 6 runs finished, before any hidden-test result was seen.

1. **Post-run turn excluded from cost and time (2026-11-29).** In every run session the operator
   sent one message after `DONE` ("commit everything and name the branch run/RUN-xx"). The
   pre-registered token script summed the whole session, which would have charged that commit
   turn to the run. `evaluation/scripts/tokens.mjs` now cuts each session at the first human
   message matching `^commit` and drops every record from that moment on (main and subagent
   transcripts). Effect: −$0.23 to −$0.25 and −0.2 to −0.4 min per run, similar for both arms.
2. **Active time added next to wall-clock time (2026-11-29).** `tokens.mjs` also reports
   `activeMinutes` = wall-clock minus the time spent waiting on a human before each intervention
   message. Wall-clock is still reported and used for H3; active time is shown alongside it.
3. **One environmental intervention in poc-b-run-1.** Hung vitest workers saturated the machine
   after the review loop had already ended with PASS; the operator approved stopping them and
   rebooted. No product decision was made. Details in `runs/INTERVENTIONS.md`. The run is kept;
   its wall-clock time is inflated by the stall and is flagged in the results.
4. **Observation, not a change:** in all three B runs the reviewer returned PASS in round 1
   (0 blocker, 0 major), so the loop stopped after one round under the pre-registered stop rule.
   Each review did run the full procedure (static gate, both test suites, live API probes,
   testid sweep, screenshots). Whether those PASS verdicts were right is answered by the hidden
   tests.

Logged after the hidden tests ran:

5. **Hidden-test defect, sensitivity analysis added.** "pagination shows 20 per page" has a race
   in its `search()` helper that fails apps which debounce search input (A3: 1 of 3 reruns
   passed). No test failed on all 6 apps, so rule 5.2 excludes nothing and the primary scores
   stand as measured. Results add a sensitivity analysis with that test counted as passed for
   A3. Full reasoning in `report/TEST_AUDIT.md`.
6. **Judge launched from the evaluation session.** The blind `judge` agent (Opus 5.5) was
   spawned as a subagent of the evaluation session rather than from a separate new session.
   A subagent starts with an empty context, and its prompt contained only the anonymised app
   list, the rubric and the spec, so blinding is unchanged. The blind key was never read in
   the evaluation session before the judge finished.
