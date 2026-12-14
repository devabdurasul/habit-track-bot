/**
 * /pay Command Handler
 * Records user's penalty payment
 *
 * Usage: /pay <amount>
 * Example: /pay 50
 */

import { Context } from 'grammy';
import logger from '../utils/logger';
import { findOrCreateGroup, getGroupByTelegramId } from '../services/groupService';
import { findOrCreateUser, getDisplayName } from '../services/userService';
import { recordPayment, getUserDebt } from '../services/penaltyService';

export async function payCommand(ctx: Context) {
  try {
    // Ignore private chats - bot works only in groups
    if (ctx.chat?.type === 'private') {
      await ctx.reply('❌ This bot only works in group chats.');
      return;
    }

    // Get the amount from message
    const message = ctx.message?.text || '';
    const amountStr = message.replace(/^\/pay\s*/i, '').trim();

    if (!amountStr) {
      await ctx.reply(
        '❌ Please provide payment amount.\n\n' +
        '<b>Usage:</b> /pay &lt;amount&gt;\n' +
        '<b>Example:</b> /pay 50',
        { parse_mode: 'HTML' }
      );
      return;
    }

    // Parse amount
    const amount = /^\d+([.,]\d{1,2})?$/.test(amountStr) ? Number(amountStr.replace(',', '.')) : NaN;

    if (isNaN(amount) || amount <= 0) {
      await ctx.reply('❌ Please enter a valid positive amount.');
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

    // Check current debt before payment
    const debtBefore = await getUserDebt(user.id);

    if (debtBefore <= 0) {
      await ctx.reply('✅ You have no outstanding penalty debt!');
      return;
    }

    // Record the payment
    await recordPayment(user.id, amount);

    // Calculate remaining debt
    const remainingDebt = await getUserDebt(user.id);
    const displayName = getDisplayName(user);

    let responseMessage = `💰 <b>${escapeHtml(displayName)}</b> paid <b>${amount} TJS</b> penalty.`;

    if (remainingDebt > 0) {
      responseMessage += `\n📊 Remaining debt: <b>${remainingDebt} TJS</b>`;
    } else if (remainingDebt < 0) {
      responseMessage += `\n✨ All penalties paid! Overpaid: <b>${Math.abs(remainingDebt)} TJS</b>`;
    } else {
      responseMessage += `\n✅ All penalties paid! Debt cleared.`;
    }

    await ctx.reply(responseMessage, { parse_mode: 'HTML' });

    logger.info(`Payment recorded: ${displayName} - ${amount} TJS, remaining: ${remainingDebt} TJS`);
  } catch (error) {
    logger.error('Error in /pay command:', error);
    await ctx.reply('❌ An error occurred while recording your payment. Please try again.');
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
