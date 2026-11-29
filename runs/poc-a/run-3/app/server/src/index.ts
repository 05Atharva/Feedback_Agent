import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDatabase } from './db/connection.js';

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
