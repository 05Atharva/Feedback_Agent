# Run log: poc-b-run-2

## Plan

Contracts first: `CONTRACT.md` (this folder) pins file ownership, workspace scripts, serving,
API TypeScript shapes and port ranges before any code is written.

| Wave | Package | Owner | Parallel group | Interface |
|---|---|---|---|---|
| 1 | WP-S: root workspace + full server (schema, validation, all endpoints, errors, static SPA serving, seed, server tests, README, DECISIONS) | backend-dev | 1 | CONTRACT.md §2–4 |
| 1 | WP-C: full client (layout/nav, 4 pages, API client, forms, charts, toasts, testids, client tests) | frontend-dev | 1 | CONTRACT.md §2–4 |
| 2 | Integration: orchestrator verifies install/build/start/test/typecheck/lint/seed; fix wave if needed | orchestrator → builders | – | – |
| 3 | Feedback round 1 (first runnable version) | feedback-reviewer | – | – |
| 3+ | Fix waves per triage (server/client/QA in parallel where independent), then next round | builders | per wave | – |

QA engineer is used once the app is runnable, in parallel with fix waves, to harden the test suite.

## Timeline
| # | time (UTC) | event | agent | summary |
|---|---|---|---|---|
| 0 | 2026-11-29T09:47Z | setup | orchestrator | `npm install --prefix tools`; created run dir, CONTRACT.md, RUN_LOG.md, run.json |
| 1 | 2026-11-29T09:52Z | spawn (group 1) | backend-dev | WP-S: root workspace, full server, seed, server tests, README/DECISIONS |
| 2 | 2026-11-29T09:52Z | spawn (group 1) | frontend-dev | WP-C: full client, all pages, testids, client tests, screenshots |
| 3 | – | report | backend-dev | WP-S done: Express 5 + node:sqlite, 122 server tests pass, build/typecheck/lint/coverage exit 0; seed 11 cats/170 tx/6 budgets. Flagged corrupt node_modules from concurrent installs (reinstalled clean). Client not verified. |
| 4 | – | report | frontend-dev | WP-C partial: full client built (React18/Vite/TS/Tailwind3/Router6/Recharts), 84 tests pass in isolated copy; in-place blocked by broken shared node_modules; 8 screenshots with seeded data. |
| 5 | – | integration | orchestrator | Clean reinstall still failed (`@alloc/quick-lru` missing: root lockfile corrupted by concurrent installs). Deleted root + stray client lockfile, single `npm install`: build/typecheck/lint/test/test:coverage all exit 0 (122 + 84 tests), both coverage-summary files present. `npm start` smoke: /api OK, seed OK, but `GET /`, `/budgets` → 500 (sendFile NotFound, dot-dir `.claude` in path). |
| 6 | – | continue | backend-dev | Fix SPA fallback 500 (dot-segment path), regression test, merge DECISIONS.client.md, extend README client section |
| 7 | – | report | backend-dev | Fixed: sendFile with root+dotfiles allow; missing asset → JSON 404; regression test (123 server tests). DECISIONS merged, README client section. |
| 8 | – | verify | orchestrator | Root build/test exit 0 (123 + 84). `npm start` port 4902: `/`, `/budgets`, `/transactions`, `/api/health` all 200. First runnable version reached. |
| 9 | – | spawn | feedback-reviewer | Round 1 (template brief, facts only + repo root path) |
| 10 | – | report | feedback-reviewer | Round 1: VERDICT PASS, blocker 0 / major 0 / minor 3 / nit 1; gates all green (207/207). Loop stops. |
| 11 | – | spawn (group 4) | backend-dev | Polish: F1.1 all-field validation details, F1.4 message grammar |
| 12 | – | spawn (group 4) | frontend-dev | Polish: F1.2 clean test output, F1.3 code-split bundle |
| 13 | – | report | backend-dev | F1.1 + F1.4 done: single-pass validation incl. category checks for tx/budgets/categories; a/an helper; +8 tests (131 server). Side effect: ran prettier over server/src (formatting only; lint/tests still green per report). |
| 14 | – | report | frontend-dev | F1.2 + F1.3 done: Recharts ResponsiveContainer mocked in setup, RR v7 future flags; lazy routes + vendor chunks (largest recharts 413 kB, entry 11.7 kB); 84 client tests clean. |
| 15 | – | verify | orchestrator | Root build/typecheck/lint/test/test:coverage all exit 0 (131 + 84); both coverage-summary.json present. |
| 16 | – | spawn | qa-engineer | Playwright UI-flow smoke of all §5.7 flows against built app (verification only, output in qa/) |
| 17 | – | report | qa-engineer | Empty 10/10, seeded 38/40. D1: unscoped getByLabel ambiguous (Type/Category/Date on transactions due to filter labels; Color ×12, Type ×2 on categories). Also toast stacking (multiple testid=toast) and wrong empty-budget hint. All CRUD, filters, CSV, pagination, keyboard, mobile pass. |
| 18 | – | spawn | frontend-dev | Fix D1 (rename colliding accessible names, inert background, label-uniqueness test), D2 (single toast testid), D3 (budget hint); re-run QA smoke |
| 19 | – | report | frontend-dev | D1–D3 fixed: filter/swatch/chart accessible names renamed, background inert while modal open, single latest toast in portal, budget hint + link; label-uniqueness tests (90 client tests); smoke 10/10 + 40/40. |
| 20 | 2026-11-29T11:08Z | verify (final) | orchestrator | Root build/typecheck/lint/test/test:coverage exit 0 (131 + 90). Own run of qa/ui-smoke.mjs against `node server/dist/index.js` :4903, fresh DB: empty 10/10, seeded 40/40. Final screenshots in screenshots/final/ (8, desktop+mobile) reviewed. Server stopped; no listeners on 4100–4999. |

Note: rows 5–18 originally had estimated wall-clock times that didn't match the system clock; I replaced them with "–" rather than leave wrong values. Durations per agent call are in run.json.

## Decisions
- D1: File ownership split so backend-dev owns root files (`package.json`, README, DECISIONS) and frontend-dev writes `client/DECISIONS.client.md`, merged later. Avoids write collisions in the parallel wave.
- D2: No shared types package; both sides copy the TS shapes from CONTRACT.md §4 (simpler workspace, fewer build-order issues).
- D3: Port ranges per agent (CONTRACT.md §5) so parallel verification doesn't collide.
- D4: Concurrent `npm install` by two builders corrupted the shared workspace lockfile. Orchestrator regenerated it with one clean install (an install step, not code) and removed the stray standalone `client/package-lock.json`. Going forward only one agent per wave may run `npm install`, and only when adding a dependency.
- D6: Round-1 reviewer brief added one factual line (repo root absolute path) beyond the template so the agent can locate files; no opinions or hints.
- D7: Round 1 returned PASS, so the loop ends after one round (protocol stop rule). I still fix the cheap minors/nit and run a QA browser-driven UI-flow smoke as my normal verification, because the reviewer listed interactive flows as "not verified". QA runs after the polish wave (sequential) so it tests the final build, not a moving target.
- D5: Did not call the reviewer before the first runnable version: the app wasn't runnable end-to-end until integration, so round 1 waits for the SPA-serving fix.

## Feedback triage

### Round 1: VERDICT PASS (blocker 0, major 0, minor 3, nit 1)
Loop stops here (PASS). Findings are cheap and real, so they're fixed in a final polish wave, verified by me (no further review round per protocol).

| finding | severity | decision | reason | assigned to |
|---|---|---|---|---|
| F1.1 validation skips categoryId check when another field fails | minor | accept | Spec §4.1 says `details` lists each invalid field; cheap server fix | backend-dev |
| F1.2 noisy Recharts width/height warnings in client tests | minor | accept | Clean test output; trivial test-setup mock | frontend-dev |
| F1.3 single 627 kB JS bundle | minor | accept | Route-level lazy loading / vendor chunk is low risk and improves load | frontend-dev |
| F1.4 "A expense category" grammar | nit | accept | One-line message fix, user-visible in toasts | backend-dev |
| (reviewer "Not verified") interactive UI flows, keyboard, contrast | – | accept as my own verification | §5.7 is machine-tested; reviewer didn't exercise forms/toasts/dialogs. QA runs a browser-driven smoke of all CRUD flows and reports defects | qa-engineer |

### QA smoke triage (orchestrator verification, not a reviewer round)
| finding | severity (mine) | decision | reason | assigned to |
|---|---|---|---|---|
| D1 unscoped getByLabel matches >1 element (filters, swatches, group labels) | major | accept | §5.7 says acceptance tests reach fields by label text; strict-mode ambiguity would fail them | frontend-dev |
| D2 multiple data-testid="toast" when toasts stack | major | accept | strict `getByTestId('toast')` would fail after two quick actions | frontend-dev |
| D3 wrong Add-budget hint with zero expense categories | minor | accept | cheap UX correctness | frontend-dev |

## Final state

**Status: complete. Shipped.**

Works (verified by me, by running things):
- `npm install`, `npm run build`, `npm start` (API under /api + SPA with deep-link fallback on one origin, PORT/DB_PATH honoured, new DB = schema only), `npm run dev` script present (concurrently; not exercised by me), `npm test` (131 server + 90 client, all pass), `npm run test:coverage` (both `coverage-summary.json` written), `npm run typecheck`, `npm run lint`, `npm run seed` (11 categories, 170 transactions over 6 months, 6 budgets incl. 5 for the current month; one over budget, one near limit).
- Full API contract per spec §4 (reviewer probed ~45 requests; validation now reports all invalid fields at once).
- All UI flows per spec §5, driven in a real browser through the §5.7 contract (labels, exact button texts, aria-labels, data-testids): CRUD on all three resources, filters, sort, pagination, CSV export, dashboard totals = API, keyboard, 375 px with no horizontal scroll. Unscoped label queries resolve to exactly one element; at most one `toast` element.

Known issues / not verified:
- WCAG AA contrast judged visually only (no automated tool run).
- `npm run dev` not exercised end-to-end.
- Full-page screenshots show the fixed sidebar / mobile tab bar mid-page; this is a capture artifact of fixed elements, not a layout bug in a real viewport.
- Server code was reformatted with Prettier by backend-dev during the polish wave (formatting only; lint, typecheck and tests green).

Why I stopped: reviewer returned PASS in round 1 (protocol stop rule). All its findings plus the QA findings were fixed and verified; every required script exits 0; the UI acceptance smoke is 50/50. Remaining items are unmeasured nice-to-haves, not spec gaps I know of.
