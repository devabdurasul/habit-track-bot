/**
 * Penalty Service
 * Handles penalty and payment operations
 */

import prisma from '../prisma/client';

/**
 * Record a payment from a user
 */
export function recordPayment(userId: number, amount: number) {
  return prisma.payment.create({ data: { userId, amount } });
}

/**
 * Get user's total penalties
 */
export async function getUserTotalPenalties(userId: number): Promise<number> {
  const result = await prisma.penalty.aggregate({ where: { userId }, _sum: { amount: true } });
  return Number(result._sum.amount || 0);
}

/**
 * Get user's total payments
 */
export async function getUserTotalPayments(userId: number): Promise<number> {
  const result = await prisma.payment.aggregate({ where: { userId }, _sum: { amount: true } });
  return Number(result._sum.amount || 0);
}

/**
 * Get user's current debt (penalties - payments)
 */
export async function getUserDebt(userId: number): Promise<number> {
  return (await getUserTotalPenalties(userId)) - (await getUserTotalPayments(userId));
}

/**
 * Debt and total paid for everyone who was ever in a group
 * (people who left may still owe)
 */
export async function getGroupDebts(groupId: number) {
  const [users, penalties, payments] = await Promise.all([
    prisma.user.findMany({ where: { groupId } }),
    prisma.penalty.groupBy({ by: ['userId'], where: { user: { groupId } }, _sum: { amount: true } }),
    prisma.payment.groupBy({ by: ['userId'], where: { user: { groupId } }, _sum: { amount: true } }),
  ]);
  const owed = new Map(penalties.map(p => [p.userId, Number(p._sum.amount || 0)]));
  const paid = new Map(payments.map(p => [p.userId, Number(p._sum.amount || 0)]));

  return users.map(user => ({
    user,
    paid: paid.get(user.id) ?? 0,
    debt: (owed.get(user.id) ?? 0) - (paid.get(user.id) ?? 0),
  }));
}
