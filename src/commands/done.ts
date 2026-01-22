/**
 * /done Command Handler
 * Records user's daily activity
 *
 * Usage: /done <activity_text>
 * Example: /done push ups 10
 */

import { Context } from 'grammy';
import logger from '../utils/logger';
import { findOrCreateGroup } from '../services/groupService';
import { findOrCreateUser, getDisplayName } from '../services/userService';
import { recordActivity } from '../services/activityService';

export async function doneCommand(ctx: Context) {
  try {
    // Ignore private chats - bot works only in groups
    if (ctx.chat?.type === 'private') {
      await ctx.reply('❌ This bot only works in group chats.');
      return;
    }

    // Get the message text after /done command
    const message = ctx.message?.text || '';
    const activityText = message.replace(/^\/done\s*/i, '').trim();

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

    // Record activity (will overwrite if already exists for today)
    const { created } = await recordActivity(user.id, group.id, activityText);

    const displayName = getDisplayName(user);

    if (created) {
      await ctx.reply(
        `✅ <b>${escapeHtml(displayName)}</b> logged activity:\n` +
        `📝 ${escapeHtml(activityText)}`,
        { parse_mode: 'HTML' }
      );
    } else {
      await ctx.reply(
        `🔄 <b>${escapeHtml(displayName)}</b> updated today's activity:\n` +
        `📝 ${escapeHtml(activityText)}`,
        { parse_mode: 'HTML' }
      );
    }

    logger.info(`Activity recorded: ${displayName} - "${activityText}"`);
  } catch (error) {
    logger.error('Error in /done command:', error);
    await ctx.reply('❌ An error occurred while recording your activity. Please try again.');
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
