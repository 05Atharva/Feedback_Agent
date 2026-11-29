import { currentMonth, formatDate, isValidDate, isValidMonth, monthLabel, shiftMonth, shortMonthLabel, todayISO } from './dates';

describe('dates', () => {
  it('formats today and current month', () => {
    const d = new Date(2026, 2, 7);
    expect(todayISO(d)).toBe('2026-03-07');
    expect(currentMonth(d)).toBe('2026-03');
  });
  it('validates dates and months', () => {
    expect(isValidDate('2024-02-29')).toBe(true);
    expect(isValidDate('2025-02-29')).toBe(false);
    expect(isValidDate('2025-13-01')).toBe(false);
    expect(isValidDate('nope')).toBe(false);
    expect(isValidMonth('2025-12')).toBe(true);
    expect(isValidMonth('2025-00')).toBe(false);
  });
  it('shifts months across years', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2025-12', 1)).toBe('2026-01');
    expect(shiftMonth('2026-03', -5)).toBe('2025-10');
  });
  it('labels', () => {
    expect(monthLabel('2026-03')).toBe('March 2026');
    expect(shortMonthLabel('2026-03')).toBe('Mar');
    expect(formatDate('2026-03-07')).toBe('Mar 7, 2026');
  });
});
