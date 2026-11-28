import { createApp } from './app.js';
import { resolveDbPath, resolvePort } from './config.js';
import { openDatabase } from './db.js';

const port = resolvePort();
const dbPath = resolveDbPath();
const db = openDatabase(dbPath);
const app = createApp(db);

const server = app.listen(port, () => {
  console.log(`Ledgerly listening on http://localhost:${port} (database: ${dbPath})`);
});

function shutdown(): void {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
