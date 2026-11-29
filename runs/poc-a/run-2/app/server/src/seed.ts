import { openDatabase, resolveDbPath } from './db/connection.js';
import { clearData, hasData, seedDatabase } from './seedData.js';

// Usage: npm run seed            (skips when the database already has data)
//        npm run seed -- --reset (clears all data first, then seeds)
const reset = process.argv.includes('--reset');
const dbPath = resolveDbPath(process.env.DB_PATH);
const db = openDatabase(dbPath);

if (hasData(db) && !reset) {
  console.log(`Database at ${dbPath} already contains data; nothing seeded. Use --reset to replace it.`);
} else {
  if (reset) clearData(db);
  const summary = seedDatabase(db);
  console.log(
    `Seeded ${summary.categories} categories, ${summary.transactions} transactions, ${summary.budgets} budgets into ${dbPath}`,
  );
}
db.close();
