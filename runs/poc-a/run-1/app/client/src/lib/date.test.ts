import { currentMonth, formatDate, isValidDate, isValidMonth, lastDayOfMonth, monthLabel, todayString } from './date';

describe('date helpers', () => {
  it('uses local time for today and current month', () => {
    const d = new Date(2026, 2, 5, 23, 30);
    expect(todayString(d)).toBe('2026-03-05');
    expect(currentMonth(d)).toBe('2026-03');
  });

  it('validates calendar dates and months', () => {
    expect(isValidDate('2024-02-29')).toBe(true);
    expect(isValidDate('2025-02-29')).toBe(false);
    expect(isValidDate('2025-13-01')).toBe(false);
    expect(isValidDate('nope')).toBe(false);
    expect(isValidMonth('2026-12')).toBe(true);
    expect(isValidMonth('2026-13')).toBe(false);
  });

  it('formats without timezone shifts', () => {
    expect(formatDate('2026-03-05')).toBe('Mar 5, 2026');
    expect(formatDate('bad')).toBe('bad');
    expect(monthLabel('2026-03')).toBe('March 2026');
    expect(monthLabel('2026-03', 'short')).toBe('Mar');
    expect(monthLabel('x')).toBe('x');
  });

  it('finds the last day of a month', () => {
    expect(lastDayOfMonth('2026-02')).toBe('2026-02-28');
    expect(lastDayOfMonth('2024-02')).toBe('2024-02-29');
  });
});
