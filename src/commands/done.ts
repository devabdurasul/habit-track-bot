/**
 * /done <activity> - add an activity to today. Also works as a photo caption,
 * as a reply to the bot's reminder, and through quick-pick buttons.
 * /undo - remove the last activity added today.
 * Logging joins the sender to the group's tracking if they aren't in yet.
 */

import { Context, InlineKeyboard } from 'grammy';
import logger from '../utils/logger';
import { findUser, getDisplayName } from '../services/userService';
import {
  PHOTO_ACTIVITY,
  formatActivity,
  getRecentActivities,
  recordActivity,
  undoLastActivity,
} from '../services/activityService';
import { getTodayDate } from '../utils/dates';
import { escapeHtml } from '../utils/html';
import { commandArgs, handle, resolveGroup, resolveMember } from './context';

/** Telegram allows 64 bytes of data per button */
const MAX_CALLBACK_BYTES = 64;

/** Log an activity for whoever sent the message or tapped the button */
export async function logActivity(ctx: Context, activityText: string) {
  const member = await resolveMember(ctx, true);

  if (!member) return;

  const { group, user } = member;
  const { created, text } = await recordActivity(user.id, group.id, activityText, getTodayDate(group.timezone));
  const name = escapeHtml(getDisplayName(user));

  await ctx.reply(
    created
      ? `✅ <b>${name}</b> logged activity:\n📝 ${escapeHtml(activityText)}`
      : `➕ <b>${name}</b> added to today:\n📝 ${escapeHtml(formatActivity(text))}`,
    { parse_mode: 'HTML' }
  );

  logger.info(`Activity recorded: ${getDisplayName(user)} - "${activityText}"`);
}

/**
 * Offer the sender's recent activities as one-tap buttons.
 * The buttons carry the sender's id, so only they can use them.
 */
export async function offerQuickPicks(ctx: Context) {
  const group = await resolveGroup(ctx);

  if (!group) return;

  const from = ctx.from!;
  const user = await findUser(BigInt(from.id), group.id);
  const keyboard = new InlineKeyboard();

  for (const activity of user ? await getRecentActivities(user.id) : []) {
    const data = `log:${from.id}:${activity}`;
    if (Buffer.byteLength(data) <= MAX_CALLBACK_BYTES) {
      keyboard.text(activity, data).row();
    }
  }

  const hasButtons = keyboard.inline_keyboard.some(row => row.length > 0);

  await ctx.reply(
    (hasButtons ? `<b>${escapeHtml(from.first_name)}</b>, tap what you did, or type it:\n` : 'Tell me what you did:\n') +
    '/done &lt;activity&gt;, e.g. /done push ups 10',
    { parse_mode: 'HTML', reply_markup: hasButtons ? keyboard : undefined }
  );
}

export const doneCommand = handle('done', async (ctx: Context) => {
  // A photo on its own counts as the description
  const activityText = commandArgs(ctx) || (ctx.message?.photo ? PHOTO_ACTIVITY : '');

  if (activityText) {
    await logActivity(ctx, activityText);
  } else {
    await offerQuickPicks(ctx);
  }
});

export const undoCommand = handle('undo', async (ctx: Context) => {
  const member = await resolveMember(ctx);

  if (!member) return;

  const { group, user } = member;
  const result = await undoLastActivity(user.id, group.id, getTodayDate(group.timezone));

  if (!result) {
    await ctx.reply('Nothing logged today to undo.');
    return;
  }

  await ctx.reply(
    `↩️ Removed: ${escapeHtml(result.removed)}\n` +
    (result.remaining ? `📝 Today: ${escapeHtml(formatActivity(result.remaining))}` : 'Nothing logged today now.'),
    { parse_mode: 'HTML' }
  );
});
