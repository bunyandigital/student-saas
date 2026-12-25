import {
  addDays,
  addMonths,
  civilDate,
  civilToInstant,
  formatLocal,
  localParts,
  localWeekdayName,
  parseIsoDate,
  startOfLocalDay,
  startOfLocalMonth,
  startOfNextLocalMonth,
  toCivil,
  toIsoDate,
  tzOffsetMinutes,
} from './dates';

describe('dates utility (Africa/Cairo)', () => {
  it('converts an instant to the local calendar day', () => {
    const instant = new Date('2026-12-25T21:30:00.000Z');
    expect(toIsoDate(instant)).toBe('2026-12-25');
    const lateNight = new Date('2026-12-25T22:30:00.000Z');
    expect(toIsoDate(lateNight)).toBe('2026-12-26');
  });

  it('returns the start of the local day as a UTC instant', () => {
    const instant = new Date('2026-12-25T12:00:00.000Z');
    const start = startOfLocalDay(instant);
    expect(start.getTime()).toBeLessThanOrEqual(instant.getTime());
    expect(toIsoDate(start)).toBe('2026-12-25');
    const dayMs = 24 * 60 * 60 * 1000;
    expect(instant.getTime() - start.getTime()).toBeLessThan(dayMs);
  });

  it('computes local month boundaries', () => {
    const instant = new Date('2026-12-15T10:00:00.000Z');
    expect(toIsoDate(startOfLocalMonth(instant))).toBe('2026-12-01');
    expect(toIsoDate(startOfNextLocalMonth(instant))).toBe('2027-01-01');
    expect(toIsoDate(startOfLocalMonth(new Date('2026-02-28T20:00:00.000Z')))).toBe('2026-02-01');
  });

  it('clamps month arithmetic on short months', () => {
    expect(toIsoDate(addMonths(civilDate(2026, 1, 31), 1))).toBe('2026-02-28');
    expect(toIsoDate(addMonths(civilDate(2028, 1, 31), 1))).toBe('2028-02-29');
    expect(toIsoDate(addMonths(civilDate(2026, 3, 31), 1))).toBe('2026-04-30');
    expect(toIsoDate(addMonths(civilDate(2026, 12, 15), 1))).toBe('2027-01-15');
  });

  it('adds days across year boundaries', () => {
    expect(toIsoDate(addDays(civilDate(2026, 12, 31), 1))).toBe('2027-01-01');
    expect(toIsoDate(addDays(civilDate(2027, 1, 1), -1))).toBe('2026-12-31');
  });

  it('round trips ISO date strings', () => {
    expect(toIsoDate(parseIsoDate('2026-12-25'))).toBe('2026-12-25');
    expect(parseIsoDate('2026-12-25').toISOString()).toBe('2026-12-25T00:00:00.000Z');
  });

  it('reports the local weekday, not the UTC one', () => {
    expect(localWeekdayName(new Date('2026-12-25T10:00:00.000Z'))).toBe('FRIDAY');
    expect(localWeekdayName(new Date('2026-12-25T23:00:00.000Z'))).toBe('SATURDAY');
    expect(localWeekdayName(parseIsoDate('2026-12-26'))).toBe('SATURDAY');
  });

  it('keeps civilToInstant consistent with the timezone offset', () => {
    const civil = civilDate(2026, 7, 1);
    const instant = civilToInstant(civil);
    const offset = tzOffsetMinutes(instant);
    expect(offset).toBeGreaterThanOrEqual(120);
    expect(offset).toBeLessThanOrEqual(180);
    const parts = localParts(instant);
    expect(parts.year).toBe(2026);
    expect(parts.month).toBe(7);
    expect(parts.day).toBe(1);
    expect(parts.hour).toBe(0);
  });

  it('formats a readable local timestamp', () => {
    expect(formatLocal(new Date('2026-12-25T21:30:00.000Z'))).toBe('2026-12-25 23:30');
  });
});
