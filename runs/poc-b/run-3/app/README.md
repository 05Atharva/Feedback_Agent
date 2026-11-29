# Ledgerly

A single-user personal finance tracker: categories, transactions, monthly budgets and a dashboard
with totals, spending by category, budget progress and a 6-month trend.

- **Server:** Node.js 24, Express, TypeScript (strict), SQLite via the built-in `node:sqlite`.
- **Client:** React, Vite, Tailwind CSS, React Router, Recharts.
- **Tests:** Vitest (+ Supertest on the server, Testing Library on the client).

## Setup

Requires Node.js 24 or newer.

```bash
npm install          # installs both workspaces (server, client)
npm run build        # compiles the server and builds the client
npm start            # serves the API (/api) and the built SPA on http://localhost:4000
```

To try it with demo data, run `npm run seed` once before `npm start` (see below).

## Scripts (run from this folder)

| Script | What it does |
|---|---|
| `npm run build` | Builds the server (`tsc` to `server/dist`) and the client (`client/dist`). |
| `npm start` | Runs the compiled server. Serves `/api` and the built SPA (with history fallback) on one port. |
| `npm run dev` | Server (`node --watch`) and the Vite dev server together. Vite proxies `/api` to the API. |
| `npm test` | All tests once. |
| `npm run test:coverage` | Tests with coverage; writes `server/coverage/coverage-summary.json` and `client/coverage/coverage-summary.json`. |
| `npm run typecheck` | `tsc --noEmit` for server (including tests) and client. |
| `npm run lint` | ESLint for both workspaces. |
| `npm run seed` | Replaces all data in the database with demo data (11 categories, about 130 transactions over the last 6 months, 5 budgets for the current month). |

Per-workspace: `npm run <script> -w server` or `-w client`.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | HTTP port. |
| `DB_PATH` | `./data/ledgerly.db` | SQLite file. Relative paths are resolved against `server/`. Parent folders are created. A new file gets the schema and no data. |
| `API_PORT` | `4000` | Dev only: the API port the Vite dev server proxies `/api` to. |

## Architecture (server)

```
server/src/
  index.ts          process entry: config, open DB, listen
  app.ts            createApp(db): middleware, routers, static SPA, error handler
  config.ts, db.ts  environment/paths; opening the database and schema
  routes/           thin HTTP handlers per resource (categories, transactions, budgets, summary)
  validation/       request body and query validation (pure functions, throw field-level errors)
  repositories/     all SQL (parameterised), row to JSON mapping
  middleware/       error handler and API 404
  seed.ts           demo data (npm run seed)
server/tests/       Vitest + Supertest against createApp with an in-memory database
```

The API contract (endpoints, error format `{ error: { code, message, details? } }`) is described in
`spec/APP_SPEC.md` section 4. Money is stored and transmitted as integer cents; dates are
`YYYY-MM-DD`, months `YYYY-MM`.

## Architecture (client)

```
client/src/
  App.tsx, main.tsx routes and entry
  pages/            Dashboard, Transactions, Categories, Budgets (one component per route)
  api/              typed API client (fetch wrapper, ApiError) and response types
  components/       layout/navigation, modal, forms, toasts, progress bar, empty/error states
  hooks/            data loading and debounce hooks
  lib/              money, date and form validation helpers
  *.test.ts(x)      Vitest + Testing Library, next to the code; the API client is mocked
```

The client is built with Vite into `client/dist`, which the server serves. In development Vite
proxies `/api` to the API port.

See `DECISIONS.md` for choices made where the spec was silent.
