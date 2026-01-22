# 🏋️ Habit Track Bot

A Telegram group bot for daily habit/activity tracking with penalties for missed days.

## Features

- ✅ **Daily Activity Logging** - Track your daily sports/activities with `/done`
- 💰 **Penalty System** - Automatic 10 TJS penalty for missed days
- 💳 **Payment Tracking** - Pay penalties with `/pay`
- 📊 **Statistics** - View your stats with `/stats`
- 📅 **Daily Reports** - Automated reports at 23:59:30 every day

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
| `/done <activity>` | Log your daily activity | `/done push ups 10` |
| `/pay <amount>` | Pay penalty debt | `/pay 50` |
| `/stats` | View your statistics | `/stats` |
| `/help` | Show help message | `/help` |

## Project Structure

```
src/
├── bot.ts              # Entry point
├── commands/           # Command handlers
│   ├── done.ts
│   ├── pay.ts
│   ├── stats.ts
│   └── help.ts
├── services/           # Business logic
│   ├── groupService.ts
│   ├── userService.ts
│   ├── activityService.ts
│   ├── penaltyService.ts
│   └── reportService.ts
├── cron/               # Scheduled jobs
│   └── dailyReport.ts
├── prisma/             # Database client
│   └── client.ts
└── utils/              # Utilities
    └── logger.ts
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

Active today:
✅ @username1: push ups 10
✅ @username2: ping-pong

Missed today:
❌ @username3: -10 TJS
❌ @username4: -10 TJS
```

## Rules

1. Bot works **only in group chats**
2. One activity per user per day (can update with new `/done`)
3. Daily report sent at **23:59:30** (Asia/Dushanbe timezone)
4. Missing a day = **10 TJS penalty**
5. Penalties accumulate until paid

## License

MIT
