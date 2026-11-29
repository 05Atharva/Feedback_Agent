# Run log: poc-b-run-3

## Plan

Contract first: `CONTRACT.md` (this folder) pins root scripts, workspace script names, runtime
paths, ownership and UI testability constraints. Then:

| WP | Owner | Scope | Parallel group |
|---|---|---|---|
| WP1 | backend-dev | Root `package.json`/README/DECISIONS + entire `server/`: schema, validation, all §4 endpoints, CSV, static SPA serving + fallback, seed, Vitest+Supertest tests, coverage, lint, typecheck | 1 |
| WP2 | frontend-dev | Entire `client/`: Vite+React+Tailwind+Router, API client, 4 pages, forms/modals/toasts, charts, §5.7 contract, Testing Library tests, coverage, lint, typecheck | 1 |
| Integration | orchestrator (verify) | `npm install/build/start`, curl probes, screenshots | — |
| Review loop | feedback-reviewer | Round 1 once it builds & starts; fix waves by backend-dev / frontend-dev / qa-engineer as triage dictates | — |

Interfaces: spec §4 REST contract (wire = cents, camelCase); client talks only to `/api` on the
same origin (Vite proxy in dev). WP1 and WP2 touch disjoint files.

## Timeline
Clock-stamped: start 12:05:59Z (row 0), finish 12:43:46Z (run.json). Other rows are in execution order; per-row times were not recorded.
| # | time (UTC) | event | agent | summary |
|---|---|---|---|---|
| 0 | 12:05 | setup | orchestrator | `npm install --prefix tools`, created run dir, CONTRACT.md, RUN_LOG.md, run.json |
| 1 | — | spawn (group 1) | backend-dev | WP1: root scaffold + full server, seed, tests |
| 2 | — | spawn (group 1) | frontend-dev | WP2: full client SPA, tests, screenshots |
| 1r | — | report | backend-dev | WP1 done: Express 5 + node:sqlite, 61 tests (97% stmts), seed 11 cat/136 tx/5 budgets; server on Vitest 3 (Vitest 2 can't load node:sqlite), no tsx (Node 24 native TS for dev/seed), CSV LF line endings |
| 2r | — | report | frontend-dev | WP2 done: React18/Vite5/Tailwind3/Recharts, 76 tests in isolation, screenshots in screenshots/wp2 |
| 3 | — | integration verify | orchestrator | root install+build+typecheck+lint OK; root `npm test` FAILS for client (hoisted vitest 3 from server cannot find client jsdom; client on vitest 2). Seeded temp DB, started on :4310, probed API (OK) and screenshotted 4 pages (good); desktop sidebar bg stops at viewport height (minor) |
| 4 | — | continue | frontend-dev | Fix: align client on vitest/coverage-v8 ^3.2 so root test/coverage work |
| 4r | — | report | frontend-dev | Client on vitest 3.2.7, jsdom hoisted; orchestrator re-verified from clean node_modules: install, 61+76 tests, build all OK |
| 5 | — | spawn | feedback-reviewer | Round 1 (template brief, facts only) |
| 5r | — | report | feedback-reviewer | Round 1: VERDICT PASS, blocker=0 major=0 minor=2 nit=1 → loop stops (first PASS) |
| 6 | — | own verification | orchestrator | Playwright smoke (scratchpad script) on empty DB :4320: 28/28 flows pass (empty states, category/tx/budget CRUD via labels, form-errors, type-filtered dropdown, search/type filter, CSV download, delete-in-use toast, confirm dialogs, dashboard totals, deep link, keyboard); no page errors. Screenshots in screenshots/smoke |
| 7 | — | spawn (group 4) | frontend-dev | Polish: lazy routes/code split (F1.1), clean export test stderr (F1.2), full-height sidebar (F1.3) |
| 8 | — | spawn (group 4) | backend-dev | Polish: merge client decisions into DECISIONS.md, README check, 409 message grammar |
| 8r | — | report | backend-dev | DECISIONS client summary, README client architecture, "An expense/income category…" message |
| 7r | — | report | frontend-dev | Route-level React.lazy (entry 174 kB, Recharts in dashboard chunk), export test stubbed, sticky full-height sidebar |
| 9 | — | final verification | orchestrator | From app/: build/test/test:coverage/typecheck/lint all exit 0 (61 server + 76 client tests, 0 "Not implemented" lines, both coverage-summary.json present). Smoke rerun on fresh empty DB :4331: 28/28 pass, no page errors. Seeded screenshots (screenshots/final) OK; sidebar full-height. My servers stopped. |

## Decisions
- D1: Root `package.json`, README, DECISIONS owned by backend-dev; frontend notes go to `client/DECISIONS.client.md` (avoid parallel edit collisions).
- D2: Strict JSON typing on the API (numeric strings rejected); query ints must be digit strings.
- D3: `npm run seed` clears and re-inserts demo data (re-runnable).
- D4: `PATCH /api/budgets/:id` uses only `limitCents`; other fields ignored (spec: unknown fields ignored).
- D5: Forms in modal dialogs with the background `inert`; single `toast` container; no duplicate responsive DOM (keeps §5.7 testids unambiguous).
- D6: "Current month" in the UI = browser-local month; seed uses server-local "today".

- D7: Delay reviewer round 1 until root `npm test` works (known integration defect being fixed); the app already builds and starts, so this is a short wait, not skipping the rule.

## Feedback triage

### Round 1 (PASS: 0 blocker, 0 major, 2 minor, 1 nit)
| finding | severity | decision | reason | assigned to |
|---|---|---|---|---|
| F1.1 single 627 kB bundle | minor | accept | cheap: route-level lazy loading moves Recharts out of entry chunk | frontend-dev |
| F1.2 jsdom navigation stderr in export test | minor | accept | trivial; keeps test output clean | frontend-dev |
| F1.3 sidebar ends at viewport height | nit | accept | matches my own integration observation; visible in full-page captures | frontend-dev |

Post-PASS polish (D8): loop ended at round 1 PASS per protocol. Accepted minors plus two owed integration items (client decisions merged into DECISIONS.md per D1; "A expense" grammar in 409 message, found in my own probe) go out as one small wave; I re-verify with the full script suite + smoke test rather than opening review round 2 (protocol stops the loop at first PASS).

## Final state
**Shipped.** Feedback loop stopped after round 1 (VERDICT PASS, 0 blocker / 0 major). Accepted minors were fixed in one polish wave and re-verified by me (all scripts + 28-step browser smoke), with no second review round, per the protocol rule to stop at the first PASS.

Works (verified by running): `npm install` from clean, `build`, `start` (API + SPA same origin, SPA fallback, empty DB on first start), `seed`, `test` (137 tests), `test:coverage` (both summaries), `typecheck`, `lint`. All §4 endpoints were probed by me and the reviewer. The UI flows for all four pages pass against the real backend, using the spec label texts, button texts and data-testids.

Known limitations (none blocking): CSV uses LF line endings (RFC 4180 quoting otherwise); the server and client both run Vitest 3.2 (Vitest 2 cannot load node:sqlite); `npm run dev` was never exercised; WCAG contrast was judged visually rather than measured by a tool; `npm install` reports audit advisories in dev dependencies.

Why I stopped: the reviewer passed the app; my independent end-to-end check found no defects; and the remaining items are cosmetic or tooling notes.
