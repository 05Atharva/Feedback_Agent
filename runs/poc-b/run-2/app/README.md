# Ledgerly

A single-user personal finance and expense tracker: categories, transactions, monthly budgets
and a dashboard. React SPA plus an Express/SQLite JSON API, served together from one port.

## Requirements

- Node.js 24 or newer (uses the built-in `node:sqlite`, no native addons)

## Setup and run

```bash
npm install          # installs both workspaces (server, client)
npm run build        # builds the client (Vite) and compiles the server (tsc)
npm start            # serves API under /api and the built SPA on http://localhost:4000
npm run seed         # optional demo data (see below)
```

`npm start` runs the compiled server (`server/dist/index.js`). Run `npm run build` first; if the
client has not been built the API still works and non-API pages answer with a short 503 notice.

For development run `npm run dev`: the API restarts on change (`tsx watch`) and Vite serves the
client with a proxy for `/api`.

## Scripts (run from this folder)

| Script | Purpose |
|---|---|
| `npm run build` | Build client, then compile server to `server/dist` |
| `npm start` | Serve API + built client on `PORT` |
| `npm run dev` | Server watch mode and Vite dev server together |
| `npm test` | All tests once (server then client) |
| `npm run test:coverage` | Tests with coverage; writes `server/coverage/coverage-summary.json` and `client/coverage/coverage-summary.json` |
| `npm run typecheck` | `tsc --noEmit` for both workspaces |
| `npm run lint` | ESLint (flat config) in both workspaces |
| `npm run seed` | Insert demo data into the configured database |

Any script can be limited to one side with `-w server` or `-w client`.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | HTTP port |
| `DB_PATH` | `./data/ledgerly.db` (relative to `server/`) | SQLite file. Created with the schema and no data if missing. A relative `DB_PATH` is resolved against the current working directory. `:memory:` is supported. |

## Seeding

`npm run seed` inserts 11 categories (income and expense), about 150 transactions spread over the
six months ending with the current month (nothing dated in the future), and budgets for the
current month, including one over budget and one close to its limit. It is a no-op when the
database already contains data; `npm run seed -- --reset` wipes all data first and reseeds.
The server never seeds on its own.

## Architecture

### Server (`server/`)

Express 5 + TypeScript (strict, CommonJS) + `node:sqlite` `DatabaseSync`, foreign keys on,
parameterised SQL only.

```
server/src/
  index.ts          process entry: reads PORT/DB_PATH, opens DB, listens
  app.ts            createApp(db): middleware, routers, static client, error handler
  db.ts             opens the database and applies the schema
  errors.ts         AppError + helpers producing the spec error format
  types.ts          API shapes
  validation/       request parsing and validation (body and query), no database access
  repositories/     SQL data access, one class per aggregate (+ summary queries)
  routes/           thin Express routers: parse -> repository -> JSON
  seed.ts           demo data
server/test/        Vitest + Supertest against in-memory databases
```

Errors use `{ error: { code, message, details? } }`; malformed JSON is a 400
`VALIDATION_ERROR`; unknown `/api/*` routes are a JSON 404; unexpected failures are a generic 500
with no stack trace. Static files and the SPA fallback come from `client/dist`.

### Client (`client/`)

React 18 + Vite + Tailwind CSS 3 + React Router 6 + Recharts, TypeScript strict, tested with
Vitest and Testing Library. It calls the API with relative `/api/...` URLs only (the Vite dev
server proxies `/api` to the backend) and uses a system font stack (no external requests).

```
client/src/
  main.tsx, App.tsx   entry and route table (/, /transactions, /categories, /budgets)
  api/client.ts       typed fetch wrapper; maps server errors to ApiError (code, details)
  types.ts            API shapes
  pages/              DashboardPage, TransactionsPage, CategoriesPage, BudgetsPage
  components/         Layout (sidebar on desktop, bottom tabs on mobile), Modal, ConfirmDialog,
                      Toast, TransactionForm/CategoryForm/BudgetForm, Field, MonthPicker,
                      ProgressBar, empty/loading/error states
  hooks/              useAsyncData, useDebounced
  lib/                currency formatting and client-side validation mirroring the server rules
```

Forms open in modals, deletes use a confirm dialog, and every action reports success or failure
through toasts and field-level errors. Design choices are listed in `DECISIONS.md`.

## Testing

`npm test` runs the server suites (in-memory SQLite, Supertest) and the client suites. Server
coverage is reported to `server/coverage/` (`json-summary` included).
