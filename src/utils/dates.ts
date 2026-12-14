/**
 * Date helpers. A "day" is a calendar day in the bot's timezone,
 * represented as UTC midnight (which is what Prisma stores in a DATE column).
 */

const TIMEZONE = process.env.DEFAULT_TIMEZONE || 'Asia/Dushanbe';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar date of `at` in the bot's timezone */
export function dateInTz(at: Date = new Date()): Date {
  // en-CA formats as YYYY-MM-DD, which Date parses as UTC midnight
  return new Date(new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(at));
}

export function getTodayDate(): Date {
  return dateInTz();
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}
