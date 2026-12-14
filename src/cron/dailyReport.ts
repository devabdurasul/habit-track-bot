/**
 * Hourly job: daily reports, weekly summaries and evening reminders.
 *
 * It runs every hour so each group follows its own timezone: a group's
 * report for a day goes out in the first run after that day ends
 * (00:00 its time), and its reminder at REMINDER_HOUR its time.
 */

import cron from 'node-cron';
import { Bot } from 'grammy';
import logger from '../utils/logger';
import prisma from '../prisma/client';
import { getAllGroups } from '../services/groupService';
import {
  generateDailyReport,
  formatReportMessage,
  formatWeeklySummary,
  getUsersToRemind,
} from '../services/reportService';
import { addDays, dateInTz, getTodayDate, hourInTz, isoDate } from '../utils/dates';
import { escapeHtml } from '../utils/html';
import { LOG_BUTTON, REMINDER_MARK } from '../commands/menu';

const PROCESS_START = new Date();
const REMINDER_HOUR = Number(process.env.REMINDER_HOUR ?? 21);

export function initDailyReportCron(bot: Bot) {
  // Cron format: second minute hour day-of-month month day-of-week
  cron.schedule('0 0 * * * *', async () => {
    await sendDailyReports(bot);
    await sendReminders(bot);
  });

  logger.info(`📅 Hourly job scheduled (reports at 00:00, reminders at ${REMINDER_HOUR}:00, group time)`);
}

/**
 * Send every group a report for each finished day since its last one,
 * so a day the bot missed is caught up. Safe to run at any time.
 */
export async function sendDailyReports(bot: Bot) {
  try {
    for (const group of await getAllGroups()) {
      try {
        const yesterday = addDays(getTodayDate(group.timezone), -1);

        // First run for this group: start counting from today
        if (!group.lastReportDate) {
          await prisma.group.update({ where: { id: group.id }, data: { lastReportDate: yesterday } });
          continue;
        }

        for (let date = addDays(group.lastReportDate, 1); date <= yesterday; date = addDays(date, 1)) {
          // If the bot only started after that day ended and nobody logged
          // anything, it was down all day: nobody is penalised
          const botWasDown = dateInTz(PROCESS_START, group.timezone) > date;
          const reportData = await generateDailyReport(group.id, date, botWasDown);

          if (!reportData) continue;

          const chatId = group.telegramId.toString();
          await bot.api.sendMessage(chatId, formatReportMessage(reportData), { parse_mode: 'HTML' });

          // Sunday's report is followed by the week's leaderboard
          const summary = date.getUTCDay() === 0 ? await formatWeeklySummary(group.id, date) : null;
          if (summary) {
            await bot.api.sendMessage(chatId, summary, { parse_mode: 'HTML' });
          }

          logger.info(`✅ Report for ${isoDate(date)} sent to group: ${group.name}`);
        }
      } catch (groupError) {
        // Log error but continue with other groups
        logger.error(`Failed to send report to group ${group.name}:`, groupError);
      }
    }
  } catch (error) {
    logger.error('Error in daily report job:', error);
  }
}

/**
 * At REMINDER_HOUR in each group's timezone, tag members who haven't logged yet
 */
export async function sendReminders(bot: Bot) {
  try {
    for (const group of await getAllGroups()) {
      try {
        if (hourInTz(group.timezone) !== REMINDER_HOUR) continue;

        const users = await getUsersToRemind(group);

        if (users.length === 0) continue;

        // People without a username can only be tagged by a link to their id
        const mentions = users.map(u =>
          u.username ? `@${u.username}` : `<a href="tg://user?id=${u.telegramId}">${escapeHtml(u.firstName)}</a>`
        );

        await bot.api.sendMessage(
          group.telegramId.toString(),
          `${REMINDER_MARK} <b>${24 - REMINDER_HOUR}h left today.</b> Not logged yet:\n${mentions.join(', ')}\n\n` +
            `Reply to this message with what you did, tap the button, or /pause if you're away.`,
          { parse_mode: 'HTML', reply_markup: LOG_BUTTON }
        );

        logger.info(`⏰ Reminder sent to group: ${group.name} (${users.length})`);
      } catch (groupError) {
        logger.error(`Failed to send reminder to group ${group.name}:`, groupError);
      }
    }
  } catch (error) {
    logger.error('Error in reminder job:', error);
  }
}
