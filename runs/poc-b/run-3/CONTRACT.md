# Ledgerly build contract (run poc-b-run-3)

Written by the orchestrator before any code. `spec/APP_SPEC.md` is the source of truth; this file
only pins down shared shapes so the backend and frontend builders can work in parallel.
If this file and the spec disagree, the spec wins.

## 1. Ownership

| Path (under `runs/poc-b/run-3/app/`) | Owner |
|---|---|
| `package.json` (root, workspaces), `package-lock.json`, `README.md`, `DECISIONS.md`, `.gitignore` | backend-dev |
| `server/**` | backend-dev |
| `client/**` | frontend-dev |

Do not edit files you do not own. Frontend decisions go in `client/DECISIONS.client.md`; the
backend links/merges it from `DECISIONS.md` in a later integration pass.

## 2. Root `app/package.json`

```jsonc
{
  "name": "ledgerly",
  "private": true,
  "workspaces": ["server", "client"],
  "engines": { "node": ">=24" },
  "scripts": {
    "build":         "npm run build -w server && npm run build -w client",
    "start":         "npm run start -w server",
    "dev":           "concurrently -n server,client \"npm run dev -w server\" \"npm run dev -w client\"",
    "test":          "npm run test -w server && npm run test -w client",
    "test:coverage": "npm run test:coverage -w server && npm run test:coverage -w client",
    "typecheck":     "npm run typecheck -w server && npm run typecheck -w client",
    "lint":          "npm run lint -w server && npm run lint -w client",
    "seed":          "npm run seed -w server"
  },
  "devDependencies": { "concurrently": "^9" }
}
```

Each workspace therefore MUST define: `build`, `test`, `test:coverage`, `typecheck`, `lint`
(+ server: `start`, `dev`, `seed`; client: `dev`).

- `test` = `vitest run` (no watch). `test:coverage` = `vitest run --coverage` with
  `@vitest/coverage-v8`, reporters including `json-summary`, `reportsDirectory: "coverage"`
  → writes `server/coverage/coverage-summary.json` and `client/coverage/coverage-summary.json`.
- `typecheck` = `tsc --noEmit` (client may use `tsc --noEmit -p <tsconfig>`; must cover app + tests).
- `lint` = ESLint 9 flat config (`eslint.config.js`) + `typescript-eslint` in each workspace
  (client adds `eslint-plugin-react-hooks`). Must exit 0.
- TypeScript `strict: true` everywhere.

## 3. Runtime

- `npm start` (from `app/`) runs the compiled server (`node dist/...`). The server serves the API
  under `/api` and the built SPA from `client/dist` (resolve the path relative to the server's
  own files, not `process.cwd()`). Any non-`/api` GET that is not a static file returns
  `client/dist/index.html`. Unknown `/api/*` → 404 JSON error.
- `PORT` default `4000`. `DB_PATH` default `./data/ledgerly.db` **relative to `server/`**
  (resolve against the server package dir, create parent dirs). New DB = schema only, never auto-seed.
- Dev: client Vite dev server proxies `/api` → `http://localhost:${process.env.API_PORT ?? 4000}`.
- When you run things yourself while building, use ports **4100–4999** and a temp `DB_PATH`,
  and stop what you start.

## 4. API

Exactly spec §4. Shapes are camelCase JSON as in the spec. Notes for both sides:

- Money is always integer cents on the wire.
- Transaction list response: `{ data, page, pageSize, total }`.
- CSV export: `GET /api/transactions/export.csv?<same filters as list>` (no page/pageSize).
  The client triggers a download of this URL built from the current filters.
- Error body: `{ error: { code, message, details? } }`. The client shows `error.message` to the
  user (toast), and maps `details[].field` to field-level errors in forms where it can.
- Server-side decisions (log in DECISIONS.md):
  - JSON types are strict: `amountCents: "100"` (string) → 400. Query-string ints must be plain
    base-10 digit strings.
  - `PATCH /api/budgets/:id` only uses `limitCents`; other body fields are ignored.
  - `npm run seed` clears existing rows, then inserts demo data (re-runnable, deterministic shape).
    Dates relative to "today"; ≥3 budgets for the current month; no future-dated transactions.

## 5. UI contract (client)

Spec §5 in full, especially §5.7. Additional constraints so automated tests are unambiguous:

- Exactly one element per `data-testid` that is meant to be unique on a page (`nav`,
  `summary-*`, `month-select`, `search-input`, `filter-type`, `pagination-*`, `toast`).
  Do NOT render a desktop table and a mobile card list at the same time (CSS-hidden duplicates
  would double-count `transaction-row`). Use one responsive structure.
- `toast`: a single container (rendered when at least one notification is visible) holding the
  message text(s); `role="status"`/`aria-live`.
- `form-error`: only for field-level messages, rendered next to the field.
- Forms open in a modal dialog (`role="dialog"`, `aria-modal="true"`); while open, the page
  behind is `inert`. Form label texts are exactly the spec's (`Type`, `Amount`, `Category`,
  `Date`, `Description`, `Notes`; `Name`, `Type`, `Color`; `Category`, `Limit`), each a real
  `<label htmlFor>` bound to one input/select. Transaction `Type` is a `<select>`.
- Prefer accessible names for page filters that do not contain those form label words, so
  label lookups don't become ambiguous (e.g. search "Search", from/to "From"/"To").
  `filter-type` is a `<select>` with option values `""`, `expense`, `income`.
- Delete flows: row/icon button `aria-label="Delete"` (or text `Delete`) → confirmation dialog
  with `Confirm` and `Cancel` buttons.
- Currency: `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })`; parse user
  decimals to cents without float drift (string-based), max 2 decimals.
- "Current month" = the browser's local current month.
