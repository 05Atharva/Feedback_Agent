import { centsToInput, formatCents, parseAmount } from './money';

describe('formatCents', () => {
  it('formats en-US USD', () => {
    expect(formatCents(123450)).toBe('$1,234.50');
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(5)).toBe('$0.05');
    expect(formatCents(-2500)).toBe('-$25.00');
  });
});

describe('parseAmount', () => {
  it('parses decimals to cents', () => {
    expect(parseAmount('12.50')).toEqual({ ok: true, cents: 1250 });
    expect(parseAmount('12.5')).toEqual({ ok: true, cents: 1250 });
    expect(parseAmount('12')).toEqual({ ok: true, cents: 1200 });
    expect(parseAmount('.99')).toEqual({ ok: true, cents: 99 });
    expect(parseAmount(' $1,234.56 ')).toEqual({ ok: true, cents: 123456 });
    expect(parseAmount('0.29')).toEqual({ ok: true, cents: 29 });
    expect(parseAmount('1000000')).toEqual({ ok: true, cents: 100000000 });
  });
  it('rejects invalid input', () => {
    for (const bad of ['', 'abc', '1.234', '-5', '0', '0.00', '1e3', '1.2.3', '1000000.01']) {
      expect(parseAmount(bad).ok).toBe(false);
    }
  });
  it('explains why', () => {
    expect(parseAmount('')).toMatchObject({ error: 'Amount is required' });
    expect(parseAmount('1.234')).toMatchObject({ error: 'Use at most 2 decimal places' });
    expect(parseAmount('0')).toMatchObject({ error: 'Amount must be greater than 0' });
  });
});

describe('centsToInput', () => {
  it('renders an editable decimal', () => {
    expect(centsToInput(1250)).toBe('12.50');
  });
});
