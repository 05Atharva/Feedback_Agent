# Ledgerly build contracts (run-level, shared by all builders)

`spec/APP_SPEC.md` is the source of truth. This file pins down the shared shapes so the
server and client can be built in parallel and fit together. If this file and the spec ever
disagree, the spec wins; tell the orchestrator in your report.

App root: `runs/poc-a/run-1/app/` (called `app/` below).

## 1. Ownership

| Path | Owner |
|---|---|
| `app/package.json`, `app/package-lock.json`, `app/.gitignore`, `app/README.md`, `app/DECISIONS.md` | backend-dev (frontend may append lines to `DECISIONS.md` and a "Client" section to `README.md`) |
| `app/server/**` | backend-dev |
| `app/client/**` | frontend-dev |

Do not edit files owned by the other builder. Use separate lines in `DECISIONS.md` prefixed
with `[server]` or `[client]`.

## 2. Workspace layout and scripts

Root `app/package.json` (exactly these scripts; extra devDependency `concurrently` at root is fine):

```json
{
  "name": "ledgerly",
  "private": true,
  "workspaces": ["server", "client"],
  "engines": { "node": ">=24" },
  "scripts": {
    "build": "npm run build -w server && npm run build -w client",
    "start": "npm run start -w server",
    "dev": "concurrently -k -n server,client \"npm run dev -w server\" \"npm run dev -w client\"",
    "test": "npm run test -w server && npm run test -w client",
    "test:coverage": "npm run test:coverage -w server && npm run test:coverage -w client",
    "typecheck": "npm run typecheck -w server && npm run typecheck -w client",
    "lint": "npm run lint -w server && npm run lint -w client",
    "seed": "npm run seed -w server"
  }
}
```

Each workspace (`server/package.json` name `@ledgerly/server`, `client/package.json` name
`@ledgerly/client`) must define: `build`, `dev`, `test` (`vitest run`), `test:coverage`
(`vitest run --coverage`, provider v8, reporters include `json-summary`, output dir
`coverage/` inside the workspace), `typecheck` (`tsc --noEmit`, `strict: true`), `lint`
(ESLint 9 flat config + typescript-eslint, inside the workspace). Server also: `start`, `seed`.

Dependencies are installed from `app/`; there is exactly one lockfile (`app/package-lock.json`)
and one `node_modules` at `app/` (no installs inside a workspace folder). The workspace
skeleton (root + both workspaces with their dependencies, configs and a hello-world build) is
created first, before parallel work starts. During parallel work, add a dependency only with
`npm install <pkg> -w server` / `-w client` run from `app/`; if npm fails with a lock/EBUSY/
ENOTEMPTY error (the other builder may be installing), wait ~20 s and retry.

## 3. Runtime wiring

- Server compiles with `tsc` to `server/dist/`; `start` = `node dist/index.js`.
- `PORT` default 4000. `DB_PATH` default `./data/ledgerly.db` **resolved relative to the
  `server/` package directory** (not process cwd); parent dir created if missing; new file gets
  schema, never data. `PRAGMA foreign_keys = ON`.
- Client builds with Vite to `client/dist/`. Server serves `client/dist` (resolved as
  `<server package dir>/../client/dist`) as static files; any non-`/api` GET that is not a
  file returns `client/dist/index.html`. Unknown `/api/*` → 404 JSON error.
- Vite dev server proxies `/api` → `http://localhost:${API_PORT ?? 4000}`.
- Client calls the API with **relative** URLs (`/api/...`). No external network calls.
- Server exports a factory `createApp(db)` (Express app, no listen) for Supertest; `index.ts`
  opens the DB and listens.

## 4. API shapes (TypeScript, as returned by the server)

```ts
type TxType = 'expense' | 'income';

interface Category { id: number; name: string; type: TxType; color: string; // '#rrggbb' lower-case
  createdAt: string; updatedAt: string }

interface Transaction { id: number; type: TxType; amountCents: number; categoryId: number;
  date: string; description: string; notes: string | null; createdAt: string; updatedAt: string }

interface TransactionPage { data: Transaction[]; page: number; pageSize: number; total: number }

interface Budget { id: number; categoryId: number; month: string; limitCents: number;
  createdAt: string; updatedAt: string }

interface BudgetWithProgress extends Budget { categoryName: string; categoryColor: string;
  spentCents: number; remainingCents: number; percentUsed: number }

interface Summary { month: string; incomeCents: number; expenseCents: number; netCents: number;
  byCategory: { categoryId: number; name: string; color: string; totalCents: number }[];
  budgets: { budgetId: number; categoryId: number; limitCents: number; spentCents: number; percentUsed: number }[] }

type Trend = { month: string; incomeCents: number; expenseCents: number }[];

interface ApiError { error: { code: 'VALIDATION_ERROR' | 'NOT_FOUND' | 'CONFLICT' | 'CATEGORY_IN_USE' | 'INTERNAL_ERROR';
  message: string; details?: { field: string; message: string }[] } }
```

Endpoints exactly as in spec §4 (health, categories, transactions incl. `export.csv`,
budgets, summary, summary/trend). Note: transactions list items do **not** include the
category name; the client joins with `GET /api/categories`.

Error `message` values must be human readable sentences suitable to show to a user verbatim,
e.g. `CATEGORY_IN_USE`: "This category is used by 12 transactions and 1 budget and can't be
deleted." `CONFLICT`: "A expense category named \"Food\" already exists." (grammar up to you).

## 5. Orchestrator decisions (apply these)

- Non-numeric or non-positive-integer `:id` → 404 `NOT_FOUND`.
- `PATCH /api/categories/:id` with `type` equal to the current type is accepted (no-op).
- `PATCH /api/budgets/:id` only changes `limitCents`; other body fields are ignored. Missing/invalid `limitCents` → 400.
- Ordering ties: categories by `lower(name)` then `id`; budgets by `lower(categoryName)` then `id`; summary `byCategory` by `totalCents` desc then `lower(name)` then `categoryId`.
- `percentUsed = Math.round(spentCents / limitCents * 1000) / 10`.
- `minAmount > maxAmount` → 400; `from > to` → 400; numeric query params must be integers.
- A request body that is not a JSON object (array, null, string) → 400 `VALIDATION_ERROR`.
- Timestamps: `new Date().toISOString()`; `updatedAt` refreshed on every successful PATCH.
- CSV: rows end with `\r\n`; `notes` null → empty field; filename via
  `Content-Disposition: attachment; filename="transactions.csv"`.
- Client: CSV export is a plain link/`window.location` to `/api/transactions/export.csv?<current filters + sort>`.
- Client: current month computed in the browser's local time.

## 6. Ports for verification
backend-dev: 4100–4499. frontend-dev: 4500–4799. qa-engineer: 4800–4999. Always use a temp
`DB_PATH` (e.g. in the OS temp dir) and stop servers you start.
