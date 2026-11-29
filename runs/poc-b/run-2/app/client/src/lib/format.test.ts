import { describe, expect, it } from 'vitest';
import { centsToInput, currentMonth, formatCents, formatDate, isValidDate, monthLabel, parseAmount, shiftMonth, todayISO } from './format';

describe('formatCents', () => {
  it('formats en-US USD', () => {
    expect(formatCents(123450)).toBe('$1,234.50');
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(5)).toBe('$0.05');
    expect(formatCents(-1250)).toBe('-$12.50');
  });
});

describe('parseAmount', () => {
  it.each<[string, number]>([
    ['12.50', 1250],
    ['12.5', 1250],
    ['12', 1200],
    ['.5', 50],
    ['1,234.50', 123450],
    ['$9.99', 999],
    ['  0.01 ', 1],
    ['1000000', 100000000],
  ])('parses %s', (input, cents) => {
    expect(parseAmount(input)).toEqual({ ok: true, cents });
  });

  it('avoids float rounding errors', () => {
    expect(parseAmount('19.99')).toEqual({ ok: true, cents: 1999 });
    expect(parseAmount('0.29')).toEqual({ ok: true, cents: 29 });
  });

  it.each<[string, string]>([
    ['', 'required'],
    ['abc', 'valid'],
    ['.', 'valid'],
    ['-5', 'valid'],
    ['1.234', 'decimal'],
    ['0', 'greater'],
    ['0.00', 'greater'],
    ['1000000.01', 'exceed'],
  ])('rejects %j', (input, fragment) => {
    const r = parseAmount(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.toLowerCase()).toContain(fragment);
  });
});

describe('dates and months', () => {
  it('shifts months across year boundaries', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2025-12', 1)).toBe('2026-01');
    expect(shiftMonth('2026-03', 0)).toBe('2026-03');
  });
  it('labels months and dates', () => {
    expect(monthLabel('2026-03')).toBe('March 2026');
    expect(monthLabel('2026-03', true)).toBe('Mar');
    expect(monthLabel('bad')).toBe('bad');
    expect(formatDate('2026-03-05')).toBe('Mar 5, 2026');
    expect(formatDate('nope')).toBe('nope');
  });
  it('validates calendar dates', () => {
    expect(isValidDate('2026-02-28')).toBe(true);
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('2026-2-3')).toBe(false);
  });
  it('builds today and current month', () => {
    const d = new Date(2026, 6, 4);
    expect(todayISO(d)).toBe('2026-07-04');
    expect(currentMonth(d)).toBe('2026-07');
    expect(centsToInput(123450)).toBe('1234.50');
  });
});
