# Ledgerly

Personal finance tracker: Express + SQLite API (`server/`) and React SPA (`client/`).
Requires Node.js 24 or newer (uses the built-in `node:sqlite`).

## Setup

    npm install      # from this folder; installs both workspaces
    npm run build    # compile the server (server/dist) and build the client (client/dist)
    npm start        # serves the API under /api and the built SPA on PORT (default 4000)

## Scripts (run from this folder)

| Script | Purpose |
|---|---|
| `npm run build` | Build server and client |
| `npm start` | Run the compiled server; serves API and SPA on one port |
| `npm run dev` | Server (`tsx watch`) and Vite dev server together |
| `npm test` | Run all tests once |
| `npm run test:coverage` | Tests with coverage; writes `server/coverage/coverage-summary.json` and `client/coverage/coverage-summary.json` |
| `npm run typecheck` | `tsc --noEmit` for both workspaces |
| `npm run lint` | ESLint for both workspaces |
| `npm run seed` | Replace the contents of the database with demo data (see below) |

Every script also works per workspace, e.g. `npm run test -w server`.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | HTTP port |
| `DB_PATH` | `./data/ledgerly.db` | SQLite file, resolved relative to `server/` (absolute paths are used as is). A missing file and its parent directory are created with the schema and no data. |

## Seeding demo data

`npm run seed` writes to `DB_PATH`. It **clears all existing categories, transactions and budgets first**,
then inserts 12 categories, ~100 transactions across the last 6 months (relative to today), and 5 budgets
for the current month (one is intentionally over budget). The server never seeds on its own.

## Server architecture (`server/src`)

- `index.ts` opens the database and listens; `app.ts` exports `createApp(db, options?)` (used by tests with an in-memory database), wires the routers, the JSON 404, the error handler and static serving of `client/dist` with SPA fallback.
- `routes/` thin HTTP handlers per resource (categories, transactions, budgets, summary).
- `validation/` pure input validation; every invalid field is collected into `details`.
- `services/` business rules (uniqueness, in-use checks, progress, trend, CSV formatting).
- `repositories/` parameterised SQL over `node:sqlite` (`DatabaseSync`, foreign keys on).
- `db.ts` schema and connection, `config.ts` paths and env, `errors.ts` the error type and `{ error: { code, message, details? } }` format.
- Money is integer cents, dates `YYYY-MM-DD`, months `YYYY-MM`.

## Client architecture (`client/src`)

React 19 + Vite + Tailwind 4 single-page app.

- `main.tsx` and `App.tsx` mount the app and define the routes with React Router (Dashboard, Transactions, Categories, Budgets, and a not-found page) inside a shared layout.
- `api/` typed fetch client over the relative `/api` base path; failures are raised as `ApiError` carrying the server's `{ error: { code, message, details? } }` payload.
- `types.ts` shared API types.
- `lib/` money parsing and formatting in integer cents, date helpers, and form validators that mirror the server rules.
- `hooks/` data-loading and mutation hooks built on the API client.
- `components/` layout with responsive navigation, modal, confirm dialog, toast, forms (transaction, category, budget), and charts and other UI pieces.
- `pages/` Dashboard, Transactions, Categories and Budgets.
- The Vite dev server proxies `/api` to `API_PORT` (default 4000).

## Testing

- `npm test` runs the server and client suites once; `npm run test:coverage` also writes `server/coverage/coverage-summary.json` and `client/coverage/coverage-summary.json`.
- Server tests: Vitest + Supertest against in-memory SQLite, in `server/test/`.
- Client tests: Vitest + Testing Library in jsdom with `fetch` mocked, colocated as `*.test.ts(x)` next to the code they cover.
