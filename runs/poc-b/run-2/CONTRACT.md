# Integration contract: poc-b-run-2

Written by the orchestrator before any code. Every builder follows this so parallel work fits
together. `spec/APP_SPEC.md` is the source of truth; this file only pins down how the pieces join.

## 1. Ownership (who may write which files)

| Path (under `runs/poc-b/run-2/app/`) | Owner |
|---|---|
| `package.json` (root, workspaces), `README.md`, `DECISIONS.md`, `.gitignore`, `.nvmrc` | backend-dev |
| `server/**` | backend-dev |
| `client/**` | frontend-dev |
| extra tests later | qa-engineer (only test files + test config, after the build waves) |

Nobody edits files they don't own in the same wave. Frontend-dev writes its decisions to
`client/DECISIONS.client.md`; the orchestrator later has them merged into `DECISIONS.md`.

## 2. Workspace scripts

Root `app/package.json`:
```json
{
  "private": true,
  "workspaces": ["server", "client"],
  "scripts": {
    "build": "npm run build -w client && npm run build -w server",
    "start": "npm run start -w server",
    "dev": "<runs server dev + client vite dev concurrently, any tool>",
    "test": "npm run test -w server && npm run test -w client",
    "test:coverage": "npm run test:coverage -w server && npm run test:coverage -w client",
    "typecheck": "npm run typecheck -w server && npm run typecheck -w client",
    "lint": "npm run lint -w server && npm run lint -w client",
    "seed": "npm run seed -w server"
  }
}
```
Each workspace (`server`, `client`) MUST define: `build`, `dev`, `test` (vitest run, no watch),
`test:coverage` (vitest run --coverage with `@vitest/coverage-v8`, reporters incl. `json-summary`,
output dir `coverage/` inside the workspace), `typecheck` (`tsc --noEmit`), `lint` (own ESLint
flat config inside the workspace). Server additionally: `start`, `seed`.

Workspace package names: `server` → `"name": "server"`, `client` → `"name": "client"`.

## 3. Serving

- `npm start` runs the server (compiled JS or a TS runner, builder's choice, but `npm run build`
  then `npm start` must work from a clean checkout after `npm install`).
- The server serves the API under `/api` and static files from `client/dist` (resolve the path
  relative to the server package, i.e. `../client/dist`). Any non-`/api` GET that is not a static
  file returns `client/dist/index.html`. Unknown `/api/*` → 404 JSON error per spec 4.1.
- `PORT` default 4000; `DB_PATH` default `./data/ledgerly.db` relative to `server/` (create parent
  dir if missing). New DB = schema, no data.
- Client dev server: Vite on its own port with `server.proxy['/api'] → http://localhost:4000`
  (overridable via env). Client calls relative URLs (`/api/...`) only.

## 4. API shapes (TypeScript, shared vocabulary)

Copy these into each side (no shared package). Must match spec section 3/4 exactly.

```ts
export type TxType = 'expense' | 'income';
export interface Category { id: number; name: string; type: TxType; color: string; createdAt: string; updatedAt: string; }
export interface Transaction { id: number; type: TxType; amountCents: number; categoryId: number; date: string; description: string; notes: string | null; createdAt: string; updatedAt: string; }
export interface Paged<T> { data: T[]; page: number; pageSize: number; total: number; }
export interface Budget { id: number; categoryId: number; month: string; limitCents: number; createdAt: string; updatedAt: string; }
export interface BudgetWithProgress extends Budget { categoryName: string; categoryColor: string; spentCents: number; remainingCents: number; percentUsed: number; }
export interface Summary { month: string; incomeCents: number; expenseCents: number; netCents: number;
  byCategory: { categoryId: number; name: string; color: string; totalCents: number }[];
  budgets: { budgetId: number; categoryId: number; limitCents: number; spentCents: number; percentUsed: number }[]; }
export interface TrendPoint { month: string; incomeCents: number; expenseCents: number; }
export interface ApiErrorBody { error: { code: 'VALIDATION_ERROR'|'NOT_FOUND'|'CONFLICT'|'CATEGORY_IN_USE'|'INTERNAL_ERROR'; message: string; details?: { field: string; message: string }[] } }
```

Note: transaction list items do NOT include the category name/color; the client joins against
`GET /api/categories`.

## 5. Ports and processes for verification

| Who | Ports |
|---|---|
| backend-dev | 4100–4199 |
| frontend-dev | 4200–4299 |
| qa-engineer | 4300–4399 |
| orchestrator | 4900–4999 |

Use a temp `DB_PATH` (e.g. under the OS temp dir) for any manual run; stop every process you start.
No external network calls at runtime (no CDN fonts/scripts).

## 6. Versions
Node 24 (`node:sqlite` `DatabaseSync`, no native addons). TypeScript strict. Express 5 preferred.
React 18+, Vite, Tailwind, React Router, Vitest (+ Supertest / Testing Library).
