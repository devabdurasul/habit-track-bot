/**
 * /help Command Handler
 * Shows available commands and how to use the bot
 *
 * Usage: /help
 */

import { Context } from 'grammy';
import logger from '../utils/logger';

export async function helpCommand(ctx: Context) {
  try {
    const message = `
🏋️ <b>Habit Tracker Bot - Help</b>

This bot helps your group track daily activities and habits.

<b>📝 Commands:</b>

<b>/done &lt;activity&gt;</b>
Record your daily activity
<i>Examples:</i>
  /done push ups 10
  /done ping-pong
  /done running 5km

<b>/pay &lt;amount&gt;</b>
Pay your penalty debt
<i>Example:</i> /pay 50

<b>/stats</b>
View your personal statistics

<b>/help</b>
Show this help message

<b>📋 Rules:</b>
• One activity per day (update with new /done)
• Daily report at 23:59
• Miss a day = 10 TJS penalty
• Pay penalties with /pay

<b>ℹ️ Note:</b>
This bot works only in group chats.
    `.trim();

    await ctx.reply(message, { parse_mode: 'HTML' });
    logger.debug('Help message sent');
  } catch (error) {
    logger.error('Error in /help command:', error);
    await ctx.reply('❌ An error occurred. Please try again.');
  }
}
