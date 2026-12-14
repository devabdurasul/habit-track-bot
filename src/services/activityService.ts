/**
 * Activity Service
 * Handles activity logging operations
 */

import prisma from '../prisma/client';
import { daysBetween } from '../utils/dates';

/** What a photo sent with a bare /done is logged as */
export const PHOTO_ACTIVITY = '📷 photo';

/**
 * Add an activity to a user's day. A day is one record; each /done
 * adds a line to it, so "push ups" in the morning and "run 5km" after
 * lunch are both kept.
 */
export async function recordActivity(userId: number, groupId: number, activityText: string, date: Date) {
  const key = { userId_groupId_date: { userId, groupId, date } };
  const existing = await prisma.activityLog.findUnique({ where: key });
  const text = existing ? `${existing.activityText}\n${activityText}` : activityText;

  await prisma.activityLog.upsert({
    where: key,
    update: { activityText: text },
    create: { userId, groupId, activityText: text, date },
  });

  return { created: !existing, text };
}

/**
 * Remove the last activity a user added on a day.
 * Returns what was removed and what is left, or null if the day was empty.
 */
export async function undoLastActivity(userId: number, groupId: number, date: Date) {
  const key = { userId_groupId_date: { userId, groupId, date } };
  const existing = await prisma.activityLog.findUnique({ where: key });

  if (!existing) return null;

  const lines = existing.activityText.split('\n');
  const removed = lines.pop()!;
  const remaining = lines.join('\n');

  if (remaining) {
    await prisma.activityLog.update({ where: key, data: { activityText: remaining } });
  } else {
    await prisma.activityLog.delete({ where: key });
  }

  return { removed, remaining };
}

/** A day's activities on one line: "push ups 20 · run 5km" */
export function formatActivity(text: string): string {
  return text.split('\n').join(' · ');
}

/** A user's latest distinct activities, newest first (for quick-pick buttons) */
export async function getRecentActivities(userId: number, limit = 4): Promise<string[]> {
  const logs = await prisma.activityLog.findMany({
    where: { userId },
    orderBy: { date: 'desc' },
    take: 14,
  });
  const seen = new Set<string>();
  const recent: string[] = [];

  for (const line of logs.flatMap(l => l.activityText.split('\n').reverse())) {
    const key = line.toLowerCase();
    if (seen.has(key) || line === PHOTO_ACTIVITY) continue;
    seen.add(key);
    recent.push(line);
  }

  return recent.slice(0, limit);
}

/**
 * Get all activities for a specific date in a group
 */
export function getActivitiesByDate(groupId: number, date: Date) {
  return prisma.activityLog.findMany({ where: { groupId, date } });
}

/** Every day a user logged, oldest first */
export async function getUserActivityDates(userId: number): Promise<Date[]> {
  const logs = await prisma.activityLog.findMany({
    where: { userId },
    select: { date: true },
    orderBy: { date: 'asc' },
  });
  return logs.map(l => l.date);
}

/** Days logged per user in a group between two dates (inclusive) */
export async function countActivitiesByUser(groupId: number, from: Date, to: Date): Promise<Map<number, number>> {
  const rows = await prisma.activityLog.groupBy({
    by: ['userId'],
    where: { groupId, date: { gte: from, lte: to } },
    _count: true,
  });
  return new Map(rows.map(r => [r.userId, r._count]));
}

/**
 * Current and longest run of consecutive days.
 * The current streak still counts if the last log was yesterday
 * (today isn't over yet).
 */
export function computeStreaks(dates: Date[], today: Date): { current: number; longest: number } {
  let longest = 0;
  let run = 0;
  let prev: Date | null = null;

  for (const date of dates) {
    run = prev && daysBetween(prev, date) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = date;
  }

  const current = prev && daysBetween(prev, today) <= 1 ? run : 0;
  return { current, longest };
}
