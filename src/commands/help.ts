/**
 * /help - available commands and the rules
 */

import { Context } from 'grammy';
import { getGroupByTelegramId, getPenaltyAmount } from '../services/groupService';
import { handle } from './context';

/** Shown in Telegram's command menu */
export const COMMAND_MENU = [
  { command: 'done', description: "Log an activity (adds to today)" },
  { command: 'menu', description: 'Show the buttons' },
  { command: 'undo', description: 'Remove your last activity today' },
  { command: 'stats', description: 'Your streak, stats and debt' },
  { command: 'debts', description: 'Who owes what' },
  { command: 'pay', description: 'Record a penalty payment' },
  { command: 'pause', description: 'Pause penalties for N days' },
  { command: 'resume', description: 'End your pause' },
  { command: 'join', description: 'Start taking part' },
  { command: 'leave', description: 'Stop taking part' },
  { command: 'settings', description: 'Group settings' },
  { command: 'help', description: 'How the bot works' },
];

export const helpCommand = handle('help', async (ctx: Context) => {
  const group = ctx.chat ? await getGroupByTelegramId(BigInt(ctx.chat.id)) : null;
  const reminderHour = Number(process.env.REMINDER_HOUR ?? 21);

  const message = `
🏋️ <b>Habit Tracker Bot - Help</b>

This bot helps your group track daily activities and habits.

<b>📝 Every day:</b>
<b>/done &lt;activity&gt;</b> — log an activity; each one adds to your day
<i>Examples:</i> /done push ups 10, then later /done running 5km
<b>/done</b> on its own — pick from your recent activities
<b>/undo</b> — remove the last one you added today
<b>/menu</b> — all of this as buttons
Also works as a photo caption, or by replying to the evening reminder.

<b>📊 Progress:</b>
<b>/stats</b> — your streak, completion and debt
<b>/debts</b> — who owes what in the group
<b>/pay &lt;amount&gt;</b> — record a penalty payment, e.g. /pay 50

<b>🙋 Taking part:</b>
<b>/join</b> — start taking part (your first /done does this too)
<b>/pause &lt;days&gt;</b> — no penalties while you're away or ill
<b>/resume</b> — end a pause early
<b>/leave</b> — stop taking part

<b>⚙️ /settings</b> — penalty, timezone and day number (admins can change them)

<b>📋 Rules:</b>
• Log at least one activity a day; add as many as you like
• Reminder at ${reminderHour}:00 for anyone who hasn't logged
• Report at midnight for the day that just ended, weekly summary on Sunday
• Miss a day = ${getPenaltyAmount(group)} TJS penalty
• Pay penalties with /pay

<b>ℹ️ Note:</b>
This bot works only in group chats.
  `.trim();

  await ctx.reply(message, { parse_mode: 'HTML' });
});
