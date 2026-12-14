/**
 * Penalty Service
 * Handles penalty and payment operations
 */

import prisma from '../prisma/client';
import logger from '../utils/logger';

const PENALTY_AMOUNT = Number(process.env.PENALTY_AMOUNT) || 10;

/**
 * Record a payment from a user
 */
export async function recordPayment(userId: number, amount: number) {
  try {
    const payment = await prisma.payment.create({
      data: {
        userId,
        amount,
      },
    });

    logger.info(`Payment of ${amount} TJS recorded for user ${userId}`);
    return payment;
  } catch (error) {
    logger.error('Error recording payment:', error);
    throw error;
  }
}

/**
 * Get user's total penalties
 */
export async function getUserTotalPenalties(userId: number): Promise<number> {
  const result = await prisma.penalty.aggregate({
    where: { userId },
    _sum: { amount: true },
  });

  return Number(result._sum.amount || 0);
}

/**
 * Get user's total payments
 */
export async function getUserTotalPayments(userId: number): Promise<number> {
  const result = await prisma.payment.aggregate({
    where: { userId },
    _sum: { amount: true },
  });

  return Number(result._sum.amount || 0);
}

/**
 * Get user's current debt (penalties - payments)
 */
export async function getUserDebt(userId: number): Promise<number> {
  const totalPenalties = await getUserTotalPenalties(userId);
  const totalPayments = await getUserTotalPayments(userId);

  return totalPenalties - totalPayments;
}

/**
 * Get the penalty amount constant
 */
export function getPenaltyAmount(): number {
  return PENALTY_AMOUNT;
}
