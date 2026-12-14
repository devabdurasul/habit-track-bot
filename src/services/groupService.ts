/**
 * Group Service
 * Handles all group-related database operations
 */

import { Group } from '@prisma/client';
import prisma from '../prisma/client';
import { DEFAULT_TIMEZONE, dateInTz, daysBetween, getTodayDate } from '../utils/dates';

/**
 * Find or create a group by Telegram chat ID
 */
export function findOrCreateGroup(data: { telegramId: bigint; name: string }) {
  return prisma.group.upsert({
    where: { telegramId: data.telegramId },
    update: { name: data.name },
    create: { ...data, timezone: DEFAULT_TIMEZONE },
  });
}

export function getGroupByTelegramId(telegramId: bigint) {
  return prisma.group.findUnique({ where: { telegramId } });
}

export function getAllGroups() {
  return prisma.group.findMany();
}

export function updateGroup(id: number, data: { penaltyAmount?: number; timezone?: string; dayOffset?: number }) {
  return prisma.group.update({ where: { id }, data });
}

/** Days from the group's start date to `date`, in the group's timezone */
export function daysSinceStart(group: Pick<Group, 'startDate' | 'timezone'>, date: Date): number {
  return daysBetween(dateInTz(group.startDate, group.timezone), date);
}

/**
 * Day number for a group on a given date (today by default).
 * The group's own dayOffset wins; otherwise START_DAY_OFFSET
 * (e.g. 506 means the group's start date was day 506).
 */
export function calculateDayNumber(
  group: Pick<Group, 'startDate' | 'timezone' | 'dayOffset'>,
  date: Date = getTodayDate(group.timezone)
): number {
  const offset = group.dayOffset ?? parseInt(process.env.START_DAY_OFFSET || '1', 10);
  return daysSinceStart(group, date) + offset;
}

/** Penalty for a missed day: the group's own amount, else PENALTY_AMOUNT, else 10 */
export function getPenaltyAmount(group?: Pick<Group, 'penaltyAmount'> | null): number {
  return Number(group?.penaltyAmount ?? process.env.PENALTY_AMOUNT) || 10;
}
