import { resolveDbPath } from './config.js';
import { openDatabase } from './db.js';
import { seedDatabase } from './seedData.js';

const dbPath = resolveDbPath();
const db = openDatabase(dbPath);
const result = seedDatabase(db);
db.close();

console.log(
  `Seeded ${dbPath}: ${result.categories} categories, ${result.transactions} transactions, ${result.budgets} budgets (existing data was replaced).`,
);
