import { describe, expect, it } from 'vitest';
import { centsToInput, formatCents, parseAmountToCents } from './money';
import { formatDate, isValidDate, isValidMonth, longMonth, shortMonth } from './dates';

describe('parseAmountToCents', () => {
  it.each([
    ['12.50', 1250],
    ['12.5', 1250],
    ['12', 1200],
    ['0.01', 1],
    ['.5', 50],
    ['$1,234.50', 123450],
    [' 7.05 ', 705],
    ['1000000', 100000000],
    ['0.29', 29],
    ['19.99', 1999],
  ])('parses %s as %d cents', (input, cents) => {
    expect(parseAmountToCents(input)).toBe(cents);
  });

  it.each(['', 'abc', '12.345', '-5', '1,23', '1e3', '12.', '1.2.3'])('rejects %j', (input) => {
    expect(parseAmountToCents(input)).toBeNull();
  });
});

describe('formatCents', () => {
  it('formats en-US USD', () => {
    expect(formatCents(123450)).toBe('$1,234.50');
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(5)).toBe('$0.05');
  });
  it('formats negatives with a leading minus', () => {
    expect(formatCents(-376550)).toBe('-$3,765.50');
  });
});

describe('centsToInput', () => {
  it('produces an editable decimal string', () => {
    expect(centsToInput(1250)).toBe('12.50');
    expect(centsToInput(5)).toBe('0.05');
  });
});

describe('dates', () => {
  it('validates calendar dates and months', () => {
    expect(isValidDate('2026-02-28')).toBe(true);
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('2026-2-3')).toBe(false);
    expect(isValidMonth('2026-12')).toBe(true);
    expect(isValidMonth('2026-13')).toBe(false);
  });
  it('formats labels', () => {
    expect(shortMonth('2026-03')).toBe('Mar');
    expect(longMonth('2026-03')).toBe('March 2026');
    expect(formatDate('2026-03-07')).toBe('Mar 7, 2026');
  });
});
