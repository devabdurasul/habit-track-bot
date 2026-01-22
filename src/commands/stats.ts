/**
 * /stats Command Handler
 * Shows user's statistics: total activities and penalty balance
 *
 * Usage: /stats
 */

import { Context } from 'grammy';
import logger from '../utils/logger';
import { findOrCreateGroup } from '../services/groupService';
import { findOrCreateUser, getDisplayName } from '../services/userService';
import { getUserActivityCount } from '../services/activityService';
import { getUserTotalPenalties, getUserTotalPayments, getUserDebt } from '../services/penaltyService';

export async function statsCommand(ctx: Context) {
  try {
    // Ignore private chats - bot works only in groups
    if (ctx.chat?.type === 'private') {
      await ctx.reply('❌ This bot only works in group chats.');
      return;
    }

    // Get or create group
    const chatId = BigInt(ctx.chat!.id);
    const chatTitle = ctx.chat && 'title' in ctx.chat ? ctx.chat.title : 'Unknown Group';

    const group = await findOrCreateGroup({
      telegramId: chatId,
      name: chatTitle,
    });

    // Get or create user
    const from = ctx.from!;
    const user = await findOrCreateUser({
      telegramId: BigInt(from.id),
      username: from.username,
      firstName: from.first_name,
      lastName: from.last_name,
      groupId: group.id,
    });

    // Get user statistics
    const activityCount = await getUserActivityCount(user.id);
    const totalPenalties = await getUserTotalPenalties(user.id);
    const totalPayments = await getUserTotalPayments(user.id);
    const currentDebt = await getUserDebt(user.id);

    const displayName = getDisplayName(user);

    let message = `📊 <b>Statistics for ${escapeHtml(displayName)}</b>\n\n`;
    message += `✅ <b>Total Activities:</b> ${activityCount}\n`;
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

    await ctx.reply(message, { parse_mode: 'HTML' });

    logger.debug(`Stats shown for: ${displayName}`);
  } catch (error) {
    logger.error('Error in /stats command:', error);
    await ctx.reply('❌ An error occurred while fetching your statistics. Please try again.');
  }
}

/**
 * Escape HTML special characters
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
