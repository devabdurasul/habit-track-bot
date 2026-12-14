/**
 * Self-check for the daily report rules. Wipes the database it runs on,
 * so it refuses anything whose DATABASE_URL doesn't contain "test".
 *
 *   DATABASE_URL=postgresql://.../habit_test npx prisma db push && npm test
 */
import assert from 'node:assert';
import prisma from './prisma/client';
import { generateDailyReport } from './services/reportService';
import { addDays, dateInTz, getTodayDate } from './utils/dates';

async function main() {
  assert(process.env.DATABASE_URL?.includes('test'), 'DATABASE_URL must point at a test database');

  // 20:00 UTC is already the next day in Dushanbe (UTC+5)
  assert.equal(dateInTz(new Date('2026-01-01T20:00:00Z')).toISOString(), '2026-01-02T00:00:00.000Z');

  await prisma.group.deleteMany();
  const today = getTodayDate();
  const [d1, d2] = [addDays(today, -2), addDays(today, -1)];
  const group = await prisma.group.create({ data: { telegramId: 1n, name: 'G', startDate: addDays(today, -5) } });
  const user = (name: string, joinedAt: Date) =>
    prisma.user.create({ data: { telegramId: BigInt(name.charCodeAt(0)), firstName: name, groupId: group.id, joinedAt } });
  const a = await user('A', addDays(today, -5));
  await user('B', addDays(today, -5));
  await user('C', new Date()); // joined after d1: not penalised for it
  await prisma.activityLog.create({ data: { userId: a.id, groupId: group.id, activityText: 'run', date: d1 } });

  const report = await generateDailyReport(group.id, d1, true);
  assert.deepEqual(report?.activeUsers.map(u => u.displayName), ['A']);
  assert.deepEqual(report?.missedUsers.map(u => u.displayName), ['B']);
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

  // Caught-up day with no activity at all: bot was down, nobody penalised
  assert.equal(await generateDailyReport(group.id, d2, true), null);
  assert.equal(await prisma.penalty.count(), 1);

  // A normal nightly run penalises everyone who missed, new joiner included
  const tonight = await generateDailyReport(group.id);
  assert.equal(tonight?.missedUsers.length, 3);
  assert.equal(await prisma.penalty.count(), 4);

  console.log('report checks passed');
}

main().finally(() => prisma.$disconnect()).catch(e => { console.error(e); process.exit(1); });
