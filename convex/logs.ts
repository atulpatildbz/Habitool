import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { packLogs } from "./packedLogs";

const MAX_ROWS = 8192;

/**
 * Full history, one row per log. Current clients use `getWindow`; this is for installed
 * older ones. Convex can't return an array of more than 8,192 items, and those clients go
 * blank when the query fails, so past that they get only the newest logs.
 */
export const get = query({
  args: {},
  handler: async (ctx: any) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const newestFirst = await ctx.db.query("logs")
      .withIndex("by_user", (q: any) => q.eq("userId", userId))
      .order("desc")
      .take(MAX_ROWS);
    return newestFirst.reverse();
  },
});

/**
 * The user's logs created in [from, to), packed (see packedLogs.ts). Clients subscribe to
 * several windows so that a change only re-reads and re-sends the one it falls in.
 */
export const getWindow = query({
  args: { from: v.optional(v.number()), to: v.optional(v.number()) },
  handler: async (ctx: any, { from, to }: any) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const logs = await ctx.db.query("logs")
      // Every Convex index ends with _creationTime, so by_user can be read as a time range.
      .withIndex("by_user", (q: any) => {
        let range = q.eq("userId", userId);
        if (from !== undefined) range = range.gte("_creationTime", from);
        if (to !== undefined) range = range.lt("_creationTime", to);
        return range;
      })
      .collect();
    return packLogs(logs);
  },
});

export const toggle = mutation({
  args: { habitId: v.id("habits"), date: v.string(), target: v.number() },
  handler: async (ctx: any, args: any) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const existing = await ctx.db.query("logs")
      .withIndex("by_habit_date", (q: any) => q.eq("habitId", args.habitId).eq("date", args.date))
      .first();

    if (existing) {
      const newValue = existing.value >= args.target ? 0 : args.target;
      if (newValue === 0) {
        await ctx.db.delete(existing._id);
      } else {
        await ctx.db.patch(existing._id, { value: newValue });
      }
    } else {
      await ctx.db.insert("logs", {
        userId,
        habitId: args.habitId,
        date: args.date,
        value: args.target,
      });
    }
  },
});

export const update = mutation({
  args: { habitId: v.id("habits"), date: v.string(), value: v.number() },
  handler: async (ctx: any, args: any) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const existing = await ctx.db.query("logs")
      .withIndex("by_habit_date", (q: any) => q.eq("habitId", args.habitId).eq("date", args.date))
      .first();

    if (existing) {
      if (args.value <= 0) {
        await ctx.db.delete(existing._id);
      } else {
        await ctx.db.patch(existing._id, { value: args.value });
      }
    } else if (args.value > 0) {
      await ctx.db.insert("logs", {
        userId,
        habitId: args.habitId,
        date: args.date,
        value: args.value,
      });
    }
  },
});
