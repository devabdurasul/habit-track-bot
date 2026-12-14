/**
 * Report Service
 * Generates daily reports, weekly summaries and reminders for groups
 */

import { Group } from '@prisma/client';
import prisma from '../prisma/client';
import logger from '../utils/logger';
import { countActivitiesByUser, formatActivity, getActivitiesByDate } from './activityService';
import { getActiveUsers, getDisplayName } from './userService';
import { calculateDayNumber, getPenaltyAmount } from './groupService';
import { addDays, dateInTz, formatDate, getTodayDate, isoDate } from '../utils/dates';
import { escapeHtml } from '../utils/html';

interface ReportData {
  groupName: string;
  date: Date;
  dayNumber: number;
  activeUsers: Array<{
    displayName: string;
    activityText: string;
  }>;
  missedUsers: Array<{
    displayName: string;
    penalty: number;
  }>;
  pausedUsers: string[];
}

/**
 * Generate report data for a group for one day (today by default).
 * Also issues penalties to users who missed their activity.
 *
 * Returns null when there is nothing to report: the day was already
 * reported (so penalties are never issued twice), the group had no
 * members that day, or `skipIfIdle` is set and nobody logged anything
 * (the bot was down that whole day, so nobody could have logged).
 */
export async function generateDailyReport(
  groupId: number,
  date?: Date,
  skipIfIdle = false
): Promise<ReportData | null> {
  const group = await prisma.group.findUnique({ where: { id: groupId } });

  if (!group) {
    logger.error(`Group not found: ${groupId}`);
    return null;
  }

  const day = date ?? getTodayDate(group.timezone);
  const penaltyAmount = getPenaltyAmount(group);

  // Members who had already joined by that day
  const users = (await getActiveUsers(groupId)).filter(u => dateInTz(u.joinedAt, group.timezone) <= day);
  const activities = await getActivitiesByDate(groupId, day);
  const activityByUser = new Map(activities.map(a => [a.userId, a.activityText]));

  const idle = users.length === 0 || (skipIfIdle && activities.length === 0);
  const notLogged = users.filter(u => !activityByUser.has(u.id));
  const paused = notLogged.filter(u => u.pausedUntil && u.pausedUntil >= day);
  const missed = idle ? [] : notLogged.filter(u => !paused.includes(u));

  // Claim the day and issue its penalties in one transaction. The claim is a
  // conditional update, so of two runs at the same moment only one wins.
  const claimed = await prisma.$transaction(async tx => {
    const { count } = await tx.group.updateMany({
      where: { id: groupId, OR: [{ lastReportDate: null }, { lastReportDate: { lt: day } }] },
      data: { lastReportDate: day },
    });

    if (count === 0) return false;

    await tx.penalty.createMany({
      data: missed.map(u => ({
        userId: u.id,
        amount: penaltyAmount,
        date: day,
        reason: 'Missed daily activity',
      })),
    });

    return true;
  });

  if (!claimed) {
    logger.info(`Group ${groupId} already reported for ${isoDate(day)}, skipping`);
    return null;
  }

  if (idle) {
    logger.info(`Nothing to report for group ${groupId} on ${isoDate(day)}, nobody penalised`);
    return null;
  }

  return {
    groupName: group.name,
    date: day,
    dayNumber: calculateDayNumber(group, day),
    activeUsers: users
      .filter(u => activityByUser.has(u.id))
      .map(u => ({ displayName: getDisplayName(u), activityText: formatActivity(activityByUser.get(u.id)!) })),
    missedUsers: missed.map(u => ({ displayName: getDisplayName(u), penalty: penaltyAmount })),
    pausedUsers: paused.map(getDisplayName),
  };
}

/**
 * Format report data into a Telegram message
 */
export function formatReportMessage(data: ReportData): string {
  let message = `📊 <b>Daily Sport Report for ${escapeHtml(data.groupName)} - Habit Builder</b>\n\n`;
  message += `📅 <b>Date:</b> ${formatDate(data.date)} | <b>#DAY${data.dayNumber}</b>\n\n`;

  // Active users section
  if (data.activeUsers.length > 0) {
    message += `<b>Active:</b>\n`;
    for (const user of data.activeUsers) {
      message += `✅ ${escapeHtml(user.displayName)}: ${escapeHtml(user.activityText)}\n`;
    }
  } else {
    message += `<b>Active:</b>\n<i>No one was active 😢</i>\n`;
  }

  message += '\n';

  // Missed users section
  if (data.missedUsers.length > 0) {
    message += `<b>Missed:</b>\n`;
    for (const user of data.missedUsers) {
      message += `❌ ${escapeHtml(user.displayName)}: -${user.penalty} TJS\n`;
    }
  } else {
    message += `<b>Missed:</b>\n<i>Nobody missed! 🎉</i>\n`;
  }

  if (data.pausedUsers.length > 0) {
    message += `\n<b>Paused:</b>\n`;
    for (const name of data.pausedUsers) {
      message += `⏸ ${escapeHtml(name)}\n`;
    }
  }

  return message;
}

/**
 * Leaderboard for the 7 days ending on `weekEnd`
 */
export async function formatWeeklySummary(groupId: number, weekEnd: Date): Promise<string | null> {
  const users = await getActiveUsers(groupId);

  if (users.length === 0) return null;

  const counts = await countActivitiesByUser(groupId, addDays(weekEnd, -6), weekEnd);
  const medals = ['🥇', '🥈', '🥉'];
  const rows = users
    .map(u => ({ name: getDisplayName(u), days: counts.get(u.id) ?? 0 }))
    .sort((a, b) => b.days - a.days);

  let message = `🏆 <b>Week summary</b> (${formatDate(addDays(weekEnd, -6))} – ${formatDate(weekEnd)})\n\n`;
  rows.forEach((row, i) => {
    message += `${medals[i] ?? '▫️'} ${escapeHtml(row.name)} — ${row.days}/7\n`;
  });

  return message;
}

/**
 * Members who haven't logged today and aren't paused
 */
export async function getUsersToRemind(group: Pick<Group, 'id' | 'timezone'>) {
  const today = getTodayDate(group.timezone);
  const done = new Set((await getActivitiesByDate(group.id, today)).map(a => a.userId));

  return (await getActiveUsers(group.id)).filter(
    u => !done.has(u.id) && !(u.pausedUntil && u.pausedUntil >= today)
  );
}
