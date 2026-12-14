/**
 * /settings - show this group's settings; group admins can change them
 *
 *   /settings penalty 15
 *   /settings timezone Asia/Dushanbe
 *   /settings day 506        (today is day 506)
 */

import { Context } from 'grammy';
import logger from '../utils/logger';
import { calculateDayNumber, daysSinceStart, getPenaltyAmount, updateGroup } from '../services/groupService';
import { getTodayDate, isValidTimezone } from '../utils/dates';
import { escapeHtml } from '../utils/html';
import { commandArgs, handle, resolveGroup } from './context';

export const settingsCommand = handle('settings', async (ctx: Context) => {
  let group = await resolveGroup(ctx);

  if (!group) return;

  const [key, value] = commandArgs(ctx).split(/\s+/);

  if (key) {
    const { status } = await ctx.getChatMember(ctx.from!.id);

    if (status !== 'creator' && status !== 'administrator') {
      await ctx.reply('❌ Only group admins can change settings.');
      return;
    }

    const number = /^\d+(\.\d{1,2})?$/.test(value ?? '') ? Number(value) : NaN;

    if (key === 'penalty' && number > 0) {
      group = await updateGroup(group.id, { penaltyAmount: number });
    } else if (key === 'timezone' && value && isValidTimezone(value)) {
      group = await updateGroup(group.id, { timezone: value });
    } else if (key === 'day' && Number.isInteger(number) && number > 0) {
      const today = getTodayDate(group.timezone);
      group = await updateGroup(group.id, { dayOffset: number - daysSinceStart(group, today) });
    } else {
      await ctx.reply(
        '❌ Not a valid setting.\n\n' +
        '/settings penalty 15\n' +
        '/settings timezone Asia/Dushanbe\n' +
        '/settings day 506 (today is day 506)'
      );
      return;
    }

    logger.info(`Settings changed in ${group.name}: ${key} = ${value}`);
  }

  await ctx.reply(
    `⚙️ <b>Settings — ${escapeHtml(group.name)}</b>\n\n` +
    `💸 <b>Penalty:</b> ${getPenaltyAmount(group)} TJS per missed day\n` +
    `🌍 <b>Timezone:</b> ${escapeHtml(group.timezone)}\n` +
    `📅 <b>Today:</b> #DAY${calculateDayNumber(group)}\n\n` +
    `<i>Admins can change these: /settings penalty 15, /settings timezone Asia/Dushanbe, /settings day 506</i>`,
    { parse_mode: 'HTML' }
  );
});
