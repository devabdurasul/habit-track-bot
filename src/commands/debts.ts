/**
 * /debts - who owes what in this group, and how much has been paid in
 */

import { Context } from 'grammy';
import { getDisplayName } from '../services/userService';
import { getGroupDebts } from '../services/penaltyService';
import { escapeHtml } from '../utils/html';
import { handle, resolveGroup } from './context';

export const debtsCommand = handle('debts', async (ctx: Context) => {
  const group = await resolveGroup(ctx);

  if (!group) return;

  const rows = await getGroupDebts(group.id);
  const owing = rows.filter(r => r.debt > 0).sort((a, b) => b.debt - a.debt);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

  let message = `💰 <b>Penalty board — ${escapeHtml(group.name)}</b>\n\n`;

  if (owing.length > 0) {
    for (const row of owing) {
      message += `⚠️ ${escapeHtml(getDisplayName(row.user))}: ${row.debt} TJS\n`;
    }
    message += `\n<b>Total owed:</b> ${sum(owing.map(r => r.debt))} TJS\n`;
  } else {
    message += `<i>Nobody owes anything 🎉</i>\n\n`;
  }

  message += `🏦 <b>Paid in so far:</b> ${sum(rows.map(r => r.paid))} TJS`;

  await ctx.reply(message, { parse_mode: 'HTML' });
});
