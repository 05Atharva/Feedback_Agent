export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  color TEXT NOT NULL CHECK (
    length(color) = 7 AND color GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]'
  ),
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_type_name ON categories (type, lower(name));

CREATE TRIGGER IF NOT EXISTS trg_categories_type_immutable
BEFORE UPDATE OF type ON categories
WHEN NEW.type <> OLD.type
BEGIN
  SELECT RAISE(ABORT, 'category type is immutable');
END;

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  amountCents INTEGER NOT NULL CHECK (amountCents BETWEEN 1 AND 100000000),
  categoryId INTEGER NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  date TEXT NOT NULL CHECK (
    date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'
  ),
  description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 120),
  notes TEXT CHECK (notes IS NULL OR length(notes) <= 500),
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions (date);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions (categoryId);

CREATE TABLE IF NOT EXISTS budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  categoryId INTEGER NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  month TEXT NOT NULL CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  limitCents INTEGER NOT NULL CHECK (limitCents BETWEEN 1 AND 100000000),
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  UNIQUE (categoryId, month)
);
`;
