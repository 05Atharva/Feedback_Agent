import { resolveDbPath } from '../config.js';
import { openDatabase } from '../db.js';
import { seedDatabase } from '../seed.js';

const reset = process.argv.includes('--reset') || process.env.SEED_RESET === '1';
const dbPath = resolveDbPath();
const db = openDatabase(dbPath);
const result = seedDatabase(db, { reset });
db.close();

if (result.seeded) {
  console.log(
    `Seeded ${result.categories} categories, ${result.transactions} transactions and ${result.budgets} budgets into ${dbPath}`,
  );
} else {
  console.log(
    `Database ${dbPath} already contains data; nothing seeded. Re-run with SEED_RESET=1 to replace it.`,
  );
}
