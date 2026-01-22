/**
 * Daily Report Cron Job
 * Runs at 23:59:30 every day to generate and send daily reports
 */

import cron from 'node-cron';
import { Bot } from 'grammy';
import logger from '../utils/logger';
import { getAllGroups } from '../services/groupService';
import { generateDailyReport, formatReportMessage } from '../services/reportService';

/**
 * Initialize the daily report cron job
 * @param bot - The grammy bot instance
 */
export function initDailyReportCron(bot: Bot) {
  // Schedule: 23:59:30 every day
  // Cron format: second minute hour day-of-month month day-of-week
  const cronExpression = '30 59 23 * * *';

  cron.schedule(cronExpression, async () => {
    logger.info('🕐 Starting daily report generation...');
    await sendDailyReports(bot);
  }, {
    timezone: process.env.DEFAULT_TIMEZONE || 'Asia/Dushanbe',
  });

  logger.info(`📅 Daily report cron scheduled at 23:59:30 (${process.env.DEFAULT_TIMEZONE || 'Asia/Dushanbe'})`);
}

/**
 * Generate and send reports to all active groups
 */
export async function sendDailyReports(bot: Bot) {
  try {
    // Get all groups
    const groups = await getAllGroups();

    if (groups.length === 0) {
      logger.info('No groups found, skipping daily reports');
      return;
    }

    logger.info(`Generating reports for ${groups.length} group(s)...`);

    for (const group of groups) {
      try {
        // Skip groups with no users
        if (group.users.length === 0) {
          logger.debug(`Skipping group ${group.name} - no users`);
          continue;
        }

        // Generate report data
        const reportData = await generateDailyReport(group.id);

        if (!reportData) {
          logger.warn(`Could not generate report for group ${group.name}`);
          continue;
        }

        // Format the message
        const message = formatReportMessage(reportData);

        // Send to the group
        await bot.api.sendMessage(group.telegramId.toString(), message, {
          parse_mode: 'HTML',
        });

        logger.info(`✅ Daily report sent to group: ${group.name}`);
      } catch (groupError) {
        // Log error but continue with other groups
        logger.error(`Failed to send report to group ${group.name}:`, groupError);
      }
    }

    logger.info('📊 Daily report generation completed');
  } catch (error) {
    logger.error('Error in daily report cron:', error);
  }
}

/**
 * Manually trigger daily report for a specific group
 * Useful for testing or manual report generation
 */
export async function sendReportToGroup(bot: Bot, telegramGroupId: bigint) {
  try {
    const groups = await getAllGroups();
    const group = groups.find(g => g.telegramId === telegramGroupId);

    if (!group) {
      logger.error(`Group not found: ${telegramGroupId}`);
      return false;
    }

    const reportData = await generateDailyReport(group.id);

    if (!reportData) {
      logger.error(`Could not generate report for group ${group.name}`);
      return false;
    }

    const message = formatReportMessage(reportData);

    await bot.api.sendMessage(group.telegramId.toString(), message, {
      parse_mode: 'HTML',
    });

    logger.info(`Manual report sent to group: ${group.name}`);
    return true;
  } catch (error) {
    logger.error('Error sending manual report:', error);
    return false;
  }
}
