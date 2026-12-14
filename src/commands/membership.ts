/**
 * /join, /leave, /pause <days>, /resume - who is being tracked, and when
 */

import { Context } from 'grammy';
import logger from '../utils/logger';
import { getPenaltyAmount } from '../services/groupService';
import { getDisplayName, updateUser } from '../services/userService';
import { getUserDebt } from '../services/penaltyService';
import { addDays, formatDate, getTodayDate } from '../utils/dates';
import { escapeHtml } from '../utils/html';
import { commandArgs, handle, resolveMember } from './context';

const MAX_PAUSE_DAYS = 60;

export const joinCommand = handle('join', async (ctx: Context) => {
  const member = await resolveMember(ctx, true);

  if (!member) return;

  await ctx.reply(
    `👋 <b>${escapeHtml(getDisplayName(member.user))}</b> is in! Log every day with /done.\n` +
    `A missed day costs ${getPenaltyAmount(member.group)} TJS.`,
    { parse_mode: 'HTML' }
  );
});

export const leaveCommand = handle('leave', async (ctx: Context) => {
  const member = await resolveMember(ctx);

  if (!member) return;

  await updateUser(member.user.id, { active: false, pausedUntil: null });

  const debt = await getUserDebt(member.user.id);
  const name = escapeHtml(getDisplayName(member.user));

  await ctx.reply(
    `🚪 <b>${name}</b> left the tracking. No more penalties.` +
    (debt > 0 ? `\n⚠️ Still owed: <b>${debt} TJS</b> (/pay)` : '') +
    `\nCome back any time with /join.`,
    { parse_mode: 'HTML' }
  );

  logger.info(`User left: ${getDisplayName(member.user)}`);
});

/** Pause whoever sent the message or tapped the button, from today for `days` days */
export async function pauseFor(ctx: Context, days: number) {
  const member = await resolveMember(ctx);

  if (!member) return;

  const pausedUntil = addDays(getTodayDate(member.group.timezone), days - 1);
  await updateUser(member.user.id, { pausedUntil });

  await ctx.reply(
    `⏸ <b>${escapeHtml(getDisplayName(member.user))}</b> is paused until ${formatDate(pausedUntil)} (inclusive). ` +
    `No penalties until then. /resume to come back early.`,
    { parse_mode: 'HTML' }
  );
}

export const pauseCommand = handle('pause', async (ctx: Context) => {
  const args = commandArgs(ctx);
  const days = /^\d+$/.test(args) ? Number(args) : NaN;

  if (!(days >= 1 && days <= MAX_PAUSE_DAYS)) {
    await ctx.reply(
      '⏸ Pause penalties while you are away or ill.\n\n' +
      '<b>Usage:</b> /pause &lt;days&gt;\n' +
      `<b>Example:</b> /pause 5 (today and the next 4 days, max ${MAX_PAUSE_DAYS})\n` +
      'End it early with /resume.',
      { parse_mode: 'HTML' }
    );
    return;
  }

  await pauseFor(ctx, days);
});

export const resumeCommand = handle('resume', async (ctx: Context) => {
  const member = await resolveMember(ctx);

  if (!member) return;

  await updateUser(member.user.id, { pausedUntil: null });

  await ctx.reply(`▶️ <b>${escapeHtml(getDisplayName(member.user))}</b> is back. Log today with /done.`, {
    parse_mode: 'HTML',
  });
});
