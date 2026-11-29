import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { openDatabase } from './db.ts';

const config = loadConfig();
const db = openDatabase(config.dbPath);
const app = createApp(db, { clientDist: config.clientDist });

const server = app.listen(config.port, () => {
  console.log(`Ledgerly listening on http://localhost:${config.port} (db: ${config.dbPath})`);
});

function shutdown(): void {
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
