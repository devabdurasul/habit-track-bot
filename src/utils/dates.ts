/**
 * Date helpers. A "day" is a calendar day in a group's timezone,
 * represented as UTC midnight (which is what Prisma stores in a DATE column).
 */

export const DEFAULT_TIMEZONE = process.env.DEFAULT_TIMEZONE || 'Asia/Dushanbe';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar date of `at` in a timezone */
export function dateInTz(at: Date = new Date(), timezone: string = DEFAULT_TIMEZONE): Date {
  // en-CA formats as YYYY-MM-DD, which Date parses as UTC midnight
  return new Date(new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(at));
}

export function getTodayDate(timezone: string = DEFAULT_TIMEZONE): Date {
  return dateInTz(new Date(), timezone);
}

/** Hour of the day (0-23) in a timezone */
export function hourInTz(timezone: string, at: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' }).format(at));
}

export function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

/** 2026-01-31 */
export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** 31.01.2026 (dates are stored as UTC midnight) */
export function formatDate(date: Date): string {
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
}
