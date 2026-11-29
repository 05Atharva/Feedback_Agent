import { describe, expect, it } from 'vitest';
import { csvField, formatCents, toCsv } from '../src/csv.js';
import { loadConfig } from '../src/config.js';
import { AppError } from '../src/errors.js';
import { percentUsed } from '../src/repositories/budgets.js';
import {
  Issues,
  addMonths,
  checkCents,
  compareByName,
  daysInMonth,
  isValidDate,
  isValidMonth,
  parseId,
  requireObjectBody,
} from '../src/validation/common.js';
import { validateCategoryCreate, validateCategoryPatch } from '../src/validation/category.js';
import { validateTransactionCreate, validateTransactionListQuery, validateTransactionPatch } from '../src/validation/transaction.js';
import { validateMonthQuery, validateTrendQuery } from '../src/validation/summary.js';
import { validateBudgetCreate, validateBudgetPatch } from '../src/validation/budget.js';

function fieldsOf(fn: () => unknown): string[] {
  try {
    fn();
  } catch (err) {
    if (err instanceof AppError) return (err.details ?? []).map((d) => d.field);
    throw err;
  }
  return [];
}

describe('parseId', () => {
  it('accepts positive integers', () => {
    expect(parseId('1')).toBe(1);
    expect(parseId('42')).toBe(42);
  });
  it.each(['0', '-1', '1.5', 'abc', '', '01', '1e3', ' 1', '99999999999999999999'])('rejects %j', (raw) => {
    expect(parseId(raw)).toBeNull();
  });
  it('rejects undefined', () => {
    expect(parseId(undefined)).toBeNull();
  });
});

describe('date and month validation', () => {
  it.each(['2026-01-01', '2024-02-29', '2026-12-31', '2026-04-30'])('accepts date %s', (d) => {
    expect(isValidDate(d)).toBe(true);
  });
  it.each(['2026-02-30', '2025-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-1', '26-01-01', '2026-01-00', '', 20260101, null])(
    'rejects date %j',
    (d) => {
      expect(isValidDate(d)).toBe(false);
    },
  );
  it('handles century leap years', () => {
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
  });
  it.each(['2026-01', '2026-12'])('accepts month %s', (m) => expect(isValidMonth(m)).toBe(true));
  it.each(['2026-13', '2026-00', '2026-1', '2026-01-01', 'abc', '', 202601])('rejects month %j', (m) => {
    expect(isValidMonth(m)).toBe(false);
  });
  it('adds months across year boundaries', () => {
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-11', 3)).toBe('2027-02');
    expect(addMonths('2026-03', -23)).toBe('2024-04');
    expect(addMonths('2026-03', 0)).toBe('2026-03');
  });
});

describe('cents and body helpers', () => {
  it.each([1, 100000000, 1250])('accepts %d', (v) => {
    const issues = new Issues();
    expect(checkCents(v, 'x', issues)).toBe(v);
    expect(issues.hasAny).toBe(false);
  });
  it.each([0, -5, 100000001, 12.5, '100', null, NaN, Infinity, true, [], {}])('rejects %j', (v) => {
    const issues = new Issues();
    expect(checkCents(v, 'x', issues)).toBeUndefined();
    expect(issues.list[0]?.field).toBe('x');
  });
  it('requireObjectBody rejects non-objects', () => {
    expect(() => requireObjectBody([])).toThrow(AppError);
    expect(() => requireObjectBody(null)).toThrow(AppError);
    expect(() => requireObjectBody('x')).toThrow(AppError);
    expect(requireObjectBody({ a: 1 })).toEqual({ a: 1 });
  });
  it('Issues.throwIfAny raises a 400 with details', () => {
    const issues = new Issues();
    issues.add('a', 'bad');
    try {
      issues.throwIfAny();
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).status).toBe(400);
      expect((err as AppError).details).toEqual([{ field: 'a', message: 'bad' }]);
    }
  });
  it('compareByName is case-insensitive with id tiebreak', () => {
    const list = [
      { name: 'banana', id: 3 },
      { name: 'Apple', id: 2 },
      { name: 'apple', id: 1 },
    ].sort(compareByName);
    expect(list.map((x) => x.id)).toEqual([1, 2, 3]);
  });
});

describe('category validation', () => {
  it('trims name and lower-cases color', () => {
    expect(validateCategoryCreate({ name: '  Food ', type: 'expense', color: '#ABCDEF' })).toEqual({
      name: 'Food',
      type: 'expense',
      color: '#abcdef',
    });
  });
  it('reports every invalid field', () => {
    expect(fieldsOf(() => validateCategoryCreate({ name: '   ', type: 'x', color: 'red' })).sort()).toEqual(['color', 'name', 'type']);
    expect(fieldsOf(() => validateCategoryCreate({})).sort()).toEqual(['color', 'name', 'type']);
    expect(fieldsOf(() => validateCategoryCreate({ name: 'a'.repeat(41), type: 'expense', color: '#fff' }))).toEqual(['name', 'color']);
  });
  it('accepts a 40 char name', () => {
    expect(validateCategoryCreate({ name: 'a'.repeat(40), type: 'income', color: '#000000' }).name).toHaveLength(40);
  });
  it('patch allows same type, rejects different type', () => {
    expect(validateCategoryPatch({ type: 'expense', name: 'X' }, 'expense')).toEqual({ name: 'X' });
    expect(fieldsOf(() => validateCategoryPatch({ type: 'income' }, 'expense'))).toEqual(['type']);
    expect(validateCategoryPatch({}, 'expense')).toEqual({});
  });
});

describe('transaction validation', () => {
  const valid = { type: 'expense', amountCents: 100, categoryId: 1, date: '2026-01-31', description: ' Hi ' };
  it('defaults notes to null and trims description', () => {
    expect(validateTransactionCreate(valid)).toMatchObject({ description: 'Hi', notes: null });
  });
  it('accepts null notes and rejects long notes', () => {
    expect(validateTransactionCreate({ ...valid, notes: null }).notes).toBeNull();
    expect(fieldsOf(() => validateTransactionCreate({ ...valid, notes: 'x'.repeat(501) }))).toEqual(['notes']);
    expect(validateTransactionCreate({ ...valid, notes: 'x'.repeat(500) }).notes).toHaveLength(500);
  });
  it('rejects string/float amounts and string categoryId', () => {
    expect(fieldsOf(() => validateTransactionCreate({ ...valid, amountCents: '100' }))).toEqual(['amountCents']);
    expect(fieldsOf(() => validateTransactionCreate({ ...valid, amountCents: 10.5 }))).toEqual(['amountCents']);
    expect(fieldsOf(() => validateTransactionCreate({ ...valid, categoryId: '1' }))).toEqual(['categoryId']);
    expect(fieldsOf(() => validateTransactionCreate({ ...valid, date: '2026-02-30', description: '  ' })).sort()).toEqual(['date', 'description']);
  });
  it('patch validates provided fields only and rejects null for required ones', () => {
    expect(validateTransactionPatch({})).toEqual({});
    expect(validateTransactionPatch({ notes: null })).toEqual({ notes: null });
    expect(fieldsOf(() => validateTransactionPatch({ description: null }))).toEqual(['description']);
    expect(fieldsOf(() => validateTransactionPatch({ amountCents: 0, date: 'x' })).sort()).toEqual(['amountCents', 'date']);
  });
  it('list query applies defaults and validates', () => {
    expect(validateTransactionListQuery({})).toEqual({ sort: '-date', page: 1, pageSize: 20 });
    expect(validateTransactionListQuery({ page: '2', pageSize: '100', sort: 'amount', type: 'income' })).toMatchObject({
      page: 2,
      pageSize: 100,
      sort: 'amount',
      type: 'income',
    });
    expect(fieldsOf(() => validateTransactionListQuery({ pageSize: '0' }))).toEqual(['pageSize']);
    expect(fieldsOf(() => validateTransactionListQuery({ pageSize: '101' }))).toEqual(['pageSize']);
    expect(fieldsOf(() => validateTransactionListQuery({ page: '0' }))).toEqual(['page']);
    expect(fieldsOf(() => validateTransactionListQuery({ sort: 'bogus' }))).toEqual(['sort']);
    expect(fieldsOf(() => validateTransactionListQuery({ from: '2026-03-02', to: '2026-03-01' }))).toEqual(['from']);
    expect(fieldsOf(() => validateTransactionListQuery({ minAmount: '5', maxAmount: '1' }))).toEqual(['minAmount']);
    expect(fieldsOf(() => validateTransactionListQuery({ type: ['a', 'b'] }))).toEqual(['type']);
    expect(fieldsOf(() => validateTransactionListQuery({ categoryId: '1.5', minAmount: '-1' })).sort()).toEqual(['categoryId', 'minAmount']);
  });
});

describe('budget and summary validation', () => {
  it('validates budgets', () => {
    expect(validateBudgetCreate({ categoryId: 1, month: '2026-03', limitCents: 500 })).toEqual({ categoryId: 1, month: '2026-03', limitCents: 500 });
    expect(fieldsOf(() => validateBudgetCreate({})).sort()).toEqual(['categoryId', 'limitCents', 'month']);
    expect(fieldsOf(() => validateBudgetCreate({ categoryId: 1, month: '2026-13', limitCents: 1.5 })).sort()).toEqual(['limitCents', 'month']);
    expect(validateBudgetPatch({ limitCents: 5 })).toEqual({ limitCents: 5 });
    expect(fieldsOf(() => validateBudgetPatch({}))).toEqual(['limitCents']);
  });
  it('validates month and trend queries', () => {
    expect(validateMonthQuery({ month: '2026-03' })).toBe('2026-03');
    expect(fieldsOf(() => validateMonthQuery({}))).toEqual(['month']);
    expect(fieldsOf(() => validateMonthQuery({ month: '' }))).toEqual(['month']);
    expect(fieldsOf(() => validateMonthQuery({ month: '2026-13' }))).toEqual(['month']);
    expect(validateTrendQuery({ end: '2026-03' })).toEqual({ end: '2026-03', months: 6 });
    expect(validateTrendQuery({ end: '2026-03', months: '24' }).months).toBe(24);
    expect(fieldsOf(() => validateTrendQuery({ end: '2026-03', months: '25' }))).toEqual(['months']);
    expect(fieldsOf(() => validateTrendQuery({ end: '2026-03', months: '0' }))).toEqual(['months']);
    expect(fieldsOf(() => validateTrendQuery({ months: 'x' })).sort()).toEqual(['end', 'months']);
  });
});

describe('csv helpers', () => {
  it('quotes fields with commas, quotes and newlines', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('l1\nl2')).toBe('"l1\nl2"');
    expect(csvField('l1\r\nl2')).toBe('"l1\r\nl2"');
    expect(csvField('')).toBe('');
  });
  it('formats cents with two decimals', () => {
    expect(formatCents(1250)).toBe('12.50');
    expect(formatCents(5)).toBe('0.05');
    expect(formatCents(100000000)).toBe('1000000.00');
    expect(formatCents(100)).toBe('1.00');
  });
  it('builds a csv document', () => {
    expect(toCsv(['a', 'b'], [['1', 'x,y']])).toBe('a,b\r\n1,"x,y"');
  });
});

describe('percentUsed', () => {
  it('rounds to one decimal', () => {
    expect(percentUsed(60000, 80000)).toBe(75);
    expect(percentUsed(1, 3)).toBe(33.3);
    expect(percentUsed(2, 3)).toBe(66.7);
    expect(percentUsed(0, 100)).toBe(0);
    expect(percentUsed(150, 100)).toBe(150);
    expect(percentUsed(1, 8)).toBe(12.5);
  });
});

describe('loadConfig', () => {
  it('uses defaults', () => {
    const c = loadConfig({});
    expect(c.port).toBe(4000);
    expect(c.dbPath.replace(/\\/g, '/')).toMatch(/server\/data\/ledgerly\.db$/);
    expect(c.clientDist.replace(/\\/g, '/')).toMatch(/client\/dist$/);
  });
  it('reads PORT, DB_PATH and CLIENT_DIST', () => {
    const c = loadConfig({ PORT: '4123', DB_PATH: ':memory:', CLIENT_DIST: '/tmp/x' });
    expect(c.port).toBe(4123);
    expect(c.dbPath).toBe(':memory:');
    expect(c.clientDist.replace(/\\/g, '/')).toMatch(/\/tmp\/x$/);
  });
  it('rejects an invalid PORT', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ PORT: '70000' })).toThrow(/PORT/);
  });
});
