import { currentMonth, formatDate, formatMonth, isValidDate, shiftMonth, todayISO } from './dates';

describe('dates', () => {
  it('uses the local calendar for today and the current month', () => {
    const d = new Date(2026, 2, 5, 23, 30);
    expect(todayISO(d)).toBe('2026-03-05');
    expect(currentMonth(d)).toBe('2026-03');
  });

  it('shifts months across year boundaries', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2025-12', 1)).toBe('2026-01');
    expect(shiftMonth('2026-03', -5)).toBe('2025-10');
  });

  it('validates calendar dates', () => {
    expect(isValidDate('2024-02-29')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('2026-3-1')).toBe(false);
  });

  it('formats without timezone shifts', () => {
    expect(formatDate('2026-03-05')).toBe('Mar 5, 2026');
    expect(formatMonth('2026-03')).toBe('Mar');
    expect(formatMonth('2026-03', { withYear: true, long: true })).toBe('March 2026');
  });
});
