/**
 * Self-check for the report, pause/leave, streak and debt rules. Wipes the
 * database it runs on, so it refuses anything whose DATABASE_URL doesn't
 * contain "test".
 *
 *   DATABASE_URL=postgresql://.../habit_test npx prisma db push && npm test
 */
import assert from 'node:assert';
import prisma from './prisma/client';
import { formatWeeklySummary, generateDailyReport, getUsersToRemind } from './services/reportService';
import {
  computeStreaks,
  formatActivity,
  getRecentActivities,
  recordActivity,
  undoLastActivity,
} from './services/activityService';
import { calculateDayNumber } from './services/groupService';
import { getGroupDebts, recordPayment } from './services/penaltyService';
import { addDays, dateInTz, getTodayDate, hourInTz } from './utils/dates';

async function main() {
  assert(process.env.DATABASE_URL?.includes('test'), 'DATABASE_URL must point at a test database');

  // 20:00 UTC is already the next day, 01:00, in Dushanbe (UTC+5)
  const evening = new Date('2026-01-01T20:00:00Z');
  assert.equal(dateInTz(evening, 'Asia/Dushanbe').toISOString(), '2026-01-02T00:00:00.000Z');
  assert.equal(dateInTz(evening, 'UTC').toISOString(), '2026-01-01T00:00:00.000Z');
  assert.equal(hourInTz('Asia/Dushanbe', evening), 1);

  const today = getTodayDate();
  const day = (n: number) => addDays(today, n);

  // Streaks: 2 days, a gap, then 3 days ending today
  const dates = [day(-5), day(-4), day(-2), day(-1), day(0)];
  assert.deepEqual(computeStreaks(dates, today), { current: 3, longest: 3 });
  assert.deepEqual(computeStreaks(dates, day(1)), { current: 3, longest: 3 }); // not logged yet today
  assert.deepEqual(computeStreaks(dates, day(2)), { current: 0, longest: 3 });
  assert.deepEqual(computeStreaks([], today), { current: 0, longest: 0 });

  await prisma.group.deleteMany();
  const [d1, d2] = [day(-2), day(-1)];
  const group = await prisma.group.create({ data: { telegramId: 1n, name: 'G', startDate: day(-5) } });
  const user = (name: string, joinedAt: Date, extra = {}) =>
    prisma.user.create({
      data: { telegramId: BigInt(name.charCodeAt(0)), firstName: name, groupId: group.id, joinedAt, ...extra },
    });
  const a = await user('A', day(-5));
  const b = await user('B', day(-5));
  await user('C', new Date()); // joined after d1: not penalised for it
  await user('P', day(-5), { pausedUntil: today }); // paused through today
  await user('L', day(-5), { active: false }); // left
  // A second /done adds to the day; undo takes the last one off again
  assert.equal((await recordActivity(a.id, group.id, 'push ups', d1)).created, true);
  assert.deepEqual(await recordActivity(a.id, group.id, 'typo', d1), { created: false, text: 'push ups\ntypo' });
  assert.deepEqual(await undoLastActivity(a.id, group.id, d1), { removed: 'typo', remaining: 'push ups' });
  await recordActivity(a.id, group.id, 'run 5km', d1);
  assert.equal(formatActivity('push ups\nrun 5km'), 'push ups · run 5km');
  assert.deepEqual(await getRecentActivities(a.id), ['run 5km', 'push ups']);

  // Undoing a day's only activity empties the day
  await recordActivity(b.id, group.id, 'oops', d1);
  assert.deepEqual(await undoLastActivity(b.id, group.id, d1), { removed: 'oops', remaining: '' });
  assert.equal(await undoLastActivity(b.id, group.id, d1), null);

  // Day numbers: START_DAY_OFFSET by default, the group's own offset when set
  assert.equal(calculateDayNumber(group, d1), 4);
  assert.equal(calculateDayNumber({ ...group, dayOffset: 500 }, d1), 503);

  const report = await generateDailyReport(group.id, d1, true);
  assert.deepEqual(report?.activeUsers, [{ displayName: 'A', activityText: 'push ups · run 5km' }]);
  assert.deepEqual(report?.missedUsers.map(u => u.displayName), ['B']);
  assert.deepEqual(report?.pausedUsers, ['P']);
  assert.equal(report?.dayNumber, 4);
  assert.equal(await prisma.penalty.count(), 1);

  // Same day again: no second penalty
  assert.equal(await generateDailyReport(group.id, d1), null);
  assert.equal(await prisma.penalty.count(), 1);

  // Two runs at the same moment: only one issues penalties
  await prisma.penalty.deleteMany();
  await prisma.group.update({ where: { id: group.id }, data: { lastReportDate: null } });
  const both = await Promise.all([generateDailyReport(group.id, d1), generateDailyReport(group.id, d1)]);
  assert.equal(both.filter(Boolean).length, 1);
  assert.equal(await prisma.penalty.count(), 1);

  // Caught-up day with no activity at all: bot was down, nobody penalised,
  // but the day is closed so it isn't looked at again
  assert.equal(await generateDailyReport(group.id, d2, true), null);
  assert.equal(await prisma.penalty.count(), 1);
  assert.deepEqual((await prisma.group.findUnique({ where: { id: group.id } }))?.lastReportDate, d2);

  // Reminder: everyone active who hasn't logged today, except the paused one
  assert.deepEqual((await getUsersToRemind(group)).map(u => u.firstName), ['A', 'B', 'C']);

  // A normal run penalises everyone who missed (new joiner included) at the
  // group's own penalty, and skips the paused and the one who left
  await prisma.group.update({ where: { id: group.id }, data: { penaltyAmount: 15 } });
  const tonight = await generateDailyReport(group.id);
  assert.deepEqual(tonight?.missedUsers, ['A', 'B', 'C'].map(displayName => ({ displayName, penalty: 15 })));
  assert.deepEqual(tonight?.pausedUsers, ['P']);
  assert.equal(await prisma.penalty.count(), 4);

  // Debts board: B owes 10 + 15, paid 5
  await recordPayment(b.id, 5);
  const debts = new Map((await getGroupDebts(group.id)).map(r => [r.user.firstName, r]));
  assert.equal(debts.get('B')?.debt, 20);
  assert.equal(debts.get('B')?.paid, 5);
  assert.equal(debts.get('A')?.debt, 15);
  assert.equal(debts.get('P')?.debt, 0);

  // Weekly summary: A logged one day this week and leads
  const summary = await formatWeeklySummary(group.id, today);
  assert.match(summary ?? '', /🥇 A — 1\/7/);
  assert.doesNotMatch(summary ?? '', /L —/);

  console.log('report checks passed');
}

main().finally(() => prisma.$disconnect()).catch(e => { console.error(e); process.exit(1); });
