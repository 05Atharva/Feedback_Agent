# Run log: poc-a-run-1

## Plan
Contracts first: `CONTRACTS.md` (run root) pins workspace scripts, ownership, runtime wiring,
API types and orchestrator decisions so server and client can be built in parallel.

Work packages:
| WP | Owner | Scope | Depends on | Parallel group |
|---|---|---|---|---|
| WP0 scaffold | backend-dev | root `package.json` (exact scripts), server + client workspace skeletons, deps, tsconfig/eslint/vitest configs, one `npm install`, hello-world build/test green | – | 1 |
| WP1 server | backend-dev | full API §4, validation, data access, seed, static SPA serving, Supertest tests for every endpoint, README/DECISIONS | WP0 | 2 |
| WP2 client | frontend-dev | full SPA §5 (layout/nav, 4 pages, API client, forms, toasts, charts), §5.7 testability contract, client tests | WP0 | 2 |
| WP3 QA | qa-engineer | independent acceptance pass on the integrated app: API contract probe + UI flows vs §4/§5.7, defect report, extra tests | WP1+WP2 | 3 |
| WP4 fixes | backend-dev / frontend-dev | fix defects from my verification + QA | WP3 | 4 |

Interfaces: REST contract per spec §4 + CONTRACTS.md §4; client uses relative `/api` URLs;
server serves `client/dist`. Ownership: backend owns root + `server/`, frontend owns `client/`.

## Timeline
| # | time (UTC) | event | agent | summary |
|---|---|---|---|---|
| 0 | 2026-11-28T18:32Z | setup | orchestrator | `npm install --prefix tools`, created RUN_DIR, CONTRACTS.md, RUN_LOG.md, run.json |
| 1 | 2026-11-28T18:33Z | spawn | backend-dev | WP0 scaffold workspaces (group 1, sequential) |
| 2 | 2026-11-28T18:42Z | result | backend-dev | WP0 done; verified build + tests green myself (1+1 tests). React 19, Vite 8, Tailwind 4, Express 4, Vitest 5, ESM server |
| 3 | 2026-11-28T18:43Z | spawn | backend-dev | WP1 full server API, seed, tests (group 2, parallel) |
| 4 | 2026-11-28T18:43Z | spawn | frontend-dev | WP2 full client SPA, tests, screenshots (group 2, parallel) |
| 5 | 2026-11-28T18:51Z | result | backend-dev | WP1 done: 99 server tests, 99.6% lines. My independent API probe (94 checks vs spec §4 + CONTRACTS §5) on fresh DB: 94/94 pass. Server tests/lint/typecheck re-run green |
| 6 | 2026-11-28T19:01Z | result | frontend-dev | WP2 done: 83 client tests, 89.5% lines. I re-ran root build/typecheck/lint/test:coverage: all exit 0 (99+83 tests, both coverage-summary.json present). npm start + seed + 8 screenshots reviewed: strong design; polish items noted (sidebar bg stops at viewport height on full-page capture, tall mobile filter panel, lone Sort row) |
| 7 | 2026-11-28T19:01Z | spawn | qa-engineer | WP3 Playwright acceptance pass (UI flows vs §5/§5.7, desktop+mobile), QA_REPORT.md (group 3) |
| 8 | 2026-11-28T19:19Z | result | qa-engineer | WP3 done: qa/acceptance.mjs 33/34 pass (desktop+mobile, seeded+empty DB). D1 medium: getByLabel('Type') ambiguous on /categories (filter group aria-label); D2 low: mobile budget name truncation. npm test green |
| 9 | 2026-11-28T19:19Z | spawn | frontend-dev | WP4 fixes: D1 + full label/button locator-uniqueness audit, D2, sidebar full-height, filter panel layout, route code-splitting; must pass qa/run.sh (group 4) |
| 10 | 2026-11-28T19:19Z | spawn | backend-dev | WP5 README cleanup (duplicate Client heading, add client architecture + testing sections); README only, parallel with WP4 (group 4) |
| 11 | 2026-11-28T19:20Z | result | backend-dev | WP5 done: README now has single Client architecture section + Testing section; I checked headings and content |
| 12 | 2026-11-28T19:35Z | result | frontend-dev | WP4 done: D1/D2 fixed, sidebar full height, filters one row (xl) / 2-col grid (mobile), routes lazy (main 268 kB). I re-verified: build/typecheck/lint/test:coverage exit 0 (99+83 tests); qa/run.sh 34/34 + collisions 480/480; API probe 94/94 on fresh DB; default npm start creates empty DB; screenshots reviewed |
| 13 | 2026-11-28T19:35Z | finish | orchestrator | Shipped. No listeners left in 4100–4999; temp DBs removed |

## Decisions
- D1: Scaffold first (sequential) to avoid two builders running concurrent `npm install` on one workspace root (lockfile races on Windows).
- D2: One backend-dev for the whole server and one frontend-dev for the whole client (shared app shell/DB module make finer splits collide); parallelism is server ∥ client.
- D3: API ambiguities resolved in CONTRACTS.md §5 (non-numeric id → 404, PATCH budget only limitCents, tie-break orders, percentUsed rounding, min>max → 400, non-object body → 400, CSV CRLF + Content-Disposition).
- D4: Port ranges per agent (backend 4100–4499, frontend 4500–4799, QA 4800–4999) to avoid collisions in parallel.
- D5: Accepted server builder choices logged in app/DECISIONS.md (empty notes → null, empty PATCH accepted, repeated query param → 400, seed clears DB first). ASCII-only case-insensitive `q` search accepted (spec examples are ASCII).
- D6: Accepted client choices: filter labels `Show`/`Group` (avoid label-locator collisions with the form's `Type`/`Category` while modal is open), Export CSV as `<a role=button download>`, mobile nav behind a menu button (spec allows collapsible).
- D7: Kept a single `data-testid="toast"` container holding stacked toasts (spec: "notification container (must contain the message text)"); per-toast testids would make `getByTestId('toast')` ambiguous.
- D8: Stop criterion: all spec §2.1 scripts exit 0, independent API probe 94/94, Playwright acceptance 34/34 + locator-uniqueness 480/480 at desktop and mobile, visual review of all pages. Remaining items (below) are low-impact and not worth another round.

## Final state
**Status: complete.** The Ledgerly app in `app/` builds and starts with the spec scripts.

What works, verified by me rather than taken from builder reports:
- `npm install`, `npm run build`, `npm run typecheck`, `npm run lint`, `npm test` and `npm run test:coverage` all exit 0. There are 99 server tests (99.6% line coverage) and 83 client tests (89.6% line coverage). Both `coverage-summary.json` files are written.
- `npm start` serves the API and the SPA on PORT with SPA fallback. The default DB_PATH creates an empty database, and `npm run seed` loads 12 categories, about 100 transactions over 6 months and 5 budgets (one over budget).
- My API contract probe (`spec §4` + CONTRACTS §5, 94 checks) passes on a fresh DB.
- The QA Playwright acceptance suite (`qa/run.sh`: 34 flows at desktop and mobile, seeded and empty DB) passes. So does the locator-uniqueness check (480 checks) for every §5.7 label and button text.
- I reviewed screenshots of all four pages at 1440 px and 375 px. The design is clean and consistent, over-budget items stand out, there is no horizontal overflow, and the empty states work.

Known minor issues (also in run.json):
- The `q` search is case-insensitive for ASCII only.
- The Dashboard chunk is 459 kB, lazy-loaded.
- Contrast was checked visually only.
- The mobile nav is behind a menu button.
- Node prints an experimental-SQLite warning.

Why I stopped: every hard requirement checks out, the one QA defect is fixed and its fix is re-verified, and the remaining items are cosmetic or inherent to the platform.
