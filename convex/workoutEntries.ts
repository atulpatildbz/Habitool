import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  entryStateValidator,
  exerciseModalityValidator,
  itemOriginValidator,
  loadModeValidator,
  loadSupportValidator,
  loadUnitValidator,
  prescriptionsValidator,
  workoutSectionValidator,
} from "./schema";
import {
  getOwnedByClientId,
  requireOwnedDay,
  requireOwnedItem,
  requireOwnedSet,
  requireWorkoutUser,
  withoutSystemFields,
} from "./workoutAccess";

const itemPayload = {
  clientId: v.string(),
  dayClientId: v.string(),
  sourceItemId: v.optional(v.string()),
  exerciseId: v.string(),
  name: v.string(),
  modality: exerciseModalityValidator,
  loadSupport: loadSupportValidator,
  unilateral: v.optional(v.boolean()),
  sections: v.object({
    full: v.optional(workoutSectionValidator),
    short: v.optional(workoutSectionValidator),
    snacks: v.optional(workoutSectionValidator),
  }),
  origin: itemOriginValidator,
  prescriptions: prescriptionsValidator,
  state: entryStateValidator,
  note: v.string(),
  createdAt: v.number(),
  updatedAt: v.number(),
  writeId: v.string(),
};

const setPayload = {
  clientId: v.string(),
  dayClientId: v.string(),
  itemClientId: v.string(),
  order: v.number(),
  state: entryStateValidator,
  reps: v.optional(v.number()),
  durationSeconds: v.optional(v.number()),
  load: v.optional(v.number()),
  loadUnit: loadUnitValidator,
  loadMode: loadModeValidator,
  createdAt: v.number(),
  updatedAt: v.number(),
  writeId: v.string(),
};

const personalExercisePayload = {
  clientId: v.string(),
  name: v.string(),
  modality: exerciseModalityValidator,
  loadSupport: loadSupportValidator,
  unilateral: v.optional(v.boolean()),
  createdAt: v.number(),
  updatedAt: v.number(),
  writeId: v.string(),
};

function assertFiniteNonNegative(value: number | undefined, field: string) {
  if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
    throw new Error(`${field} must be finite and non-negative`);
  }
}

export const upsertItem = mutation({
  args: itemPayload,
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    await requireOwnedDay(ctx, userId, args.dayClientId);
    const existing = await getOwnedByClientId(ctx, "workoutItems", userId, args.clientId);
    if (existing) {
      if (existing.dayClientId !== args.dayClientId) throw new Error("Workout item parent cannot change");
      await ctx.db.replace(existing._id, { userId, ...args });
    } else {
      await ctx.db.insert("workoutItems", { userId, ...args });
    }
    return args.clientId;
  },
});

export const upsertSet = mutation({
  args: setPayload,
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    if (!Number.isSafeInteger(args.order) || args.order < 1) throw new Error("order must be a positive integer");
    assertFiniteNonNegative(args.reps, "reps");
    assertFiniteNonNegative(args.durationSeconds, "durationSeconds");
    assertFiniteNonNegative(args.load, "load");
    const item = await requireOwnedItem(ctx, userId, args.itemClientId);
    if (item.dayClientId !== args.dayClientId) throw new Error("Workout set parents do not match");
    const existing = await getOwnedByClientId(ctx, "workoutSets", userId, args.clientId);
    if (existing) {
      if (existing.dayClientId !== args.dayClientId || existing.itemClientId !== args.itemClientId) {
        throw new Error("Workout set parents cannot change");
      }
      await ctx.db.replace(existing._id, { userId, ...args });
    } else {
      await ctx.db.insert("workoutSets", { userId, ...args });
    }
    return args.clientId;
  },
});

export const upsertPersonalExercise = mutation({
  args: personalExercisePayload,
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    const name = args.name.trim();
    if (!name) throw new Error("Personal exercise name is required");
    const payload = { ...args, name };
    const existing = await getOwnedByClientId(ctx, "workoutPersonalExercises", userId, args.clientId);
    if (existing) {
      await ctx.db.replace(existing._id, { userId, ...payload });
    } else {
      await ctx.db.insert("workoutPersonalExercises", { userId, ...payload });
    }
    return args.clientId;
  },
});

export const removeItem = mutation({
  args: { itemClientId: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    const item = await requireOwnedItem(ctx, userId, args.itemClientId);
    const sets = await ctx.db
      .query("workoutSets")
      .withIndex("by_user_item", (q) => q.eq("userId", userId).eq("itemClientId", item.clientId))
      .collect();
    for (const set of sets) await ctx.db.delete(set._id);
    await ctx.db.delete(item._id);
    return { deletedItemClientId: item.clientId, deletedSets: sets.length };
  },
});

export const removeSet = mutation({
  args: { setClientId: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    const set = await requireOwnedSet(ctx, userId, args.setClientId);
    await ctx.db.delete(set._id);
    return set.clientId;
  },
});

export const removePersonalExercise = mutation({
  args: { clientId: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    const exercise = await getOwnedByClientId(ctx, "workoutPersonalExercises", userId, args.clientId);
    if (!exercise) return false;
    await ctx.db.delete(exercise._id);
    return true;
  },
});

export const dayDetail = query({
  args: { dayClientId: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    const day = await requireOwnedDay(ctx, userId, args.dayClientId);
    const [items, sets] = await Promise.all([
      ctx.db.query("workoutItems").withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId)).collect(),
      ctx.db.query("workoutSets").withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId)).collect(),
    ]);
    return {
      day: withoutSystemFields(day),
      items: items.map(withoutSystemFields),
      sets: sets.map(withoutSystemFields),
    };
  },
});
