# Ledgerly

Single-user personal finance tracker: categories, transactions, monthly budgets and a dashboard.
TypeScript everywhere, Express + `node:sqlite` on the server, React + Vite + Tailwind on the client.

Requires **Node.js 24+** (uses the built-in `node:sqlite`; Node prints an "experimental" warning, which is expected).

## Quick start

```bash
npm install
npm run seed        # optional demo data (into ./server/data/ledgerly.db)
npm run build
npm start           # API + built SPA on http://localhost:4000
```

## Scripts (run from this folder)

| Script | What it does |
|---|---|
| `npm install` | Installs all workspaces (`server`, `client`). |
| `npm run build` | Compiles the server (`server/dist`) and builds the client (`client/dist`). |
| `npm start` | Serves `/api` and the built SPA (with `index.html` fallback for non-`/api` GETs) on one port. |
| `npm run dev` | Server (`tsx watch`, port 4000) and Vite dev server together; Vite proxies `/api`. Open the Vite URL it prints. |
| `npm test` | All tests once (server, then client). |
| `npm run test:coverage` | Tests with coverage; writes `server/coverage/coverage-summary.json` and `client/coverage/coverage-summary.json`. |
| `npm run typecheck` | `tsc --noEmit` for both workspaces. |
| `npm run lint` | ESLint (flat config, typescript-eslint) for both workspaces. |
| `npm run seed` | Inserts demo data (see below). |

Any script can target one workspace, e.g. `npm run test -w server`.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | HTTP port. |
| `DB_PATH` | `./data/ledgerly.db` (relative to `server/`; an explicit value is relative to the current directory, `:memory:` allowed) | SQLite file. Created, with its folder and schema but **no data**, if missing. |

Also read: `API_PORT` (client dev proxy target, falls back to `PORT`) and `SEED_RESET` (seed script only).

### Seeding

`npm run seed` adds 11 categories, ~95 transactions over the last 6 months (including the
current month) and 7 budgets (current month has one over budget, one near its limit and some
comfortable ones). The data is deterministic and relative to today's date. If the database
already has categories the seed is **skipped** so real data is never overwritten; set
`SEED_RESET=1` (e.g. `SEED_RESET=1 npm run seed`) to wipe and reinsert. The server never seeds by itself.

## Architecture

```
server/
  src/
    index.ts            process entry: reads PORT/DB_PATH, opens the DB, listens
    app.ts              createApp({ db }) factory: JSON parsing, routers, SPA serving, error handler
    config.ts           path/port resolution
    db.ts               opens SQLite (foreign keys ON) and creates the schema
    errors.ts           ApiError + helpers for the error envelope
    validation.ts       request body/query parsing and validation (no SQL here)
    routes/             thin controllers per resource (categories, transactions, budgets, summary)
    repositories/       all SQL (parameterised) per resource
    util/               date and CSV helpers
    seed.ts, cli/seed.ts  demo data
  tests/                Vitest + Supertest, each test builds an app over its own in-memory DB
client/                 React SPA (see below)
```

API contract: see the project spec (`/api/health`, `/api/categories`, `/api/transactions`
incl. `export.csv`, `/api/budgets`, `/api/summary`, `/api/summary/trend`). Errors always use
`{ "error": { "code", "message", "details?" } }` with codes `VALIDATION_ERROR` (400),
`NOT_FOUND` (404), `CONFLICT` / `CATEGORY_IN_USE` (409) and `INTERNAL_ERROR` (500).

Money is stored and transported as integer cents; dates are `YYYY-MM-DD`, months `YYYY-MM`.

## Client

React 18 + Vite + Tailwind CSS 4 + React Router 6 SPA (TypeScript strict), charts with Recharts. It builds to
`client/dist`, which the server serves in production. Full details in [client/README.md](./client/README.md).

```
client/src/
  api/         REST types and a single fetch wrapper (ApiError with field details)
  hooks/       useAsyncData, useDebounce, useCategories
  lib/         money (cents), dates, validation (mirrors server rules), serverErrors
  components/  layout, modal/confirm dialog, toast, form fields, progress bar, forms, icons
  pages/       Dashboard, Transactions, Categories, Budgets
  test/        Vitest + Testing Library setup and fetch mocks
```

- All requests use relative `/api` URLs; in development Vite proxies `/api` to `http://localhost:${API_PORT ?? PORT ?? 4000}`.
- Failed responses are parsed from the error envelope; the message is toasted and `details` are mapped onto form fields.
- Amounts are typed as decimals and converted to integer cents; display is en-US USD.
- Accessible dialogs (focus trap, Escape), labelled controls, and `data-testid` hooks required by the spec.
- Client-only scripts: `npm run preview -w client` serves the built app with the same `/api` proxy.

## Design notes

Choices where the spec was open (server and client) are listed in [DECISIONS.md](./DECISIONS.md).
