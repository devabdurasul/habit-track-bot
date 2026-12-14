/**
 * User Service
 * Handles all user-related database operations
 */

import prisma from '../prisma/client';

export interface UserData {
  telegramId: bigint;
  username?: string | null;
  firstName: string;
  lastName?: string | null;
  groupId: number;
}

/**
 * Enrol a user in a group (or bring back one who left)
 */
export function findOrCreateUser(data: UserData) {
  const { telegramId, groupId, ...profile } = data;
  return prisma.user.upsert({
    where: { telegramId_groupId: { telegramId, groupId } },
    update: { ...profile, active: true },
    create: data,
  });
}

export function findUser(telegramId: bigint, groupId: number) {
  return prisma.user.findUnique({ where: { telegramId_groupId: { telegramId, groupId } } });
}

export function updateUser(id: number, data: { active?: boolean; pausedUntil?: Date | null }) {
  return prisma.user.update({ where: { id }, data });
}

/** Users currently taking part in a group */
export function getActiveUsers(groupId: number) {
  return prisma.user.findMany({ where: { groupId, active: true }, orderBy: { id: 'asc' } });
}

/**
 * Stop tracking someone who left the Telegram group.
 * Without a telegramId, stops everyone (the bot itself was removed).
 */
export function deactivateUsers(groupTelegramId: bigint, telegramId?: bigint) {
  return prisma.user.updateMany({
    where: { telegramId, group: { telegramId: groupTelegramId } },
    data: { active: false },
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
