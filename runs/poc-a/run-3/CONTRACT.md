# Ledgerly integration contract (poc-a-run-3)

Written by the orchestrator before any code. Every builder follows this. The API itself is
fully specified in `spec/APP_SPEC.md` §3–§4 and is NOT restated here: implement it exactly.

App root: `runs/poc-a/run-3/app/` (below, paths are relative to it).

## 1. Ownership (who may write which files)

| Area | Owner |
|---|---|
| `package.json` (root, workspaces), `package-lock.json`, `README.md`, `DECISIONS.md`, `.gitignore`, root config files | backend-dev |
| `server/**` | backend-dev |
| `client/**` | frontend-dev |

Never edit files outside your area. If you need something from the other side, write it in
your final report. frontend-dev writes its decisions to `client/DECISIONS.md`; backend-dev
merges it into the root `DECISIONS.md` during integration.

## 2. Workspace layout and toolchain

- Root `package.json`: `"private": true`, `"workspaces": ["server", "client"]`, `"engines": {"node": ">=24"}`.
- Each workspace has its own `package.json`, `tsconfig.json` (`strict: true`), ESLint flat
  config (`eslint.config.js`, typescript-eslint), and Vitest config. No shared root ESLint/TS config
  is required (keeps the two packages independent).
- Workspace package names: `@ledgerly/server`, `@ledgerly/client`.
- Use exact or caret versions that exist on npm today; Node 24.14 is installed.

## 3. Script contract

Each workspace MUST define these scripts (same names):
`build`, `dev`, `test` (vitest run, no watch), `test:coverage`, `typecheck` (`tsc --noEmit`), `lint`.
Server additionally: `start`, `seed`.

`test:coverage` writes Istanbul json-summary to `<workspace>/coverage/coverage-summary.json`
(Vitest `@vitest/coverage-v8`, `coverage.reporter` includes `json-summary`).

Root scripts (backend-dev writes them exactly like this, adjusting only if a command does not work):
```json
"build":         "npm run build -w @ledgerly/client && npm run build -w @ledgerly/server",
"start":         "npm run start -w @ledgerly/server",
"dev":           "<runs server dev and client dev together, e.g. via concurrently>",
"test":          "npm run test -w @ledgerly/server && npm run test -w @ledgerly/client",
"test:coverage": "npm run test:coverage -w @ledgerly/server && npm run test:coverage -w @ledgerly/client",
"typecheck":     "npm run typecheck -w @ledgerly/server && npm run typecheck -w @ledgerly/client",
"lint":          "npm run lint -w @ledgerly/server && npm run lint -w @ledgerly/client",
"seed":          "npm run seed -w @ledgerly/server"
```

## 4. Runtime contract

- Server compiles with `tsc` to `server/dist/`. `npm start` runs the compiled server
  (`node dist/index.js` from `server/`). `npm run seed` and `npm run dev` must work without a
  prior build (use `tsx` or Node's type stripping).
- `PORT` default `4000`. `DB_PATH` default `./data/ledgerly.db` resolved relative to `server/`
  (create the parent dir if missing). New DB file → schema only, never auto-seed. `PRAGMA foreign_keys = ON`.
- The server serves the built SPA from `client/dist` (resolve as `path.resolve(<server dir>, '../client/dist')`,
  overridable with `CLIENT_DIST`). Static files first, then `/api/*` routes, then unknown `/api/*` → 404
  JSON error, then every other GET → `client/dist/index.html`. If `client/dist` does not exist the
  server still starts and serves the API (tests must not need a client build).
- Export an app factory (e.g. `createApp(db)`) so tests run against an in-memory or temp-file DB
  with Supertest. Never touch `server/data/` from tests.
- Client dev: Vite dev server proxies `/api` to `http://localhost:${process.env.API_PORT ?? 4000}`.
  Client calls the API with **relative** URLs (`/api/...`) so it works same-origin in production.
- No external network calls at runtime (no CDN fonts/scripts; bundle everything).

## 5. Client ↔ API

The client writes its own TypeScript types in `client/src/api/types.ts` mirroring spec §3/§4
exactly (field names, cents as integers, error envelope `{error:{code,message,details?}}`).
The client must surface `error.message` (and `details[].message` per field where it can map them)
from any non-2xx response.

## 6. Verification ports (for builders)

Use ports in 4100–4999 and a temp `DB_PATH` when you start the server to check your work.
backend-dev: 4100–4199. frontend-dev: 4200–4299. qa-engineer: 4300–4399. Stop what you start.
Screenshots: `node tools/screenshot.mjs <url> <out.png> [--mobile]` (run from repo root);
save screenshots under `runs/poc-a/run-3/screens/` not inside `app/`.
