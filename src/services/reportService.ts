/**
 * Report Service
 * Generates daily reports for groups
 */

import prisma from '../prisma/client';
import logger from '../utils/logger';
import { getActivitiesByDate, getTodayDate } from './activityService';
import { getUsersByGroupId, getDisplayName } from './userService';
import { addPenalty, getPenaltyAmount } from './penaltyService';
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
 * Generate daily report data for a group
 * Also issues penalties to users who missed their activity
 */
export async function generateDailyReport(groupId: number): Promise<ReportData | null> {
  try {
    // Get the group
    const group = await prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      logger.error(`Group not found: ${groupId}`);
      return null;
    }

    const today = getTodayDate();
    const penaltyAmount = getPenaltyAmount();

    // Get all users in the group
    const users = await getUsersByGroupId(groupId);

    if (users.length === 0) {
      logger.info(`No users in group ${groupId}, skipping report`);
      return null;
    }

    // Get today's activities
    const activities = await getActivitiesByDate(groupId, today);
    const activeUserIds = new Set(activities.map(a => a.userId));

    const activeUsers: ReportData['activeUsers'] = [];
    const missedUsers: ReportData['missedUsers'] = [];

    // Process each user
    for (const user of users) {
      const displayName = getDisplayName(user);

      if (activeUserIds.has(user.id)) {
        // User was active - find their activity
        const activity = activities.find(a => a.userId === user.id);
        activeUsers.push({
          displayName,
          activityText: activity?.activityText || 'Activity logged',
        });
      } else {
        // User missed today - add penalty
        await addPenalty(user.id, penaltyAmount, 'Missed daily activity');
        missedUsers.push({
          displayName,
          penalty: penaltyAmount,
        });
      }
    }

    const dayNumber = calculateDayNumber(group.startDate);

    return {
      groupName: group.name,
      date: today,
      dayNumber,
      activeUsers,
      missedUsers,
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
