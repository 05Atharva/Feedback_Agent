# Ledgerly build contract (run poc-b-run-1)

Written by the orchestrator before any code. All builders follow it. `spec/APP_SPEC.md` is the
source of truth; this file only fixes the shared shapes the spec leaves open so parallel work fits.

## 1. Folder layout and ownership

```
runs/poc-b/run-1/app/
  package.json          # OWNER: backend-dev (workspaces root)
  README.md             # OWNER: backend-dev (frontend-dev sends its section as client/README.md)
  DECISIONS.md          # OWNER: backend-dev (frontend-dev writes client/DECISIONS.md; merged later)
  .gitignore            # OWNER: backend-dev
  server/               # OWNER: backend-dev
  client/               # OWNER: frontend-dev
```
Nobody edits a file owned by another builder. If you need a change there, say so in your report.

## 2. Root `app/package.json` (exact scripts)

```json
{
  "name": "ledgerly",
  "private": true,
  "workspaces": ["server", "client"],
  "engines": { "node": ">=24" },
  "scripts": {
    "build": "npm run build -w server && npm run build -w client",
    "start": "npm run start -w server",
    "dev": "<any: e.g. concurrently server dev + client dev>",
    "test": "npm run test -w server && npm run test -w client",
    "test:coverage": "npm run test:coverage -w server && npm run test:coverage -w client",
    "typecheck": "npm run typecheck -w server && npm run typecheck -w client",
    "lint": "npm run lint -w server && npm run lint -w client",
    "seed": "npm run seed -w server"
  }
}
```

Every workspace (`server/package.json`, `client/package.json`) MUST define these scripts:
`build`, `dev`, `test` (vitest run), `test:coverage` (vitest run --coverage, `json-summary`
reporter included, output dir `coverage/` inside the workspace), `typecheck` (tsc --noEmit),
`lint` (eslint). Server additionally: `start`, `seed`.

Shared devDependency versions (keep identical in both workspaces to avoid hoisting conflicts):
`typescript ^5.6`, `vitest ^3.2`, `@vitest/coverage-v8 ^3.2`, `eslint ^9`, `typescript-eslint ^8`.

## 3. Server <-> client integration

- Client builds to `app/client/dist/` (Vite default `outDir: 'dist'`, `base: '/'`).
- Server in production (`npm start`) serves `/api/*` routes, then static files from
  `app/client/dist`, then falls back to `client/dist/index.html` for any non-`/api` GET.
  Unknown `/api/*` → 404 JSON `NOT_FOUND`. Resolve the dist path relative to the server's own
  file location (works from `app/` and from `app/server/`).
- Client calls the API with relative URLs (`/api/...`). In `npm run dev`, Vite proxies `/api`
  to the API server (dev API port 4000 unless `PORT` set).
- `PORT` default 4000, `DB_PATH` default `./data/ledgerly.db` resolved relative to `server/`.
  Missing DB file → created with schema, no data. Directory created if missing.

## 4. API shapes

Exactly as spec section 3 and 4 (camelCase JSON, cents integers, error envelope
`{ error: { code, message, details? } }`). The client keeps its own TypeScript copy of these
types in `client/src/api/types.ts`; there is no shared package.

## 5. Ports for verification (avoid collisions between parallel agents)

| who | ports |
|---|---|
| backend-dev | 4100–4199 |
| frontend-dev | 4200–4299 |
| qa-engineer | 4300–4399 |
| orchestrator | 4400–4499 |

Always use a temp `DB_PATH` (e.g. under the OS temp dir) when starting a server for checks,
and stop every process you start.
