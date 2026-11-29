# Run log: poc-a-run-3

## Plan

Integration contract written first: `runs/poc-a/run-3/CONTRACT.md` (ownership, workspace
layout, script contract, runtime contract, ports). The API contract is spec §4 verbatim.

Work packages:

| WP | Owner | Scope | Depends on |
|---|---|---|---|
| WP1 server | backend-dev | root package.json/README/DECISIONS + `server/**`: schema, validation, all §4 endpoints, CSV export, SPA serving, seed, Supertest tests per endpoint, lint/typecheck/coverage | contract only |
| WP2 client | frontend-dev | `client/**`: Vite+React+Tailwind SPA, 4 pages, API client, forms, charts, toasts, §5.7 testability contract, client tests | contract + spec §4 shapes |
| WP3 verify (orchestrator) | me | install, build, test, coverage, typecheck, lint, start, curl probe of §4, screenshots desktop+mobile | WP1+WP2 |
| WP4 QA | qa-engineer ×2 (4a UI in real browser, 4b API + scripts + §6) | independent spec-conformance testing; add tests; defect list with evidence | WP3 |
| WP5 fix | backend-dev / frontend-dev (continued via SendMessage, keeping context) | fix defects from WP3/WP4, polish UI | WP4 |
| WP6 final verify | me | rerun full gate + QA harness, own screenshots, bookkeeping | WP5 |

Parallelism: WP1 ‖ WP2 (disjoint file ownership; interface = spec §4 + contract). WP4a ‖ WP4b.
WP5a ‖ WP5b (WP5a started as soon as 4b reported, while 4a was still running).

## Timeline

Times: #0 and the final row are clock readings; the others were not clock-stamped at the time
and are approximate (order is exact).

| # | time (UTC) | event | agent | summary |
|---|---|---|---|---|
| 0 | 11:13 | setup | orchestrator | tools installed, run dir created, CONTRACT.md written |
| 1 | ~11:17 | spawn (group 1) | backend-dev | WP1: root files + full server (API, seed, tests, lint) |
| 2 | ~11:17 | spawn (group 1) | frontend-dev | WP2: full client SPA + client tests + screenshots |
| 3 | ~11:28 | result | backend-dev | WP1 done: 221 server tests pass, cov 96% stmts, lint/typecheck/build/seed OK, live probe OK; client integration untested |
| 4 | ~11:29 | verify | orchestrator | own curl probe of compiled server (port 4500, seeded temp DB): ~25 edge cases (400/404/409/CATEGORY_IN_USE, CSV header/content-type, budgets progress, summary, trend bounds) all match spec. Nit: message "A expense category" grammar. |
| 5 | ~11:33 | result | frontend-dev | WP2 done: 68 client tests pass, cov 90% stmts, lint/typecheck/build OK; screenshots taken; forms never driven in a real browser; mobile nav = fixed bottom tab bar |
| 6 | ~11:35 | verify | orchestrator | reviewed WP2 screenshots: clean, consistent design. Issues: (a) desktop sidebar bg ends at viewport height on full-page captures; (b) mobile fixed tab bar lands mid-page in full-page captures; (c) mobile transaction filters fill the whole first screen; (d) donut legend truncates "Entertainment". |
| 7 | ~11:38 | verify | orchestrator | full gate from app/: install, build, typecheck, lint, test (221+68), test:coverage all exit 0; both coverage-summary.json written. `npm start` (PORT 4501, new DB): SPA at /, deep routes → index.html, /api/nope → 404 JSON, empty DB created with no data. |
| 8 | ~11:39 | spawn (group 2) | qa-engineer | WP4a: real-browser Playwright acceptance of §5 / §5.7 (script in run-3/qa/, no app edits) |
| 9 | ~11:39 | spawn (group 2) | qa-engineer | WP4b: API conformance hunt + new server acceptance tests, scripts/env (dev, seed minimums, defaults), §6 review, README accuracy |
| 10 | ~11:45 | result | qa-engineer (4b) | +78 server acceptance tests (76 pass, 2 it.fails). Defects: %zz path → 500 (should be 404); `q` not case-insensitive for non-ASCII. dev/seed/default DB_PATH/PORT 4000 all verified; §6 clean; README accurate. |
| 11 | ~11:46 | continue (group 3) | backend-dev | WP5a: fix both defects, flip it.fails, CRLF CSV, "An expense" grammar, README seed claim, merge client DECISIONS |
| 12 | ~11:51 | result | backend-dev | WP5a done: URIError→404, js_lower for Unicode q, CRLF CSV, grammar, DECISIONS merged; 305 server tests pass; live curl evidence provided |
| 13 | ~11:55 | result | qa-engineer (4a) | Playwright harness `qa/ui-acceptance.mjs`: 97/98 pass. D1 HIGH: unscoped getByLabel('Type'/'Category') ambiguous (filter labels collide with form labels). D2 toasts overlap header Add button. D3 409s only as toast, not form-error. |
| 14 | ~11:56 | continue (group 3) | frontend-dev | WP5b: fix D1–D3 + my visual items (sidebar height, mobile bar, compact mobile filters, legend truncation, code-split); rerun QA harness to 0 failures; new screenshots |
| 15 | ~12:00 | result | frontend-dev | WP5b done: filter labels → "Show"/"Group", modal makes background inert+aria-hidden, toasts bottom-right, 409 → form-error + toast, full-height sidebar, mobile sticky top tab bar, compact filters, legend wraps, charts lazy-loaded (no chunk warning); 69 client tests; harness 98/98 (harness edited only to the new "Group" label) |
| 16 | ~12:01 | verify | orchestrator | final gate from app/: install, build (no chunk warning), typecheck, lint, test (305 server + 69 client), test:coverage all exit 0. QA harness rerun: 98/98 PASS (process exits 1 only because of the expected ERR_CONNECTION_REFUSED console line from its deliberate server-kill phase C). Own Playwright screenshots of transaction modal with field errors, success toast, confirm dialog (desktop + mobile), and review of wp5 budgets/dashboard-m: all good. |
| 17 | 12:03 | cleanup | orchestrator | stopped my server (4502) and a leftover `npm run dev` server from WP4b on 4353; no run ports listening; no DB files or data/ dir inside app/ |

## Decisions
- D1: Server compiled with tsc → `server/dist`; seed/dev run without build (tsx). (Spec silent on compile strategy.)
- D2: Each workspace owns its own ESLint/TS/Vitest config; root scripts fan out with `-w`. Avoids file collisions between parallel builders.
- D3: Client keeps its own copy of API types (no shared package): spec §4 is the shared contract; avoids a cross-package build dependency.
- D4: frontend-dev wrote `client/DECISIONS.md`; backend-dev merged it into root `DECISIONS.md` (single owner of root files) in WP5a.
- D5: Accepted backend choice that a *relative* non-default DB_PATH resolves against the process cwd (npm -w runs scripts with cwd=server/, so via the npm scripts it is server-relative anyway, matching the spec).
- D6: Accepted: seed clears and reinserts (deterministic), `minAmount > maxAmount` → 400, empty PATCH body → 200 no-op.
- D7: Non-ASCII `q` case-folding treated as in scope (spec says case-insensitive, no ASCII caveat), so fixed. CSV switched to CRLF (the spec explicitly cites RFC 4180).
- D8: After the WP5a merge, frontend-dev edits the "## Client" section of root DECISIONS.md directly (backend no longer touches that section), so no second merge step.
- D9: §5.7 says fields must be "reachable by its label text"; treat this as unambiguous unscoped `getByLabel` while a form is open, so filter labels must not contain form-label substrings. Mobile filters stay visible (no toggle) so testids are reachable at 375px without extra clicks.
- D10: Kept the QA Playwright harness outside `app/` (`run-3/qa/`) so `npm test` stays Vitest-only per §2.1; it is a run-level acceptance tool, not part of the product.
- D11: Mobile navigation is a sticky top tab bar (always visible) rather than a collapsible menu; spec allows "collapsible on mobile is fine", and always-visible links are safer for automated tests.
- D12: Routes stay eagerly loaded; only charts are lazy (lazy routes caused an empty category list on first paint in the harness).

## Final state

**Works (verified by me, by running things):**
- From `app/`: `npm install`, `npm run build` (no warnings), `npm run typecheck`, `npm run lint`, `npm test` (305 server + 69 client tests), and `npm run test:coverage` (writes `server/coverage/coverage-summary.json` and `client/coverage/coverage-summary.json`) all exit 0. Server coverage is ~96% statements and client ~90%.
- `npm start` serves the API and the SPA on one origin, with SPA fallback for deep routes and a JSON 404 for unknown `/api/*`. A new DB_PATH creates an empty schema with no seed. `npm run seed` gives 11 categories, 171 transactions over 6 months, 5 budgets this month (1 over budget) and 3 last month. `npm run dev` and the default PORT/DB_PATH were verified by QA 4b.
- All §4 endpoints match the spec on ~25 orchestrator curl probes, the 305 server tests, and QA's independent 78-case acceptance file.
- UI: 98/98 real-browser acceptance checks pass. They cover the §5.7 contract (labels unambiguous unscoped, button texts, aria-labels, all testids), CRUD flows on all pages, filters, pagination, sort, CSV export, validation, error states on 500 and server down, keyboard and focus trap, console cleanliness, and 375px mobile.
- Visual: clean, consistent design on desktop and mobile; screenshots are in `run-3/screens/` (`wp5-*`, `orch-*`).

**Known issues / not done:**
- WCAG AA contrast was not measured with a tool (only reviewed visually), and there was no axe audit.
- Charts and native date/month inputs depend on the browser (Firefox renders `type="month"` as a text field).
- Vitest prints Node's `node:sqlite` ExperimentalWarning, which is harmless.

**Why I stopped:** every spec script works, the API conforms on three independent layers of checks, the UI passes the full real-browser acceptance suite with no open defects, and the visual review shows no remaining issues worth another round.
