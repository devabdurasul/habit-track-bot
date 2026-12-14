/**
 * /menu - the commands as buttons. A tap acts for whoever tapped.
 */

import { Context, InlineKeyboard } from 'grammy';
import logger from '../utils/logger';
import { handle } from './context';
import { logActivity, offerQuickPicks } from './done';
import { statsCommand } from './stats';
import { debtsCommand } from './debts';
import { helpCommand } from './help';
import { pauseFor, resumeCommand } from './membership';

/** The reminder message starts with this; replying to it logs an activity */
export const REMINDER_MARK = '⏰';

export const LOG_BUTTON = new InlineKeyboard().text('✅ Log activity', 'menu:log');

const MENU = new InlineKeyboard()
  .text('✅ Log activity', 'menu:log').text('📊 My stats', 'menu:stats').row()
  .text('💰 Debts', 'menu:debts').text('⏸ Pause', 'menu:pause').row()
  .text('▶️ Resume', 'menu:resume').text('❓ Help', 'menu:help');

const PAUSE_OPTIONS = new InlineKeyboard()
  .text('1 day', 'pause:1').text('3 days', 'pause:3').text('7 days', 'pause:7');

const MENU_ACTIONS: Record<string, (ctx: Context) => Promise<unknown>> = {
  log: offerQuickPicks,
  stats: statsCommand,
  debts: debtsCommand,
  resume: resumeCommand,
  help: helpCommand,
  pause: ctx =>
    ctx.reply(`⏸ ${ctx.from!.first_name}, pause for how long? (or /pause <days>)`, { reply_markup: PAUSE_OPTIONS }),
};

export const menuCommand = handle('menu', async (ctx: Context) => {
  await ctx.reply('🏋️ <b>Habit Tracker</b> — tap a button:', { parse_mode: 'HTML', reply_markup: MENU });
});

/** Every button tap lands here */
export async function onButton(ctx: Context) {
  const [kind, ...rest] = (ctx.callbackQuery?.data ?? '').split(':');

  try {
    if (kind === 'menu' && MENU_ACTIONS[rest[0]]) {
      await MENU_ACTIONS[rest[0]](ctx);
    } else if (kind === 'pause' && /^\d+$/.test(rest[0])) {
      await pauseFor(ctx, Number(rest[0]));
    } else if (kind === 'log') {
      // Quick-pick buttons belong to the person they were made for
      if (rest[0] !== String(ctx.from?.id)) {
        await ctx.answerCallbackQuery({ text: "These are someone else's buttons. Send /done to get yours." });
        return;
      }
      await logActivity(ctx, rest.slice(1).join(':'));
    }
  } catch (error) {
    logger.error(`Error handling button "${ctx.callbackQuery?.data}":`, error);
  }

  // Stop the button's loading spinner (ignore "query is too old")
  await ctx.answerCallbackQuery().catch(() => undefined);
}

/** A plain-text reply to the bot's reminder logs that text as an activity */
export function isReplyToReminder(ctx: Context): boolean {
  const message = ctx.message;
  const repliedTo = message?.reply_to_message;

  return Boolean(
    message?.text &&
    !message.text.startsWith('/') &&
    repliedTo?.from?.id === ctx.me.id &&
    repliedTo.text?.startsWith(REMINDER_MARK)
  );
}

export const replyLog = handle('done', async (ctx: Context) => {
  await logActivity(ctx, ctx.message!.text!.trim());
});
