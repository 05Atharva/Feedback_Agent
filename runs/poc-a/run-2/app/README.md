# Ledgerly

Single-user personal finance tracker: categories, transactions, monthly budgets, a dashboard
and CSV export. npm workspaces monorepo with an Express + SQLite API (`server/`) and a React SPA
(`client/`). Requires Node.js 24 (uses the built-in `node:sqlite`).

## Quick start

```bash
npm install
npm run build        # compiles the server and builds the client (required before npm start)
npm run seed         # optional: demo data (see below)
npm start            # API + built SPA on http://localhost:4000
```

`npm start` serves the API under `/api` and the built client from `client/dist` on the same
port. Unknown non-`/api` GET paths return `index.html` (client-side routing). If the client has
not been built, the API still works.

## Scripts (run from this folder)

| Script | Purpose |
|---|---|
| `npm install` | Install all workspaces |
| `npm run build` | Build server (`server/dist`) and client (`client/dist`) |
| `npm start` | Run the compiled server (run `npm run build` first) |
| `npm run dev` | Server (`tsx watch`) and Vite dev server together; Vite proxies `/api` |
| `npm test` | Run server and client tests once |
| `npm run test:coverage` | Tests with v8 coverage; writes `server/coverage/coverage-summary.json` and `client/coverage/coverage-summary.json` |
| `npm run typecheck` | `tsc --noEmit` for both workspaces |
| `npm run lint` | ESLint for both workspaces |
| `npm run seed` | Insert demo data (see below) |

Every script also exists per workspace, e.g. `npm test -w server`.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | HTTP port |
| `DB_PATH` | `server/data/ledgerly.db` | SQLite file. A missing file (and its parent directory) is created with the schema and no data. A relative `DB_PATH` is resolved against the current working directory; the default is resolved against the `server/` package, not the cwd. |

The database is never seeded automatically.

## Seeding

`npm run seed` writes into `DB_PATH`: 11 categories (income and expense), about 125 transactions
across the six months ending with the current month, and 5 budgets for the current month
(Dining Out is intentionally over budget). Dates are relative to today, and no transaction is
dated after today. If the database already contains data the seed does nothing; use
`npm run seed -- --reset` to delete all existing data first and re-seed.

## Server architecture (`server/`)

```
src/index.ts          entry: reads PORT / DB_PATH, opens the DB, listens
src/app.ts            createApp(db): Express app, JSON parsing, routers, error handler, SPA serving
src/db/               connection (path resolution, PRAGMA foreign_keys), schema SQL
src/routes/           one router per resource (HTTP only: parse, call validation + repository, respond)
src/validation/       request validation; throws 400 with per-field details
src/repositories/     all SQL (parameterised) behind small classes
src/csv.ts            CSV export formatting (RFC 4180)
src/seedData.ts       demo data generator; src/seed.ts is the CLI wrapper
test/                 vitest + supertest against in-memory SQLite databases
```

Errors use `{ "error": { "code", "message", "details?" } }` with codes `VALIDATION_ERROR`,
`NOT_FOUND`, `CONFLICT`, `CATEGORY_IN_USE` and `INTERNAL_ERROR`. See `DECISIONS.md` for the
choices made where the spec was silent.

## Client architecture (`client/`)

React 19 + Vite 7 + Tailwind CSS 4 + React Router 7 + Recharts, TypeScript strict, tested with
Vitest and Testing Library.

```
client/src/api/         typed fetch client and API types (relative /api URLs only)
client/src/hooks/       data-loading and UI hooks
client/src/components/  shared UI (forms, modals, toasts, charts, navigation)
client/src/pages/       Dashboard, Transactions, Categories, Budgets
client/src/lib/         formatting (currency, dates) and validation helpers
```

In development the Vite dev server proxies `/api` to the API at `http://localhost:${API_PORT}`
(default `4000`). `npm run dev` starts the API and Vite together.
