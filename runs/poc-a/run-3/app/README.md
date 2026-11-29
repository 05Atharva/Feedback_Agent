# Ledgerly

A single-user personal finance and expense tracker: categories, transactions, monthly budgets,
a dashboard with totals, spending by category, budget progress and a 6-month trend. No
authentication.

- **Server** (`server/`): Node.js 24, Express 4, TypeScript (strict), SQLite via the built-in `node:sqlite`.
- **Client** (`client/`): React + Vite + Tailwind CSS single-page app with React Router.
  Pages: Dashboard (`/`), Transactions (`/transactions`), Categories (`/categories`), Budgets (`/budgets`).

## Requirements

Node.js 24 or newer. No native addons are used.

## Setup and run

```bash
npm install          # installs both workspaces
npm run build        # builds the client (Vite) and the server (tsc -> server/dist)
npm start            # API under /api plus the built SPA on http://localhost:4000
```

`npm start` serves the compiled API and the built client from one port. Any non-`/api` GET that
does not match a static file returns the client's `index.html` (client-side routing). If
`client/dist` does not exist the server still starts and serves the API only.

For development run `npm run dev` (API with file watching plus the Vite dev server, which proxies
`/api` to `http://localhost:${API_PORT:-4000}`).

## Scripts (run from this folder)

| Script | What it does |
|---|---|
| `npm install` | Install all workspaces. |
| `npm run build` | Build client then server. |
| `npm start` | Run the compiled server (API + SPA). |
| `npm run dev` | Server (`tsx watch`) and client (Vite) together. |
| `npm test` | Run server and client tests once. |
| `npm run test:coverage` | Same, with coverage; writes `server/coverage/coverage-summary.json` and `client/coverage/coverage-summary.json`. |
| `npm run typecheck` | `tsc --noEmit` for both workspaces. |
| `npm run lint` | ESLint for both workspaces. |
| `npm run seed` | Replace the contents of the database with demo data (see below). |

Every script also exists per workspace, e.g. `npm test -w @ledgerly/server`.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | HTTP port. |
| `DB_PATH` | `server/data/ledgerly.db` | SQLite file. A relative value is resolved against the current working directory (the `server/` folder when run through npm scripts). A missing file (and its folder) is created with the schema and no data; the server never seeds automatically. |
| `CLIENT_DIST` | `client/dist` | Directory of the built SPA. |
| `API_PORT` | `4000` | Dev only: where the Vite dev server proxies `/api`. |

## Seed data

`npm run seed` honours `DB_PATH`. It **deletes all existing categories, transactions and budgets**
and inserts 11 categories (8 expense, 3 income), about 170 transactions over the current and five
previous months (never later than today), and budgets for the current and previous month. One
current-month budget (Dining Out) is deliberately over its limit. Running it twice yields the same
shape of data.

## Architecture

### Server (`server/src`)

| Path | Responsibility |
|---|---|
| `index.ts` | Process entry: config, open DB, listen, graceful shutdown. |
| `app.ts` | `createApp(db, { clientDist })` app factory (used by the tests): static files, `/api` routers, 404 handling, SPA fallback, error handler. |
| `config.ts` | Environment parsing. |
| `db/` | `schema.ts` (DDL), `connection.ts` (open DB, `PRAGMA foreign_keys = ON`, transaction helper). |
| `routes/` | One Express router per resource (categories, transactions, budgets, summary). Thin: parse, call validation and repositories, shape the response. |
| `validation/` | Pure request validators (body and query) that collect field issues and throw a 400. |
| `repositories/` | All SQL (parameterised only) and row-to-JSON mapping. |
| `middleware/error.ts` | Error envelope `{ error: { code, message, details? } }`, JSON parse errors, 500 without leaking internals. |
| `csv.ts` | RFC 4180 CSV helpers. |
| `seed.ts` | Demo data generator. |

Tests live in `server/tests` (Vitest + Supertest against in-memory databases).

### Client (`client/src`)

A React single-page app built with Vite and styled with Tailwind CSS. It calls the API with relative
`/api/...` URLs, so it works from the same origin in production and through the Vite proxy in
development. See `client/` for details.

## API summary

All money values are integer cents; dates are `YYYY-MM-DD`, months `YYYY-MM`.

- `GET /api/health`
- `GET|POST /api/categories`, `GET|PATCH|DELETE /api/categories/:id`
- `GET|POST /api/transactions`, `GET /api/transactions/export.csv`, `GET|PATCH|DELETE /api/transactions/:id`
- `GET|POST /api/budgets`, `PATCH|DELETE /api/budgets/:id`
- `GET /api/summary?month=`, `GET /api/summary/trend?end=&months=`

Errors use one envelope for every non-2xx response: `400 VALIDATION_ERROR` (with `details`),
`404 NOT_FOUND`, `409 CONFLICT`, `409 CATEGORY_IN_USE`, `500 INTERNAL_ERROR`.
