/**
 * Shared plumbing for command handlers
 */

import { Context } from 'grammy';
import logger from '../utils/logger';
import { findOrCreateGroup } from '../services/groupService';
import { findOrCreateUser, findUser } from '../services/userService';

/** Wrap a handler so a failure is logged and the user gets a reply */
export function handle(name: string, fn: (ctx: Context) => Promise<unknown>) {
  return async (ctx: Context) => {
    try {
      await fn(ctx);
    } catch (error) {
      logger.error(`Error in /${name} command:`, error);
      await ctx.reply('❌ Something went wrong. Please try again.');
    }
  };
}

/** Text after the command, e.g. "/done@MyBot push ups" -> "push ups" (works for photo captions too) */
export function commandArgs(ctx: Context): string {
  const text = ctx.message?.text ?? ctx.message?.caption ?? '';
  return text.replace(/^\/\w+(@\w+)?\s*/, '').trim();
}

/** The group this command was sent in, or null (with a reply) in a private chat */
export async function resolveGroup(ctx: Context) {
  if (!ctx.chat || !ctx.from || ctx.chat.type === 'private') {
    await ctx.reply('❌ This bot only works in group chats.');
    return null;
  }

  return findOrCreateGroup({ telegramId: BigInt(ctx.chat.id), name: ctx.chat.title });
}

/**
 * The group and the sender's record in it.
 * With `enrol` the sender joins (or rejoins) the group's tracking;
 * without it, someone who never joined gets a hint and null is returned.
 */
export async function resolveMember(ctx: Context, enrol = false) {
  const group = await resolveGroup(ctx);

  if (!group) return null;

  const from = ctx.from!;
  const telegramId = BigInt(from.id);
  const user = enrol
    ? await findOrCreateUser({
        telegramId,
        username: from.username,
        firstName: from.first_name,
        lastName: from.last_name,
        groupId: group.id,
      })
    : await findUser(telegramId, group.id);

  if (!user) {
    await ctx.reply("You're not taking part yet. Send /join, or log your first activity with /done.");
    return null;
  }

  return { group, user };
}
