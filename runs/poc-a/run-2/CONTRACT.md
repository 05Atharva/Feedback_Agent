# Ledgerly build contract (run poc-a-run-2)

Written by the orchestrator. `spec/APP_SPEC.md` (repo root) is the source of truth; this file
only fixes the shared shapes so parallel builders fit together. App root = `runs/poc-a/run-2/app/`
(called `app/` below).

## Ownership
| Area | Owner |
|---|---|
| `app/package.json`, `app/package-lock.json`, `app/server/**`, `app/README.md`, `app/DECISIONS.md` | backend-dev |
| `app/client/**` | frontend-dev |
| Client decisions | frontend-dev writes them to `app/client/DECISIONS.client.md`; merged into `app/DECISIONS.md` at integration |

Never edit files owned by someone else. If you need a change there, say so in your report.

## Folder layout
```
app/
  package.json          # workspaces ["server","client"]; root scripts delegate (see below)
  server/
    package.json  tsconfig.json  eslint.config.js  vitest.config.ts
    src/index.ts        # entry: reads PORT/DB_PATH, opens DB, listens
    src/app.ts          # createApp(db) -> express app (used by tests via supertest)
    src/db/...  src/routes/...  src/validation/...  src/repositories/...
    src/seed.ts         # npm run seed
    test/...            # vitest + supertest
  client/
    package.json  tsconfig.json  vite.config.ts  eslint.config.js  index.html
    src/main.tsx  src/App.tsx  src/api/  src/components/  src/pages/  src/hooks/  src/lib/
    src/**/*.test.tsx   # vitest + jsdom + Testing Library
```

## Scripts
Root (`app/package.json`):
| Script | Does |
|---|---|
| `build` | `npm run build -w server && npm run build -w client` |
| `start` | `npm run start -w server` → `node dist/index.js` (compiled server) serving `/api` and `../client/dist` |
| `dev` | runs server dev (tsx watch, PORT default 4000) and `vite` together (e.g. `concurrently`) |
| `test` | `npm test -w server && npm test -w client` (`vitest run`) |
| `test:coverage` | both workspaces `vitest run --coverage` with reporters incl. `json-summary`, `reportsDirectory: coverage` → `server/coverage/coverage-summary.json`, `client/coverage/coverage-summary.json` |
| `typecheck` | `tsc --noEmit` in both |
| `lint` | eslint in both |
| `seed` | `npm run seed -w server` |

Each workspace has the same script names (`build`, `test`, `test:coverage`, `typecheck`, `lint`).

## Runtime
- Server: Express 5, `node:sqlite` `DatabaseSync`, compiled with `tsc` to `server/dist/`.
  `DB_PATH` default `./data/ledgerly.db` resolved relative to `server/` (not the cwd); parent dir
  created if missing; schema created if missing; never auto-seed. `PRAGMA foreign_keys = ON`.
- The production server serves static files from `client/dist` (resolved relative to the server
  package, not the cwd) and returns `client/dist/index.html` for unknown non-`/api` GET paths.
  Unknown `/api/*` → 404 JSON error format.
- Client dev server: Vite proxies `/api` to `http://localhost:${API_PORT ?? 4000}`.
- Client calls relative URLs (`/api/...`) only. No external network calls (no CDN fonts).

## API
Exactly spec §4 (paths, shapes, status codes, error format). The client keeps its own TS types in
`client/src/api/types.ts` mirroring spec §3/§4. Money is always integer cents on the wire.

## Ports for verification (stop what you start)
| Who | Ports |
|---|---|
| backend-dev | 4110–4119 |
| frontend-dev | 4120–4129 |
| qa-engineer | 4130–4139 |
| orchestrator | 4150–4159 |
Always use a temp `DB_PATH` (e.g. under the OS temp dir) when starting a server for checks.

## Dependencies (installed once at scaffold time)
Only one npm install should run in `app/` at a time. Avoid adding deps; if you must, run
`npm install <pkg> -w <workspace>` from `app/` and retry if npm reports a lock/EBUSY error.

## Tools
`node tools/screenshot.mjs <url> <out.png> [--mobile]` (run from the repo root) for screenshots.
Put screenshots under `runs/poc-a/run-2/screenshots/`.
