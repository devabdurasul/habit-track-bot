/**
 * /stats - the sender's streaks, completion and penalty balance
 */

import { Context } from 'grammy';
import { getDisplayName } from '../services/userService';
import { computeStreaks, getUserActivityDates } from '../services/activityService';
import { getUserTotalPenalties, getUserTotalPayments } from '../services/penaltyService';
import { dateInTz, daysBetween, formatDate, getTodayDate } from '../utils/dates';
import { escapeHtml } from '../utils/html';
import { handle, resolveMember } from './context';

export const statsCommand = handle('stats', async (ctx: Context) => {
  const member = await resolveMember(ctx);

  if (!member) return;

  const { group, user } = member;
  const today = getTodayDate(group.timezone);
  const dates = await getUserActivityDates(user.id);
  const { current, longest } = computeStreaks(dates, today);

  const thisMonth = dates.filter(
    d => d.getUTCFullYear() === today.getUTCFullYear() && d.getUTCMonth() === today.getUTCMonth()
  ).length;
  const daysTracked = daysBetween(dateInTz(user.joinedAt, group.timezone), today) + 1;
  const completion = Math.min(100, Math.round((dates.length / daysTracked) * 100));

  const totalPenalties = await getUserTotalPenalties(user.id);
  const totalPayments = await getUserTotalPayments(user.id);
  const currentDebt = totalPenalties - totalPayments;

  let message = `📊 <b>Statistics for ${escapeHtml(getDisplayName(user))}</b>\n\n`;
  message += `🔥 <b>Streak:</b> ${current} day${current === 1 ? '' : 's'} (best: ${longest})\n`;
  message += `📅 <b>This month:</b> ${thisMonth}/${today.getUTCDate()} days\n`;
  message += `✅ <b>Total Activities:</b> ${dates.length} (${completion}% of days since joining)\n`;
  message += `💸 <b>Total Penalties:</b> ${totalPenalties} TJS\n`;
  message += `💰 <b>Total Payments:</b> ${totalPayments} TJS\n`;
  message += `\n`;

  if (currentDebt > 0) {
    message += `⚠️ <b>Current Debt:</b> ${currentDebt} TJS`;
  } else if (currentDebt < 0) {
    message += `✨ <b>Credit Balance:</b> ${Math.abs(currentDebt)} TJS`;
  } else {
    message += `✅ <b>No outstanding debt!</b>`;
  }

  if (!user.active) {
    message += `\n🚪 Not taking part right now (/join to come back)`;
  } else if (user.pausedUntil && user.pausedUntil >= today) {
    message += `\n⏸ Paused until ${formatDate(user.pausedUntil)}`;
  }

  await ctx.reply(message, { parse_mode: 'HTML' });
});
