/**
 * Habit Track Bot - Entry Point
 *
 * A Telegram group bot for daily habit/activity tracking.
 * Features:
 * - Daily activity logging with /done
 * - /join, /leave, /pause for who is tracked and when
 * - Penalty payments with /pay, group board with /debts
 * - Streaks and statistics with /stats
 * - Midnight reports, Sunday summaries and evening reminders
 */

import 'dotenv/config';
import { Bot, GrammyError, HttpError } from 'grammy';
import logger from './utils/logger';
import prisma from './prisma/client';
import {
  doneCommand,
  undoCommand,
  menuCommand,
  onButton,
  isReplyToReminder,
  replyLog,
  payCommand,
  statsCommand,
  debtsCommand,
  settingsCommand,
  joinCommand,
  leaveCommand,
  pauseCommand,
  resumeCommand,
  helpCommand,
  COMMAND_MENU,
} from './commands';
import { deactivateUsers } from './services/userService';
import { initDailyReportCron, sendDailyReports } from './cron';

// Validate environment variables
if (!process.env.BOT_TOKEN) {
  logger.error('BOT_TOKEN is not defined in environment variables');
  process.exit(1);
}

// Create bot instance
const bot = new Bot(process.env.BOT_TOKEN);

/**
 * Middleware: Check if message is from a group
 */
bot.use(async (ctx, next) => {
  // Log incoming updates (debug level)
  logger.debug(`Received update: ${ctx.update.update_id}`);

  await next();
});

/**
 * Register command handlers
 */
bot.command('done', doneCommand);
bot.command('undo', undoCommand);
bot.command('menu', menuCommand);
bot.command('pay', payCommand);
bot.command('stats', statsCommand);
bot.command('debts', debtsCommand);
bot.command('settings', settingsCommand);
bot.command('join', joinCommand);
bot.command('leave', leaveCommand);
bot.command('pause', pauseCommand);
bot.command('resume', resumeCommand);
bot.command('help', helpCommand);
bot.command('start', helpCommand); // /start shows help in groups

// A photo (or other media) captioned "/done ..." counts too
bot.on('message:caption').filter(ctx => /^\/done(@\w+)?(\s|$)/i.test(ctx.message.caption), doneCommand);

// Button taps from /menu, quick picks and the reminder
bot.on('callback_query:data', onButton);

// Replying to the reminder with plain text logs it
bot.on('message:text').filter(isReplyToReminder, replyLog);

/**
 * Someone who leaves the Telegram group stops being tracked.
 * If the bot itself is removed, everyone in that group does.
 */
bot.on('message:left_chat_member', async (ctx) => {
  const left = ctx.message.left_chat_member;
  const result = await deactivateUsers(BigInt(ctx.chat.id), left.id === ctx.me.id ? undefined : BigInt(left.id));
  logger.info(`Left chat ${ctx.chat.id}: ${left.first_name}, ${result.count} member(s) no longer tracked`);
});

/**
 * Error handling
 */
bot.catch((err) => {
  const ctx = err.ctx;
  logger.error(`Error while handling update ${ctx.update.update_id}:`);

  const e = err.error;

  if (e instanceof GrammyError) {
    logger.error('Error in request:', e.description);
  } else if (e instanceof HttpError) {
    logger.error('Could not contact Telegram:', e);
  } else {
    logger.error('Unknown error:', e);
  }
});

/**
 * Graceful shutdown handler
 */
async function shutdown(signal: string) {
  logger.info(`Received ${signal}. Shutting down gracefully...`);

  try {
    // Stop the bot
    await bot.stop();
    logger.info('Bot stopped');

    // Disconnect from database
    await prisma.$disconnect();
    logger.info('Database disconnected');

    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown:', error);
    process.exit(1);
  }
}

// Register shutdown handlers
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

/**
 * Start the bot
 */
async function main() {
  try {
    // Test database connection
    await prisma.$connect();
    logger.info('✅ Database connected');

    // Initialize cron jobs
    initDailyReportCron(bot);
    logger.info('✅ Cron jobs initialized');

    // Catch up reports for days the bot was down at report time
    await sendDailyReports(bot);

    // The command menu is a nicety: don't fail startup over it
    await bot.api
      .setMyCommands(COMMAND_MENU, { scope: { type: 'all_group_chats' } })
      .catch(e => logger.warn('Could not set the command menu:', e));

    // Start the bot
    logger.info('🚀 Starting Habit Track Bot...');

    // Get bot info
    const botInfo = await bot.api.getMe();
    logger.info(`🤖 Bot started: @${botInfo.username}`);

    // Start polling
    await bot.start({
      onStart: (botInfo) => {
        logger.info(`Bot @${botInfo.username} is running!`);
      },
    });
  } catch (error) {
    logger.error('Failed to start bot:', error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

// Run the bot
main();
