/**
 * Daily Report Cron Job
 * Runs at 23:59:30 every day to generate and send daily reports
 */

import cron from 'node-cron';
import { Bot } from 'grammy';
import logger from '../utils/logger';
import { getAllGroups } from '../services/groupService';
import { generateDailyReport, formatReportMessage } from '../services/reportService';
import { addDays, getTodayDate } from '../utils/dates';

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
 * Generate and send reports to all active groups.
 * Each group gets a report for every day since its last one, so a day
 * the bot missed (down at 23:59) is caught up. On startup pass
 * includeToday = false: today isn't over yet.
 */
export async function sendDailyReports(bot: Bot, includeToday = true) {
  try {
    const groups = await getAllGroups();
    const today = getTodayDate();
    const lastDay = includeToday ? today : addDays(today, -1);

    for (const group of groups) {
      // A group that has never been reported starts from today
      let date = group.lastReportDate ? addDays(group.lastReportDate, 1) : today;

      for (; date <= lastDay; date = addDays(date, 1)) {
        try {
          // Past days with no activity at all are skipped, not penalised
          const reportData = await generateDailyReport(group.id, date, date < today);

          if (!reportData) continue;

          await bot.api.sendMessage(group.telegramId.toString(), formatReportMessage(reportData), {
            parse_mode: 'HTML',
          });

          logger.info(`✅ Report for ${date.toISOString().slice(0, 10)} sent to group: ${group.name}`);
        } catch (groupError) {
          // Log error but continue with other days and groups
          logger.error(`Failed to send report to group ${group.name}:`, groupError);
        }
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
