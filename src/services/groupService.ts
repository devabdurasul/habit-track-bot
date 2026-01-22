/**
 * Group Service
 * Handles all group-related database operations
 */

import prisma from '../prisma/client';
import logger from '../utils/logger';

export interface GroupData {
  telegramId: bigint;
  name: string;
  timezone?: string;
}

/**
 * Find or create a group by Telegram chat ID
 */
export async function findOrCreateGroup(data: GroupData) {
  try {
    const group = await prisma.group.upsert({
      where: { telegramId: data.telegramId },
      update: { name: data.name },
      create: {
        telegramId: data.telegramId,
        name: data.name,
        timezone: data.timezone || process.env.DEFAULT_TIMEZONE || 'Asia/Dushanbe',
      },
    });

    logger.debug(`Group found/created: ${group.name} (${group.telegramId})`);
    return group;
  } catch (error) {
    logger.error('Error in findOrCreateGroup:', error);
    throw error;
  }
}

/**
 * Get group by Telegram ID
 */
export async function getGroupByTelegramId(telegramId: bigint) {
  return prisma.group.findUnique({
    where: { telegramId },
    include: { users: true },
  });
}

/**
 * Get all active groups
 */
export async function getAllGroups() {
  return prisma.group.findMany({
    include: { users: true },
  });
}

/**
 * Calculate day number for a group (days since start)
 */
export function calculateDayNumber(startDate: Date): number {
  const now = new Date();
  const start = new Date(startDate);

  // Reset time components to compare dates only
  now.setHours(0, 0, 0, 0);
  start.setHours(0, 0, 0, 0);

  const diffTime = now.getTime() - start.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  // If START_DAY_OFFSET is set, use it as the starting day number
  // e.g., if START_DAY_OFFSET=506 and group was created today, today is day 506
  const startDayOffset = parseInt(process.env.START_DAY_OFFSET || '1', 10);

  return diffDays + startDayOffset;
}
