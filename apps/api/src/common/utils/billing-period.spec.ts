import { computeBillingPeriod, computeTrialEnd, formatPeriodLabel } from './billing-period';
import { civilToInstant, civilDate, toIsoDate } from './dates';

const at = (iso: string) => new Date(iso);

describe('billing period (monthly anniversary)', () => {
  it('uses the first period at signup', () => {
    const created = at('2026-12-25T09:00:00.000Z');
    const period = computeBillingPeriod(created, at('2026-12-28T09:00:00.000Z'));
    expect(toIsoDate(period.periodStart)).toBe('2026-12-25');
    expect(toIsoDate(period.periodEnd)).toBe('2027-01-25');
    expect(period.isFirstPeriod).toBe(true);
  });

  it('moves to the next period on the anniversary', () => {
    const created = at('2026-12-25T09:00:00.000Z');
    const period = computeBillingPeriod(created, at('2027-01-25T09:30:00.000Z'));
    expect(toIsoDate(period.periodStart)).toBe('2027-01-25');
    expect(period.isFirstPeriod).toBe(false);
  });

  it('clamps a 31st anniversary in short months without drifting', () => {
    const created = at('2026-01-31T08:00:00.000Z');
    const february = computeBillingPeriod(created, at('2026-02-15T08:00:00.000Z'));
    expect(toIsoDate(february.periodStart)).toBe('2026-01-31');

    const afterFebruary = computeBillingPeriod(created, at('2026-03-01T08:00:00.000Z'));
    expect(toIsoDate(afterFebruary.periodStart)).toBe('2026-02-28');

    const march = computeBillingPeriod(created, at('2026-03-31T08:00:00.000Z'));
    expect(toIsoDate(march.periodStart)).toBe('2026-03-31');
  });

  it('handles a leap day anniversary', () => {
    const created = at('2028-02-29T08:00:00.000Z');
    const period = computeBillingPeriod(created, at('2029-03-05T08:00:00.000Z'));
    expect(toIsoDate(period.periodStart)).toBe('2029-02-28');
  });

  it('crosses the year boundary correctly', () => {
    const created = at('2025-12-15T10:00:00.000Z');
    const period = computeBillingPeriod(created, at('2026-01-10T10:00:00.000Z'));
    expect(toIsoDate(period.periodStart)).toBe('2025-12-15');
    expect(toIsoDate(period.periodEnd)).toBe('2026-01-15');
    expect(period.isFirstPeriod).toBe(true);
  });

  it('treats the creation instant itself as the first period', () => {
    const created = at('2026-12-25T09:00:00.000Z');
    const period = computeBillingPeriod(created, created);
    expect(period.isFirstPeriod).toBe(true);
    expect(toIsoDate(period.periodStart)).toBe('2026-12-25');
  });

  it('computes the trial end as signup + 7 days', () => {
    const created = at('2026-12-25T09:00:00.000Z');
    expect(toIsoDate(computeTrialEnd(created, 7))).toBe('2027-01-01');
  });

  it('labels a period with its local month', () => {
    const start = civilToInstant(civilDate(2026, 12, 25));
    expect(formatPeriodLabel(start)).toBe('2026-12');
  });
});
