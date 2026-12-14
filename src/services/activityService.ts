/**
 * Activity Service
 * Handles activity logging operations
 */

import prisma from '../prisma/client';
import { daysBetween } from '../utils/dates';

/**
 * Record or update a user's activity for a day
 * Only ONE activity per user per day - overwrites if repeated
 */
export async function recordActivity(userId: number, groupId: number, activityText: string, date: Date) {
  const key = { userId_groupId_date: { userId, groupId, date } };
  const existing = await prisma.activityLog.findUnique({ where: key });

  await prisma.activityLog.upsert({
    where: key,
    update: { activityText },
    create: { userId, groupId, activityText, date },
  });

  return { created: !existing };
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
