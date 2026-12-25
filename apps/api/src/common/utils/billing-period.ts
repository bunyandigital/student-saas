import { addDays, addMonths, civilToInstant, localParts, toCivil } from './dates';

export interface BillingPeriod {
  periodStart: Date;
  periodEnd: Date;
  isFirstPeriod: boolean;
}

/**
 * Tenant billing periods are monthly anniversaries of the tenant creation date
 * (PRD 5.3.b, business rule 5). Every period is computed from the original
 * creation date so 29-31 day months can never make the anniversary drift.
 */
export function computeBillingPeriod(createdAt: Date, now: Date, timeZone = 'Africa/Cairo'): BillingPeriod {
  const created = toCivil(createdAt, timeZone);
  const current = toCivil(now, timeZone);
  const monthsDiff =
    (current.getUTCFullYear() - created.getUTCFullYear()) * 12 + (current.getUTCMonth() - created.getUTCMonth());

  let index = Math.max(0, monthsDiff);
  if (addMonths(created, index).getTime() > current.getTime()) index -= 1;
  if (index < 0) index = 0;

  const periodStartCivil = addMonths(created, index);
  const periodEndCivil = addMonths(created, index + 1);

  const periodStart = civilToInstant(periodStartCivil, timeZone);
  return {
    periodStart,
    periodEnd: civilToInstant(periodEndCivil, timeZone),
    isFirstPeriod: index === 0,
  };
}

export function computeTrialEnd(createdAt: Date, trialDays: number): Date {
  return addDays(createdAt, trialDays);
}

export function formatPeriodLabel(periodStart: Date, timeZone = 'Africa/Cairo'): string {
  const p = localParts(periodStart, timeZone);
  return `${p.year}-${String(p.month).padStart(2, '0')}`;
}
