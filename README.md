# 🏋️ Habit Track Bot

A Telegram group bot for daily habit/activity tracking with penalties for missed days.

## Features

- ✅ **Daily Activity Logging** - `/done` adds to your day; quick-pick buttons, photo captions, or a reply to the reminder
- 🔘 **Button Menu** - `/menu` shows the commands as buttons
- 🙋 **Join, Pause, Leave** - `/join`, `/pause 5` for holidays or illness, `/leave`
- 💰 **Penalty System** - automatic penalty for missed days (default 10 TJS)
- 💳 **Payments** - `/pay` on the payer's word, group board with `/debts`
- 📊 **Statistics** - streaks, completion and balance with `/stats`
- ⏰ **Evening Reminder** - tags everyone who hasn't logged yet (21:00)
- 📅 **Daily Reports** - at midnight for the day that just ended, with a leaderboard on Sundays
- ⚙️ **Per-group Settings** - penalty, timezone and day number with `/settings`

## Tech Stack

- Node.js + TypeScript
- grammY (Telegram Bot Framework)
- Prisma ORM
- PostgreSQL
- node-cron (Scheduling)
- Winston (Logging)

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Required variables:
- `BOT_TOKEN` - Your Telegram bot token from [@BotFather](https://t.me/BotFather)
- `DATABASE_URL` - PostgreSQL connection string

### 3. Setup Database

```bash
# Generate Prisma client
npm run db:generate

# Push schema to database
npm run db:push
```

### 4. Run the Bot

```bash
# Development mode
npm run dev

# Production mode
npm run build
npm start
```

## Commands

| Command | Description | Example |
|---------|-------------|---------|
| `/done <activity>` | Add an activity to today (joins you if needed) | `/done push ups 10` |
| `/done` | Pick from your recent activities | `/done` |
| `/undo` | Remove the last activity you added today | `/undo` |
| `/menu` | Show the commands as buttons | `/menu` |
| `/stats` | Your streak, completion and balance | `/stats` |
| `/debts` | Who owes what in the group | `/debts` |
| `/pay <amount>` | Record a penalty payment | `/pay 50` |
| `/join` | Start taking part | `/join` |
| `/pause <days>` | No penalties for N days, starting today | `/pause 5` |
| `/resume` | End a pause early | `/resume` |
| `/leave` | Stop taking part | `/leave` |
| `/settings` | Show settings; admins can change them | `/settings penalty 15` |
| `/help` | Show help message | `/help` |

## Project Structure

```
src/
├── bot.ts              # Entry point
├── commands/           # Command handlers (context.ts holds the shared plumbing)
├── services/           # Business logic
├── cron/               # Hourly job: reports, summaries, reminders
├── prisma/             # Database client
├── utils/              # Dates, HTML escaping, logger
└── report.check.ts     # Self-check (npm test, needs a test database)
```

## Database Schema

- **Group** - Telegram groups
- **User** - Users in groups
- **ActivityLog** - Daily activity records
- **Penalty** - Penalty records
- **Payment** - Payment records

## Daily Report Format

```
📊 Daily Sport Report for GROUP_NAME - Habit Builder

📅 Date: DD.MM.YYYY | #DAY1

Active:
✅ @username1: push ups 10
✅ @username2: ping-pong

Missed:
❌ @username3: -10 TJS
❌ @username4: -10 TJS
```

## Rules

1. Bot works **only in group chats**
2. You take part once you send `/join` or your first `/done`; `/leave` stops it, and so does leaving the Telegram group
3. At least one activity a day; each `/done` adds to that day, `/undo` removes the last one
4. The report for a day is sent at **00:00** (group timezone), right after the day ends
5. Missing a day = **penalty** (default 10 TJS), unless you are paused
6. Penalties accumulate until paid; payments are recorded on the payer's word
7. If the bot was down for a whole day, nobody is penalised for that day

## Testing

```bash
DATABASE_URL=postgresql://.../habit_test npx prisma db push
DATABASE_URL=postgresql://.../habit_test npm test
```

The self-check wipes the database it runs on, so it refuses any `DATABASE_URL` without "test" in it.

## License

MIT
