import { centsToInput, formatCents, parseAmountToCents } from './money';

describe('parseAmountToCents', () => {
  it.each([
    ['12.50', 1250],
    ['12.5', 1250],
    ['12', 1200],
    ['0.01', 1],
    ['.5', 50],
    ['  7.25 ', 725],
    ['1,234.56', 123456],
    ['$3', 300],
    ['1000000', 100000000],
  ])('parses %s to %d cents', (input, cents) => {
    expect(parseAmountToCents(input)).toEqual({ ok: true, cents });
  });

  it('avoids floating point drift', () => {
    // 19.99 * 100 === 1998.9999999999998 with floats
    expect(parseAmountToCents('19.99')).toEqual({ ok: true, cents: 1999 });
    expect(parseAmountToCents('1.15')).toEqual({ ok: true, cents: 115 });
  });

  it.each([
    ['', 'required'],
    ['abc', 'valid'],
    ['1.234', 'decimal'],
    ['-5', 'valid'],
    ['1e3', 'valid'],
    ['0', 'greater'],
    ['0.00', 'greater'],
    ['1000000.01', 'at most'],
    ['99999999999', 'large'],
  ])('rejects %j', (input, fragment) => {
    const r = parseAmountToCents(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message.toLowerCase()).toContain(fragment);
  });
});

describe('formatCents / centsToInput', () => {
  it('formats en-US USD', () => {
    expect(formatCents(123450)).toBe('$1,234.50');
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(5)).toBe('$0.05');
    expect(formatCents(-2500)).toBe('-$25.00');
  });

  it('round-trips through the editable representation', () => {
    expect(centsToInput(1250)).toBe('12.50');
    expect(centsToInput(5)).toBe('0.05');
    expect(centsToInput(100000000)).toBe('1000000.00');
    expect(parseAmountToCents(centsToInput(98765))).toEqual({ ok: true, cents: 98765 });
  });
});
