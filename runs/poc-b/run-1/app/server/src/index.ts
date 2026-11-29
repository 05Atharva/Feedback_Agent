import { createApp } from './app.js';
import { resolveDbPath, resolvePort } from './config.js';
import { openDatabase } from './db.js';

const dbPath = resolveDbPath();
const port = resolvePort();
const db = openDatabase(dbPath);
const app = createApp({ db });

const server = app.listen(port, () => {
  console.log(`Ledgerly listening on http://localhost:${port} (db: ${dbPath})`);
});

function shutdown(): void {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
