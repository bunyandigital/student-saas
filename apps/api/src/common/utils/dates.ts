/**
 * Central date/time utility (Architecture doc section 3 & 12):
 * every timestamp is stored in UTC, every business rule is evaluated in Africa/Cairo.
 * Nothing else in the codebase is allowed to do raw date math.
 */
export const DEFAULT_TIMEZONE = 'Africa/Cairo';

export interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let cached = formatterCache.get(timeZone);
  if (!cached) {
    cached = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(timeZone, cached);
  }
  return cached;
}

export function localParts(date: Date, timeZone: string = DEFAULT_TIMEZONE): LocalParts {
  const parts = formatter(timeZone).formatToParts(date);
  const pick = (type: string) => Number.parseInt(parts.find((part) => part.type === type)?.value ?? '0', 10);
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: pick('hour') % 24,
    minute: pick('minute'),
    second: pick('second'),
  };
}

export function tzOffsetMinutes(date: Date, timeZone: string = DEFAULT_TIMEZONE): number {
  const p = localParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return (asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000;
}

/** A civil date: UTC midnight that carries the local calendar day. */
export function civilDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

export function toCivil(date: Date, timeZone: string = DEFAULT_TIMEZONE): Date {
  const p = localParts(date, timeZone);
  return civilDate(p.year, p.month, p.day);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function addMonths(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const target = new Date(Date.UTC(year, month + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target;
}

/** UTC instant at which the given local calendar day starts. */
export function startOfLocalDay(date: Date, timeZone: string = DEFAULT_TIMEZONE): Date {
  const civil = toCivil(date, timeZone);
  return civilToInstant(civil, timeZone);
}

export function endOfLocalDay(date: Date, timeZone: string = DEFAULT_TIMEZONE): Date {
  return new Date(startOfLocalDay(date, timeZone).getTime() + 24 * 60 * 60 * 1000 - 1);
}

export function startOfLocalMonth(date: Date, timeZone: string = DEFAULT_TIMEZONE): Date {
  const p = localParts(date, timeZone);
  return civilToInstant(civilDate(p.year, p.month, 1), timeZone);
}

export function startOfNextLocalMonth(date: Date, timeZone: string = DEFAULT_TIMEZONE): Date {
  const p = localParts(date, timeZone);
  const next = addMonths(civilDate(p.year, p.month, 1), 1);
  return civilToInstant(next, timeZone);
}

export function civilToInstant(civil: Date, timeZone: string = DEFAULT_TIMEZONE): Date {
  const asIfUtc = civil.getTime();
  const firstGuess = new Date(asIfUtc - tzOffsetMinutes(new Date(asIfUtc), timeZone) * 60000);
  const refined = new Date(asIfUtc - tzOffsetMinutes(firstGuess, timeZone) * 60000);
  return refined;
}

export function daysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
}

/** Local weekday name, e.g. SUNDAY — used by class-group session days. */
export function localWeekdayName(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  const names = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  return names[toCivil(date, timeZone).getUTCDay()];
}

export function toIsoDate(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  const civil = toCivil(date, timeZone);
  return civil.toISOString().slice(0, 10);
}

export function parseIsoDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

export function formatLocal(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  const p = localParts(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`;
}
