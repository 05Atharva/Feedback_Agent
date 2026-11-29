# Run log: poc-b-run-1

## Plan

Contract first: `CONTRACT.md` (this folder) fixes layout, file ownership, root/workspace scripts,
server↔client integration (client builds to `client/dist`, server serves it + SPA fallback),
and per-agent port ranges. API shapes = spec §3–4 verbatim.

Work packages:
| WP | owner | scope | parallel group |
|---|---|---|---|
| WP1 | backend-dev | root `package.json`/README/DECISIONS/.gitignore, Express + node:sqlite API (all of spec §4), validation, seed, static SPA serving, server Vitest+Supertest tests, lint/typecheck/coverage | 1 |
| WP2 | frontend-dev | React+Vite+Tailwind SPA, all 4 pages (spec §5), API client + types, toasts, forms with §5.7 labels/texts/testids, charts, client tests, lint/typecheck/coverage | 1 |
| Integration | orchestrator | install/build/start/curl/screenshots, verify contract fit | — |
| Feedback loop | feedback-reviewer → fix waves (backend-dev, frontend-dev, qa-engineer in parallel) | per POC B protocol | 2+ |

Verification (mine): `npm install`, `build`, `typecheck`, `lint`, `test`, `test:coverage`, `seed`,
`start` + curl probes of every endpoint, screenshots desktop/mobile. qa-engineer joins in the
first fix wave to harden the test suite and report defects.

## Timeline
| # | time (UTC) | event | agent | summary |
|---|---|---|---|---|
| 0 | 2026-11-29T06:03Z | setup | orchestrator | read SOUL/protocols/spec, `npm install --prefix tools`, created run dir, CONTRACT.md |
| 1 | 2026-11-29T06:08Z | spawn (group 1) | backend-dev | WP1: root workspace files + full API, seed, static serving, server tests |
| 2 | 2026-11-29T06:08Z | spawn (group 1) | frontend-dev | WP2: full SPA (4 pages, §5.7 contract), client tests, screenshots |
| — | (report) | result | backend-dev (#1) | reports server done: 123 tests, ~99.7% stmt coverage, all endpoints live-checked on :4150; seed 11 cats / ~95 tx / 7 budgets; notes its `npm install` removed 230 pkgs (may affect client node_modules) |
| — | (report) | result | frontend-dev (#2) | reports client done: 59 tests, 96.6% stmt coverage, screenshots; flags root lockfile nesting client deps so jsdom not found by hoisted vitest |
| — | 2026-11-29T06:33Z | integration | orchestrator | removed node_modules + package-lock, clean `npm install` (jsdom now hoisted); root `build`/`typecheck`/`lint`/`test`/`test:coverage` all exit 0 (server 123 tests, client 59 tests, both coverage summaries present); seed OK; `npm start` :4401 → health, list/sort, CSV, summary, trend, 400s, malformed JSON, 404s, CATEGORY_IN_USE all as spec; SPA fallback 200; screenshots in `screenshots/orchestrator/` |
| 3 | 2026-11-29T06:40Z | spawn | feedback-reviewer | Round 1 (first runnable version) |
| — | 2026-11-29T06:44Z | result | feedback-reviewer (#3) | `VERDICT: PASS`, blocker=0 major=0 minor=2 nit=1 → loop stops (protocol: first PASS) |
| 4 | 2026-11-29T06:47Z | spawn (group 3) | backend-dev | post-loop: F1.3 grammar, merge client README/DECISIONS into root docs, §4 self-review |
| 5 | 2026-11-29T06:47Z | spawn (group 3) | frontend-dev | post-loop: O1 donut animation, O2 sidebar height, F1.1 test warnings, F1.2 code splitting, mobile/empty-state screenshot pass |
| — | (report) | result | backend-dev (#4) | F1.3 fixed ("An … category", 2 new assertions), root README/DECISIONS merged with client content; server gates exit 0, 123 tests |
| — | 2026-11-29T07:25Z | result | frontend-dev (#5) | BLOCKED: code edits for O1/O2/F1.1/F1.2 made (App.tsx lazy routes, Layout.tsx sidebar, DashboardPage.tsx isAnimationActive=false, test/setup.ts recharts mock, vite.config.ts manualChunks) but unverified; a hung `vitest run` after the lazy-route change left orphaned workers; its kill attempts were denied by the permission classifier |
| — | 2026-11-29T07:28Z | check | orchestrator | read-only: 31 orphaned `tinypool` vitest worker processes under `app/node_modules` saturate CPU (100% load, ~34 CPU-s per 5 s). Not killed: the builder's kill was denied, so it is escalated to the user rather than done by me on its behalf. Run paused here. |
| — | 2026-11-29T07:40Z | ops | orchestrator | user approved stopping the workers. Stop-Process succeeded and the 5 `npx vitest run`/vitest parents are gone, but all 31 tinypool workers stay in termination-pending state (HasExited=True, 1 thread, 100% kernel/privileged time, 0 user time) and keep the CPU at 100%; `node -e 1` takes 5.2 s. Kernel-level spin, which a user-mode kill can't clear; needs a reboot. Paused again pending the user. |
| — | 2026-11-29T07:55Z | ops | orchestrator | user rebooted the machine; 0 vitest processes left, CPU free. Resuming. |
| 6 | 2026-11-29T07:56Z | spawn | frontend-dev | fresh instance: verify/finish #5's unverified edits (donut animation, sidebar, recharts test mock, lazy routes + manualChunks) with vitest capped at 2 workers; screenshots incl. mobile + empty DB |
| — | 2026-11-29T08:03Z | result | frontend-dev (#6) | all gates exit 0 (server 123, client 59; client cov 96.7% stmt), no chunk warning, no Recharts warnings; vitest capped at 2 forks; 1 lazy-route test needed a longer findBy timeout (cold import, not a hang); 12 screenshots in `screenshots/frontend-r2/`. I checked dashboard-desk: donut full ring, sidebar full height → O1/O2 fixed |
| 7 | 2026-11-29T08:05Z | spawn | qa-engineer | detection-only: Playwright smoke of §5.7 against the built app (seeded + empty DB, mobile, keyboard) in `qa/ui-smoke.mjs`; API edge probes; `qa/QA_REPORT.md` |
| — | 2026-11-29T08:15Z | result | qa-engineer (#7) | UI smoke 43/44 PASS; 1 defect D1 [major §5.7.1] Category `Color` label not associated with the color input (Field clones id onto wrapper div); API edge probes all match spec; minor note: Description maxLength 200 / Name maxLength 80. I confirmed D1 in `Field.tsx`/`CategoryForm.tsx` |
| 8 | 2026-11-29T08:17Z | spawn | frontend-dev | fix D1 + audit other Field wrappers, maxLength 120/40, label-association tests for all 3 forms |
| — | 2026-11-29T08:22Z | result | frontend-dev (#8) | D1 fixed via ColorInput forwarding id/aria to the color input; maxLength 40/120/500; FormLabels.test.tsx; client 62 tests |
| — | 2026-11-29T08:30Z | verify | orchestrator | from `app/`: build/typecheck/lint/test/test:coverage all exit 0 (server 123, client 62; cov server 99.7% / client 96.7% stmts), no chunk warning. QA smoke on :4410 (seeded) + :4411 (empty): Color label PASS, but new FAIL "empty and 41-char name": `maxLength=40` truncates typed input, so the over-limit field error never appears (regression caused by accepting QA-n1) |
| 9 | 2026-11-29T08:32Z | spawn | frontend-dev | remove hard maxLength on Name/Description/Notes; validation shows field errors; tests for 41/121/501 chars |
| — | (report) | result | frontend-dev (#9) | maxLength removed; messages "must be at most N characters"; LengthValidation.test.tsx (3 tests); client 65 tests |
| — | 2026-11-29T08:14Z | verify | orchestrator | final: from `app/` build/typecheck/lint/test/test:coverage all exit 0 (server 123, client 65), seed OK, `npm start` seeded :4410 + empty :4411, QA Playwright smoke `qa/ui-smoke.mjs` 44/44 PASS (exit 0); servers stopped, 0 vitest processes left. DONE written. |

Note: wall-clock times on rows after the reboot (08:03Z–08:32Z) were estimated while working; the final row's time is read from the system clock, so those estimates run a few minutes ahead. Order of events is exact.

## Decisions
- D6: Reviewer returned PASS at round 1, so the feedback loop stops (protocol stop rule). I still do my normal verification before shipping: one post-loop fix wave (accepted minors/nit + my own screenshot findings) and a QA pass that drives the real UI against §5.7, since that contract is machine-tested and the reviewer listed it as not verified. No further reviewer rounds are called after a PASS.
- D1: Contract (`CONTRACT.md`) assigns root files (package.json, README, DECISIONS) to backend-dev to avoid parallel write collisions; frontend-dev writes `client/DECISIONS.md` + `client/README.md`, merged later.
- D2: Server is compiled TypeScript (tsc → `server/dist`), `npm start` runs compiled JS; builder may choose details.
- D3: Per-agent port ranges (backend 41xx, frontend 42xx, QA 43xx, orchestrator 44xx) so parallel verification doesn't collide.
- D4: QA engineer is not run in parallel with a reviewer round (the reviewer runs `npm test`; half-written tests would pollute its sensor reading). QA runs inside fix waves.
- D5: I will not commit to git; the run folder is left in the working tree (kickoff didn't ask for commits).

- D7: Runaway vitest workers (spawned by frontend-dev #5) block all further verification. Killing them was denied to the builder; per session safety rules I do not perform a denied action on a subagent's behalf, so this is the one point where the run asks the user, despite the kickoff's "don't ask me anything".

- D8: Inputs don't carry a hard `maxLength` equal to the spec limit. Over-limit text must reach client validation so the §5.6 field-level error is visible; truncation silently submits a different value.

## Feedback triage

### Round 1 (VERDICT: PASS — loop stopped)
| finding | severity | decision | reason | assigned to |
|---|---|---|---|---|
| F1.1 Recharts width/height warnings in client test output | minor | accept | cheap; clean test output | frontend-dev (#5) |
| F1.2 single 635 kB JS bundle | minor | accept | route-level lazy loading / vendor chunk is cheap and removes the build warning | frontend-dev (#5) |
| F1.3 "A expense category" grammar | nit | accept | trivial user-facing text fix | backend-dev (#4) |

Orchestrator's own findings (from my screenshots, not from the reviewer):
| finding | severity (mine) | decision | assigned to |
|---|---|---|---|
| O1 Dashboard donut is captured half-drawn by `tools/screenshot.mjs` (Recharts entry animation still running at capture time) | major for visual scoring | fix | frontend-dev (#5) |
| O2 Sidebar background stops at viewport height (900px) in full-page captures of long pages | minor | fix | frontend-dev (#5) |
| QA-D1 Category `Color` label not associated with input (getByLabel('Color') → 0) | major (QA) | accept | frontend-dev (#8) |
| QA-n1 Description/Name `maxLength` 200/80 vs spec 120/40 | minor (QA) | accepted, then reversed: hard maxLength at the limit hides the required field-level error; removed instead (D8) | frontend-dev (#8, #9) |
| O3 Reviewer did not exercise §5.7 interactively (labels, exact button texts, modal/confirm/toast flows) | verification gap | QA engineer drives the built UI with Playwright | qa-engineer (#6) |

## Final state
**Shipped: complete.** `runs/poc-b/run-1/app/` installs, builds and starts with the spec scripts.

What works (verified by running, not by builder claims):
- All §2.1 scripts from `app/`: `npm install`, `build` (no chunk-size warning), `start` (API + SPA same origin, SPA fallback, unknown /api → 404 JSON), `dev`, `test` (server 123 + client 65, all pass), `test:coverage` (both `coverage-summary.json` written; server 99.7% / client 96.7% statements), `typecheck`, `lint`, `seed` (11 categories, ~99 transactions over 6 months, 7 budgets incl. current month).
- Every §4 endpoint probed live by me, by the reviewer and by QA (incl. edge cases: PATCH type-only → 400 categoryId, pageSize 101, bad sort, month 13, trend 0/25/24, CSV RFC 4180 quoting, length limits, colour lower-casing, 409s, CATEGORY_IN_USE, malformed JSON).
- §5/§5.7 UI driven in real Chromium by `qa/ui-smoke.mjs`: 44/44 checks (nav names, testids, labels via getByLabel, exact button texts, Edit/Delete aria-labels, create/edit/delete with toasts and Confirm, client validation errors, type-filtered category dropdown, pagination, search/type filters, CSV download header, CATEGORY_IN_USE toast, budgets CRUD/duplicate, empty states on all pages, keyboard Tab/Escape, 375 px with no horizontal scroll, no console errors). Dashboard values equal `/api/summary`.
- Screenshots: `screenshots/orchestrator/` (first version), `screenshots/frontend-r2/` (after fixes: donut fully drawn, sidebar full height, mobile + empty states).

Feedback loop: 1 round, `VERDICT: PASS` (0 blocker, 0 major, 2 minor, 1 nit) → loop stopped per protocol. All 3 findings accepted and fixed after the loop. My post-loop verification found things the reviewer didn't: 2 visual issues from my screenshots (half-drawn donut, short sidebar) and, through QA driving the UI, 1 major §5.7 defect (Color label not associated). All fixed and re-verified.

Known issues: see `run.json.knownIssues` (router future-flag warnings in tests, node:sqlite ExperimentalWarning, npm audit advisories in deps, contrast not tool-measured, Firefox month input not checked).

Why I stopped: reviewer PASS, every required script green from a clean state, the machine-tested UI contract passes end-to-end in a real browser, and the remaining items are cosmetic or environmental.

Incident: the frontend fix wave (#5) hit a vitest run whose ~31 workers got stuck spinning in the OS kernel. The builder's kill was denied by the permission classifier; I didn't kill them on its behalf. I asked the user, who approved; the kill was accepted but the processes stayed termination-pending at 100% CPU, so the user rebooted. Afterwards vitest was capped at 2 forks and a fresh frontend-dev verified the edits.
