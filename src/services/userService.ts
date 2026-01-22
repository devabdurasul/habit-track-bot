/**
 * User Service
 * Handles all user-related database operations
 */

import prisma from '../prisma/client';
import logger from '../utils/logger';

export interface UserData {
  telegramId: bigint;
  username?: string | null;
  firstName: string;
  lastName?: string | null;
  groupId: number;
}

/**
 * Find or create a user in a specific group
 */
export async function findOrCreateUser(data: UserData) {
  try {
    const user = await prisma.user.upsert({
      where: {
        telegramId_groupId: {
          telegramId: data.telegramId,
          groupId: data.groupId,
        },
      },
      update: {
        username: data.username,
        firstName: data.firstName,
        lastName: data.lastName,
      },
      create: {
        telegramId: data.telegramId,
        username: data.username,
        firstName: data.firstName,
        lastName: data.lastName,
        groupId: data.groupId,
      },
    });

    logger.debug(`User found/created: ${user.firstName} (${user.telegramId}) in group ${user.groupId}`);
    return user;
  } catch (error) {
    logger.error('Error in findOrCreateUser:', error);
    throw error;
  }
}

/**
 * Get user by Telegram ID and Group ID
 */
export async function getUserByTelegramAndGroup(telegramId: bigint, groupId: number) {
  return prisma.user.findUnique({
    where: {
      telegramId_groupId: {
        telegramId,
        groupId,
      },
    },
    include: {
      penalties: true,
      payments: true,
    },
  });
}

/**
 * Get all users in a group
 */
export async function getUsersByGroupId(groupId: number) {
  return prisma.user.findMany({
    where: { groupId },
    include: {
      penalties: true,
      payments: true,
    },
  });
}

/**
 * Get display name for a user
 */
export function getDisplayName(user: { username?: string | null; firstName: string; lastName?: string | null }): string {
  if (user.username) {
    return `@${user.username}`;
  }
  return user.lastName ? `${user.firstName} ${user.lastName}` : user.firstName;
}

/**
 * Calculate total penalty balance for a user
 * Returns positive number if user owes money
 */
export async function calculateUserBalance(userId: number): Promise<number> {
  // Get total penalties
  const penaltiesResult = await prisma.penalty.aggregate({
    where: { userId },
    _sum: { amount: true },
  });

  // Get total payments
  const paymentsResult = await prisma.payment.aggregate({
    where: { userId },
    _sum: { amount: true },
  });

  const totalPenalties = Number(penaltiesResult._sum.amount || 0);
  const totalPayments = Number(paymentsResult._sum.amount || 0);

  return totalPenalties - totalPayments;
}
