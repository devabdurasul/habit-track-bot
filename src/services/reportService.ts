/**
 * Report Service
 * Generates daily reports for groups
 */

import prisma from '../prisma/client';
import logger from '../utils/logger';
import { getActivitiesByDate } from './activityService';
import { dateInTz, getTodayDate } from '../utils/dates';
import { getUsersByGroupId, getDisplayName } from './userService';
import { getPenaltyAmount } from './penaltyService';
import { calculateDayNumber } from './groupService';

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
}

/**
 * Generate report data for a group for one day (today by default).
 * Also issues penalties to users who missed their activity.
 *
 * Returns null when there is nothing to report: the day was already
 * reported (so penalties are never issued twice), the group had no
 * members that day, or `skipIfIdle` is set and nobody logged anything
 * (a caught-up day with no activity at all means the bot was down, and
 * nobody could have logged).
 */
export async function generateDailyReport(
  groupId: number,
  date: Date = getTodayDate(),
  skipIfIdle = false
): Promise<ReportData | null> {
  try {
    // Get the group
    const group = await prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      logger.error(`Group not found: ${groupId}`);
      return null;
    }

    if (group.lastReportDate && group.lastReportDate >= date) {
      logger.info(`Group ${groupId} already reported for ${date.toISOString().slice(0, 10)}, skipping`);
      return null;
    }

    const penaltyAmount = getPenaltyAmount();

    // Users who had already joined by that day
    const users = (await getUsersByGroupId(groupId)).filter(u => dateInTz(u.joinedAt) <= date);

    if (users.length === 0) {
      logger.info(`No users in group ${groupId}, skipping report`);
      return null;
    }

    const activities = await getActivitiesByDate(groupId, date);

    if (skipIfIdle && activities.length === 0) {
      logger.info(`No activity in group ${groupId} on ${date.toISOString().slice(0, 10)}, not penalising`);
      return null;
    }

    const activityByUser = new Map(activities.map(a => [a.userId, a.activityText]));
    const missed = users.filter(u => !activityByUser.has(u.id));

    // Claim the day and issue its penalties in one transaction. The claim is a
    // conditional update, so of two runs at the same moment only one wins.
    const claimed = await prisma.$transaction(async tx => {
      const { count } = await tx.group.updateMany({
        where: { id: groupId, OR: [{ lastReportDate: null }, { lastReportDate: { lt: date } }] },
        data: { lastReportDate: date },
      });

      if (count === 0) return false;

      await tx.penalty.createMany({
        data: missed.map(u => ({
          userId: u.id,
          amount: penaltyAmount,
          date,
          reason: 'Missed daily activity',
        })),
      });

      return true;
    });

    if (!claimed) {
      logger.info(`Group ${groupId} already reported for ${date.toISOString().slice(0, 10)}, skipping`);
      return null;
    }

    return {
      groupName: group.name,
      date,
      dayNumber: calculateDayNumber(group.startDate, date),
      activeUsers: users
        .filter(u => activityByUser.has(u.id))
        .map(u => ({ displayName: getDisplayName(u), activityText: activityByUser.get(u.id)! })),
      missedUsers: missed.map(u => ({ displayName: getDisplayName(u), penalty: penaltyAmount })),
    };
  } catch (error) {
    logger.error('Error generating daily report:', error);
    throw error;
  }
}

/**
 * Format report data into a Telegram message
 */
export function formatReportMessage(data: ReportData): string {
  const dateStr = data.date.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC', // the date is stored as UTC midnight
  });

  let message = `📊 <b>Daily Sport Report for ${escapeHtml(data.groupName)} - Habit Builder</b>\n\n`;
  message += `📅 <b>Date:</b> ${dateStr} | <b>#DAY${data.dayNumber}</b>\n\n`;

  // Active users section
  if (data.activeUsers.length > 0) {
    message += `<b>Active today:</b>\n`;
    for (const user of data.activeUsers) {
      message += `✅ ${escapeHtml(user.displayName)}: ${escapeHtml(user.activityText)}\n`;
    }
  } else {
    message += `<b>Active today:</b>\n<i>No one was active today 😢</i>\n`;
  }

  message += '\n';

  // Missed users section
  if (data.missedUsers.length > 0) {
    message += `<b>Missed today:</b>\n`;
    for (const user of data.missedUsers) {
      message += `❌ ${escapeHtml(user.displayName)}: -${user.penalty} TJS\n`;
    }
  } else {
    message += `<b>Missed today:</b>\n<i>Everyone was active! 🎉</i>\n`;
  }

  return message;
}

/**
 * Escape HTML special characters for Telegram
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
