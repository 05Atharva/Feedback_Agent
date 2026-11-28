import { centsToDecimal, formatCents, parseAmount } from './money';

describe('formatCents', () => {
  it('formats en-US USD with grouping and two decimals', () => {
    expect(formatCents(123450)).toBe('$1,234.50');
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(5)).toBe('$0.05');
    expect(formatCents(100000000)).toBe('$1,000,000.00');
  });

  it('shows negatives with a leading minus', () => {
    expect(formatCents(-2500)).toBe('-$25.00');
  });
});

describe('centsToDecimal', () => {
  it('produces a two-place decimal string', () => {
    expect(centsToDecimal(1250)).toBe('12.50');
    expect(centsToDecimal(7)).toBe('0.07');
    expect(centsToDecimal(100)).toBe('1.00');
  });
});

describe('parseAmount', () => {
  it.each([
    ['12.50', 1250],
    ['12.5', 1250],
    ['12', 1200],
    ['0.01', 1],
    ['.5', 50],
    ['$1,234.50', 123450],
    ['  7.00 ', 700],
    ['1000000', 100000000],
  ])('parses %s to %i cents', (input, cents) => {
    expect(parseAmount(input)).toEqual({ ok: true, cents });
  });

  it('avoids floating point errors that plague * 100', () => {
    expect(parseAmount('19.99')).toEqual({ ok: true, cents: 1999 });
    expect(parseAmount('1.15')).toEqual({ ok: true, cents: 115 });
    expect(parseAmount('0.29')).toEqual({ ok: true, cents: 29 });
  });

  it.each([
    ['', 'Amount is required'],
    ['abc', 'Enter amount as a number, like 12.50'],
    ['1.234', 'Amount can have at most 2 decimal places'],
    ['0', 'Amount must be greater than 0'],
    ['0.00', 'Amount must be greater than 0'],
    ['-5', 'Enter amount as a number, like 12.50'],
    ['1000000.01', "Amount can't exceed $1,000,000.00"],
    ['12,34', 'Enter amount as a number, like 12.50'],
    ['.', 'Enter amount as a number, like 12.50'],
  ])('rejects %j', (input, error) => {
    expect(parseAmount(input)).toEqual({ ok: false, error });
  });

  it('uses the supplied label in messages', () => {
    expect(parseAmount('', 'Limit')).toEqual({ ok: false, error: 'Limit is required' });
  });
});
