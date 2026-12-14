/**
 * /done <activity> - record today's activity. Also works as a photo caption.
 * Joins the sender to the group's tracking if they aren't in yet.
 */

import { Context } from 'grammy';
import logger from '../utils/logger';
import { getDisplayName } from '../services/userService';
import { recordActivity } from '../services/activityService';
import { getTodayDate } from '../utils/dates';
import { escapeHtml } from '../utils/html';
import { commandArgs, handle, resolveMember } from './context';

export const doneCommand = handle('done', async (ctx: Context) => {
  // A photo on its own counts as the description
  const activityText = commandArgs(ctx) || (ctx.message?.photo ? '📷 photo' : '');

  if (!activityText) {
    await ctx.reply(
      '❌ Please provide activity description.\n\n' +
      '<b>Usage:</b> /done &lt;activity&gt;\n' +
      '<b>Examples:</b>\n' +
      '  /done push ups 10\n' +
      '  /done ping-pong\n' +
      '  /done running 5km',
      { parse_mode: 'HTML' }
    );
    return;
  }

  const member = await resolveMember(ctx, true);

  if (!member) return;

  const { group, user } = member;
  const { created } = await recordActivity(user.id, group.id, activityText, getTodayDate(group.timezone));
  const displayName = getDisplayName(user);

  await ctx.reply(
    `${created ? '✅' : '🔄'} <b>${escapeHtml(displayName)}</b> ${created ? 'logged activity' : "updated today's activity"}:\n` +
    `📝 ${escapeHtml(activityText)}`,
    { parse_mode: 'HTML' }
  );

  logger.info(`Activity recorded: ${displayName} - "${activityText}"`);
});
