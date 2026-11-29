# Run log: poc-a-run-2

## Plan
Contract in `CONTRACT.md` (layout, scripts, ownership, ports).

| Phase | Package | Owner | Parallel |
|---|---|---|---|
| 0 | Scaffold: root + server + client `package.json`, tsconfigs, single `npm install` | backend-dev | alone (avoids concurrent npm installs into one workspace tree) |
| 1a | Server: full API per spec §4, validation, DB, seed, server tests, coverage, lint, static SPA serving | backend-dev | parallel with 1b |
| 1b | Client: full SPA per spec §5 incl. §5.7 contract, client tests, coverage, lint | frontend-dev | parallel with 1a |
| 2 | Integration verification by orchestrator (all scripts, API probes, screenshots) + independent QA pass (spec-driven API + UI tests, defect report) | orchestrator + qa-engineer | QA in parallel with my checks |
| 3 | Fix rounds: defects routed back to backend-dev / frontend-dev (continued via SendMessage), merge DECISIONS/README | builders | parallel per area |
| 4 | Final verification, bookkeeping, DONE | orchestrator | — |

Interfaces: spec §4 is the API contract; client mirrors types in `client/src/api/types.ts`;
the server serves `client/dist` in production; Vite proxies `/api` in dev.

## Timeline
| # | time (UTC) | event | agent | summary |
|---|---|---|---|---|
| 0 | 08:17 | setup | orchestrator | `npm install --prefix tools`; created run dir, RUN_LOG, run.json, CONTRACT.md |
| 1 | 08:20 | spawn (group 1) | backend-dev | Phase 0 scaffold: workspace package.jsons, placeholders, single npm install, node:sqlite-in-vitest check |
| 1r | 08:21 | result | backend-dev | Done. express 5.3, TS 5.9, vitest 3.2.7, vite 7.3, React 19.3, RR 7.18, recharts 3.11, Tailwind 4.3. node:sqlite works in vitest w/o config. seed = `tsx src/seed.ts`. Lint/vitest configs left to owners. |
| 2 | 08:22 | spawn (group 2) | backend-dev | Phase 1a: full server (DB, all §4 endpoints, SPA serving, seed, tests, coverage, lint, README, DECISIONS) |
| 3 | 08:22 | spawn (group 2) | frontend-dev | Phase 1b: full SPA (§5 incl. §5.7 contract, tests, coverage, lint, screenshots) |
| 2r | 08:29 | result | backend-dev | Server done: 155 tests pass, ~98% line coverage, lint/typecheck/build clean; seed 11 cats/125 tx/5 budgets (skips if data, `--reset` reseeds). |
| v1 | 08:30 | verify | orchestrator | Rebuilt + reran server tests (155 pass). Probed ~30 API cases on :4150 (validation, 409s, PATCH type rules, CSV quoting, budgets progress, summary/trend, 404s, malformed JSON): all match spec. |
| 3r | 08:34 | result | frontend-dev | Client done: 57 tests pass, ~97% line coverage, lint/typecheck/build clean; §5.7 checklist claimed complete; reported `npm start` 404 on `/`. |
| v2 | 08:35 | verify | orchestrator | Full `npm run build` OK. `npm start` on :4151 → `/`, deep links, assets all 404 with HTML stack trace (spaFallback/send). Root cause hypothesis: `.claude` dot-segment in absolute path + send's dotfiles=ignore. |
| 4 | 08:37 | continue (group 3) | backend-dev | Fix SPA serving/dotfile bug + no stack-trace leaks + regression test; fill README client section; merge DECISIONS.client.md |
| 5 | 08:37 | spawn (group 3) | qa-engineer | Independent spec-driven QA: API edge cases, UI §5/§5.7 via Playwright, all scripts, new qa-* tests only |
| 4r | 08:37 | result | backend-dev | Confirmed root cause (send dotfile check on absolute path). Fallback uses `sendFile('index.html',{root})`; dotted last segment → plain 404; last-resort handler, no HTML stack traces; regression test under `.hidden/dist`; 160 server tests pass; README client section + DECISIONS merged. |
| v3 | 08:38 | verify | orchestrator | `npm start` on :4152: `/`, deep links 200 html; missing asset 404 text; `/api/x` 404 JSON. Screenshots in `screenshots/orch/`: sidebar now full height; mobile transactions OK (filter panel tall on mobile: polish candidate). |
| 5r | 08:45 | result | qa-engineer | No spec defects in API or UI; all 5 scripts pass; added `server/test/qa-acceptance.test.ts` (29 tests, pass). Minor: 409 duplicate shown twice (field + toast), bundle 781 kB, no contrast audit. |
| v4 | 08:46 | verify | orchestrator | Reviewed QA screenshots (tx modal errors, empty dashboard, category modal): clean. Decided one client polish round. |
| 6 | 08:47 | continue (group 4) | frontend-dev | Polish: single error display for 409s, collapsible mobile filters, desktop filter layout, route code-splitting, contrast/focus pass |
| 6r | 08:47 | result | frontend-dev | All 5 polish items done; 60 client tests pass; build has no chunk warning; screenshots in `screenshots/polish/`. |
| 7 | 08:47 | continue | backend-dev | Docs only: append the polish-round client decisions to `app/DECISIONS.md` |
| 7r | 08:48 | result | backend-dev | Appended 4 client decisions; README unchanged (no bundle details). |
| v5 | 08:48 | verify | orchestrator | From app/: typecheck, lint, build, test (server 189 + client 60), test:coverage all exit 0; both coverage-summary.json exist (server 97.0% lines, client 97.7% lines); no chunk warning. `npm start` on :4153 with a fresh DB_PATH → empty data (no auto-seed); `npm run seed` → 11 categories; summary OK; mobile screenshots in `screenshots/final/`. No listeners left on 4100–4999. |

## Decisions
- D1: Phase 0 scaffold by one agent so `npm install` runs once in the workspace tree; parallel builders afterwards avoid adding deps.
- D2: Ownership split (CONTRACT.md): backend-dev owns root package.json/README/DECISIONS; frontend-dev owns `client/**` and writes its decisions to `client/DECISIONS.client.md`, merged at integration.
- D3: Server compiled with `tsc` (`server/dist`), `npm start` = `node dist/index.js` in the server workspace; paths (DB default, client dist) resolved relative to the server package, not the cwd.
- D4: Port ranges per agent for verification (CONTRACT.md); spec default PORT 4000 unchanged.
- D5: Accepted the client's filter label wording ("Show" for type, "Group" for category) so the page filters never collide with the mandatory form labels `Type`/`Category` when a modal is open (substring label matching).
- D6: run.json `totalTokens` for a continued agent (SendMessage) is copied as reported in its usage line. It appears to be cumulative for that agent, so don't sum it naively; exact totals come from the transcript.
- D7: After QA found no spec defects, ran one client polish round only (UX duplication, mobile filters, layout, bundle split, contrast/focus) because the spec scores visual quality and a11y. Empty query values treated as absent (server choice) accepted; the spec is silent.

## Final state
**Shipped (complete).** 7 agent calls: 3 spawns and 4 continuations, in 4 parallel groups. Wall clock 08:17–08:49 UTC.

What works (verified by me, not only claimed):
- All spec §2.1 scripts from `app/`: install, build, start (API and SPA on one origin, SPA fallback for deep links, JSON 404 for unknown `/api/*`), dev, test, test:coverage (both json-summary files), typecheck, lint, seed.
- API: about 30 manual probes of §4 rules all matched. QA's independent black-box pass found no spec defects (29 acceptance tests kept in `server/test/qa-acceptance.test.ts`).
- UI: all four pages; the §5.7 labels, button texts, aria-labels, data-testids and nav names were checked by QA with Playwright. The flows tested were create, edit and delete for transactions, categories and budgets; filters; pagination; CSV export; delete-in-use toast; empty states; and the 375px layout. Code-split bundle. Screenshots under `screenshots/` (builder, `qa/`, `orch/`, `polish/`, `final/`).
- Tests: server 189 (97.0% lines), client 60 (97.7% lines).

Defect found and fixed during the run: SPA fallback 404 plus HTML stack-trace leak under `npm start`. Cause: the absolute path has a `.claude` dot-segment and `send` has dotfiles=ignore. Now fixed, with a regression test.

Known minor issues (not fixed, judged acceptable):
- Long budget category names truncate ("Dining…") on the 375px dashboard.
- Firefox/Safari have no native month picker, so `<input type="month">` falls back to text.
- The mobile "Filters" toggle is plain, with no icon.
- Filter labels are "Show"/"Group" (deliberate, see D5).
- No automated axe or contrast audit; contrast was checked by hand calculation only.
- Node prints an SQLite ExperimentalWarning on start.

Why I stopped: every required script passes and every mandatory contract item is verified. An independent QA pass found no spec defects, and the one integration defect plus the UX polish items are fixed and re-verified. Further rounds would be cosmetic.
