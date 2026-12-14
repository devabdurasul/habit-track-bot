/**
 * Habit Track Bot - Entry Point
 *
 * A Telegram group bot for daily habit/activity tracking.
 * Features:
 * - Daily activity logging with /done
 * - Penalty payments with /pay
 * - Statistics with /stats
 * - Automated daily reports at 23:59:30
 */

import 'dotenv/config';
import { Bot, GrammyError, HttpError } from 'grammy';
import logger from './utils/logger';
import prisma from './prisma/client';
import { doneCommand, payCommand, statsCommand, helpCommand } from './commands';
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
bot.command('pay', payCommand);
bot.command('stats', statsCommand);
bot.command('help', helpCommand);
bot.command('start', helpCommand); // /start shows help in groups

/**
 * Handle unrecognized commands in groups
 */
bot.on('message:text', async (ctx) => {
  const text = ctx.message.text;

  // Only respond to commands (messages starting with /)
  if (text.startsWith('/') && ctx.chat.type !== 'private') {
    // Unknown command - show help hint
    await ctx.reply(
      '❓ Unknown command. Use /help to see available commands.',
      { reply_to_message_id: ctx.message.message_id }
    );
  }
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
    await sendDailyReports(bot, false);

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
