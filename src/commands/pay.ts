/**
 * /pay <amount> - record a penalty payment (on the payer's word)
 */

import { Context } from 'grammy';
import logger from '../utils/logger';
import { getDisplayName } from '../services/userService';
import { recordPayment, getUserDebt } from '../services/penaltyService';
import { escapeHtml } from '../utils/html';
import { commandArgs, handle, resolveMember } from './context';

export const payCommand = handle('pay', async (ctx: Context) => {
  const amountStr = commandArgs(ctx);

  if (!amountStr) {
    await ctx.reply(
      '❌ Please provide payment amount.\n\n' +
      '<b>Usage:</b> /pay &lt;amount&gt;\n' +
      '<b>Example:</b> /pay 50',
      { parse_mode: 'HTML' }
    );
    return;
  }

  // Plain amounts only, up to two decimals ("50", "12.5", "12,50")
  const amount = /^\d+([.,]\d{1,2})?$/.test(amountStr) ? Number(amountStr.replace(',', '.')) : NaN;

  if (isNaN(amount) || amount <= 0) {
    await ctx.reply('❌ Please enter a valid positive amount.');
    return;
  }

  const member = await resolveMember(ctx);

  if (!member) return;

  const { user } = member;

  if ((await getUserDebt(user.id)) <= 0) {
    await ctx.reply('✅ You have no outstanding penalty debt!');
    return;
  }

  await recordPayment(user.id, amount);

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
});
