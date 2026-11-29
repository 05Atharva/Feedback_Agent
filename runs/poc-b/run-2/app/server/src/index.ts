import { createApp } from './app';
import { openDatabase, resolveDbPath } from './db';

const port = Number(process.env.PORT) || 4000;
const dbPath = resolveDbPath();
const db = openDatabase(dbPath);
const app = createApp(db);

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
