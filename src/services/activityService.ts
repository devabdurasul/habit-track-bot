/**
 * Activity Service
 * Handles activity logging operations
 */

import prisma from '../prisma/client';
import logger from '../utils/logger';

/**
 * Get today's date at midnight (date only, no time)
 */
export function getTodayDate(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Record or update user activity for today
 * Only ONE activity per user per day - overwrites if repeated
 */
export async function recordActivity(
  userId: number,
  groupId: number,
  activityText: string
): Promise<{ created: boolean; activity: any }> {
  const today = getTodayDate();

  try {
    // Try to find existing activity for today
    const existing = await prisma.activityLog.findUnique({
      where: {
        userId_groupId_date: {
          userId,
          groupId,
          date: today,
        },
      },
    });

    if (existing) {
      // Update existing activity
      const updated = await prisma.activityLog.update({
        where: { id: existing.id },
        data: { activityText },
      });

      logger.info(`Activity updated for user ${userId}: "${activityText}"`);
      return { created: false, activity: updated };
    } else {
      // Create new activity
      const created = await prisma.activityLog.create({
        data: {
          userId,
          groupId,
          activityText,
          date: today,
        },
      });

      logger.info(`New activity recorded for user ${userId}: "${activityText}"`);
      return { created: true, activity: created };
    }
  } catch (error) {
    logger.error('Error recording activity:', error);
    throw error;
  }
}

/**
 * Get all activities for a specific date in a group
 */
export async function getActivitiesByDate(groupId: number, date: Date) {
  return prisma.activityLog.findMany({
    where: {
      groupId,
      date,
    },
    include: {
      user: true,
    },
  });
}

/**
 * Get user's total activity count
 */
export async function getUserActivityCount(userId: number): Promise<number> {
  return prisma.activityLog.count({
    where: { userId },
  });
}

/**
 * Get user's activity for today
 */
export async function getUserTodayActivity(userId: number, groupId: number) {
  const today = getTodayDate();

  return prisma.activityLog.findUnique({
    where: {
      userId_groupId_date: {
        userId,
        groupId,
        date: today,
      },
    },
  });
}
