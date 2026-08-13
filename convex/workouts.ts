import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  loadUnitValidator,
  programDayValidator,
  programSnapshotValidator,
  workoutDayStatusValidator,
  workoutPathValidator,
} from "./schema";
import {
  getOwnedByClientId,
  requireOwnedByClientId,
  requireOwnedDay,
  requireWorkoutUser,
  withoutSystemFields,
} from "./workoutAccess";
import { getUnresolvedWorkoutItemIds } from "./workoutFinalization";

const settingsPayload = {
  clientId: v.string(),
  loadUnit: loadUnitValidator,
  updatedAt: v.number(),
  writeId: v.string(),
};

const sequencePayload = {
  clientId: v.string(),
  programId: v.string(),
  programVersion: v.string(),
  programSnapshot: programSnapshotValidator,
  startingPosition: v.number(),
  completedSteps: v.number(),
  lastAdvancedLocalDate: v.optional(v.string()),
  status: v.union(v.literal("active"), v.literal("retired")),
  createdAt: v.number(),
  updatedAt: v.number(),
  writeId: v.string(),
};

const dayPayload = {
  clientId: v.string(),
  sequenceClientId: v.string(),
  sequenceStep: v.number(),
  localDate: v.string(),
  planDaySnapshot: programDayValidator,
  selectedPathId: workoutPathValidator,
  status: workoutDayStatusValidator,
  dayNote: v.string(),
  skipReason: v.optional(v.string()),
  startedAt: v.optional(v.number()),
  timerStartedAt: v.optional(v.number()),
  elapsedSeconds: v.number(),
  mainFinished: v.boolean(),
  snackFinished: v.boolean(),
  completedAt: v.optional(v.number()),
  advanced: v.boolean(),
  createdAt: v.number(),
  updatedAt: v.number(),
  writeId: v.string(),
};

function assertNonNegativeInteger(value: number, field: string) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${field} must be a non-negative integer`);
}

function assertLocalDate(value: string, field = "localDate") {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${field} must use yyyy-MM-dd`);
}

async function loadDayBundle(
  ctx: Parameters<typeof requireOwnedDay>[0],
  userId: Id<"users">,
  day: Doc<"workoutDays">,
) {
  const items = await ctx.db
    .query("workoutItems")
    .withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId))
    .collect();
  const sets = await ctx.db
    .query("workoutSets")
    .withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId))
    .collect();
  return {
    day: withoutSystemFields(day),
    items: items.map(withoutSystemFields),
    sets: sets.map(withoutSystemFields),
  };
}

async function priorPerformanceForItems(
  ctx: Parameters<typeof requireOwnedDay>[0],
  userId: Id<"users">,
  items: Doc<"workoutItems">[],
  beforeDate?: string,
) {
  const results = await Promise.all(items.map(async (item) => {
    const candidates = await ctx.db
      .query("workoutItems")
      .withIndex("by_user_exercise", (q) => q.eq("userId", userId).eq("exerciseId", item.exerciseId))
      .order("desc")
      .take(25);
    const prior = candidates.find((candidate) =>
      candidate.clientId !== item.clientId &&
      candidate.state === "completed" &&
      (!beforeDate || candidate.dayClientId !== item.dayClientId)
    );
    if (!prior) return null;
    const priorDay = await getOwnedByClientId(ctx, "workoutDays", userId, prior.dayClientId);
    if (!priorDay || (beforeDate && priorDay.localDate >= beforeDate)) return null;
    const sets = await ctx.db
      .query("workoutSets")
      .withIndex("by_user_item", (q) => q.eq("userId", userId).eq("itemClientId", prior.clientId))
      .collect();
    return {
      exerciseId: item.exerciseId,
      dayClientId: prior.dayClientId,
      localDate: priorDay.localDate,
      item: withoutSystemFields(prior),
      sets: sets.map(withoutSystemFields),
    };
  }));
  return results.filter((value): value is NonNullable<typeof value> => value !== null);
}

export const bootstrap = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireWorkoutUser(ctx);
    const [settingsRows, activeSequences, personalExercises] = await Promise.all([
      ctx.db.query("workoutSettings").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("workoutSequences").withIndex("by_user_status", (q) => q.eq("userId", userId).eq("status", "active")).collect(),
      ctx.db.query("workoutPersonalExercises").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
    ]);
    const activeSequence = activeSequences.sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
    let currentDay: Doc<"workoutDays"> | null = null;
    if (activeSequence) {
      const sequenceDays = await ctx.db
        .query("workoutDays")
        .withIndex("by_user_sequence", (q) => q.eq("userId", userId).eq("sequenceClientId", activeSequence.clientId))
        .collect();
      currentDay = sequenceDays
        .filter((day) => !day.advanced && day.status !== "completed" && day.status !== "skipped")
        .sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
    }
    let bundle = null;
    let priorPerformance: Awaited<ReturnType<typeof priorPerformanceForItems>> = [];
    if (currentDay) {
      bundle = await loadDayBundle(ctx, userId, currentDay);
      const rawItems = await ctx.db
        .query("workoutItems")
        .withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", currentDay.clientId))
        .collect();
      priorPerformance = await priorPerformanceForItems(ctx, userId, rawItems, currentDay.localDate);
    }
    return {
      settings: settingsRows.sort((a, b) => b.updatedAt - a.updatedAt)[0]
        ? withoutSystemFields(settingsRows.sort((a, b) => b.updatedAt - a.updatedAt)[0])
        : null,
      activeSequence: activeSequence ? withoutSystemFields(activeSequence) : null,
      currentDay: bundle,
      personalExercises: personalExercises.map(withoutSystemFields),
      priorPerformance,
    };
  },
});

export const upsertSettings = mutation({
  args: settingsPayload,
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    const existing = await getOwnedByClientId(ctx, "workoutSettings", userId, args.clientId);
    if (existing) {
      await ctx.db.replace(existing._id, { userId, ...args });
    } else {
      await ctx.db.insert("workoutSettings", { userId, ...args });
    }
    return args.clientId;
  },
});

export const upsertSequence = mutation({
  args: sequencePayload,
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    assertNonNegativeInteger(args.startingPosition, "startingPosition");
    assertNonNegativeInteger(args.completedSteps, "completedSteps");
    if (args.startingPosition >= args.programSnapshot.days.length) throw new Error("startingPosition is outside the program");
    if (args.lastAdvancedLocalDate) assertLocalDate(args.lastAdvancedLocalDate, "lastAdvancedLocalDate");
    const existing = await getOwnedByClientId(ctx, "workoutSequences", userId, args.clientId);
    if (existing) {
      if (
        args.programId !== existing.programId ||
        args.programVersion !== existing.programVersion ||
        args.startingPosition !== existing.startingPosition ||
        args.createdAt !== existing.createdAt ||
        JSON.stringify(args.programSnapshot) !== JSON.stringify(existing.programSnapshot)
      ) {
        throw new Error("Workout sequence identity and program snapshot are immutable");
      }
      if (
        args.completedSteps !== existing.completedSteps ||
        args.lastAdvancedLocalDate !== existing.lastAdvancedLocalDate
      ) {
        throw new Error("Sequence progress can only change through finishDay or skipDay");
      }
      await ctx.db.replace(existing._id, { userId, ...args });
    } else {
      if (args.completedSteps !== 0 || args.lastAdvancedLocalDate !== undefined) {
        throw new Error("A new workout sequence must start at step zero");
      }
      await ctx.db.insert("workoutSequences", { userId, ...args });
    }
    return args.clientId;
  },
});

export const upsertDay = mutation({
  args: dayPayload,
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    assertNonNegativeInteger(args.sequenceStep, "sequenceStep");
    assertLocalDate(args.localDate);
    const sequence = await requireOwnedByClientId(ctx, "workoutSequences", userId, args.sequenceClientId);
    if (sequence.status !== "active" && !args.advanced) throw new Error("Cannot open a day on a retired sequence");
    if (!args.advanced && sequence.lastAdvancedLocalDate === args.localDate) {
      throw new Error("The workout sequence has already advanced on this local date");
    }
    const sameDateDays = await ctx.db
      .query("workoutDays")
      .withIndex("by_user_date", (q) => q.eq("userId", userId).eq("localDate", args.localDate))
      .collect();
    if (sameDateDays.some((day) => day.clientId !== args.clientId)) {
      throw new Error("A workout day already exists for this local date");
    }
    if (!args.advanced && args.sequenceStep !== sequence.completedSteps) {
      throw new Error("Workout day does not match the current sequence step");
    }
    const expectedPlanDay = sequence.programSnapshot.days[
      (sequence.startingPosition + args.sequenceStep) % sequence.programSnapshot.days.length
    ];
    if (!expectedPlanDay || expectedPlanDay.id !== args.planDaySnapshot.id) {
      throw new Error("Workout day snapshot does not match the sequence step");
    }
    const existing = await getOwnedByClientId(ctx, "workoutDays", userId, args.clientId);
    if (existing) {
      if (
        existing.sequenceClientId !== args.sequenceClientId ||
        existing.sequenceStep !== args.sequenceStep ||
        existing.localDate !== args.localDate ||
        existing.createdAt !== args.createdAt ||
        JSON.stringify(existing.planDaySnapshot) !== JSON.stringify(args.planDaySnapshot)
      ) {
        throw new Error("Workout day parent, date, step, and plan snapshot are immutable");
      }
      if (existing.advanced) {
        if (
          !args.advanced ||
          args.status !== existing.status ||
          args.completedAt !== existing.completedAt ||
          args.skipReason !== existing.skipReason
        ) {
          throw new Error("Finalized workout lifecycle fields are immutable");
        }
      } else if (args.advanced) {
        throw new Error("Use finishDay or skipDay to advance a workout day");
      }
      await ctx.db.replace(existing._id, { userId, ...args });
    } else {
      if (args.advanced || args.status === "completed" || args.status === "skipped") {
        throw new Error("Use finishDay or skipDay to finalize a workout day");
      }
      await ctx.db.insert("workoutDays", { userId, ...args });
    }
    return args.clientId;
  },
});

export const historyRange = query({
  args: { from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    assertLocalDate(args.from, "from");
    assertLocalDate(args.to, "to");
    if (args.from > args.to) throw new Error("from must not be after to");
    const days = await ctx.db
      .query("workoutDays")
      .withIndex("by_user_date", (q) => q.eq("userId", userId).gte("localDate", args.from).lte("localDate", args.to))
      .collect();
    return await Promise.all(days.map(async (day) => {
      const [items, sets] = await Promise.all([
        ctx.db.query("workoutItems").withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId)).collect(),
        ctx.db.query("workoutSets").withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId)).collect(),
      ]);
      return {
        clientId: day.clientId,
        sequenceClientId: day.sequenceClientId,
        sequenceStep: day.sequenceStep,
        localDate: day.localDate,
        planDayId: day.planDaySnapshot.id,
        planDayName: day.planDaySnapshot.name,
        selectedPathId: day.selectedPathId,
        status: day.status,
        completedAt: day.completedAt,
        completedItemCount: items.filter((item) => item.state === "completed").length,
        completedSetCount: sets.filter((set) => set.state === "completed").length,
        updatedAt: day.updatedAt,
      };
    }));
  },
});

export const dayDetail = query({
  args: { dayClientId: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    const day = await requireOwnedDay(ctx, userId, args.dayClientId);
    const bundle = await loadDayBundle(ctx, userId, day);
    const rawItems = await ctx.db
      .query("workoutItems")
      .withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId))
      .collect();
    return { ...bundle, priorPerformance: await priorPerformanceForItems(ctx, userId, rawItems, day.localDate) };
  },
});

export const finalizeDay = mutation({
  args: {
    dayClientId: v.string(),
    outcome: v.union(v.literal("completed"), v.literal("skipped")),
    localDate: v.string(),
    completedAt: v.number(),
    skipReason: v.optional(v.string()),
    writeId: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    assertLocalDate(args.localDate);
    const day = await requireOwnedDay(ctx, userId, args.dayClientId);
    const sequence = await requireOwnedByClientId(ctx, "workoutSequences", userId, day.sequenceClientId);
    if (day.advanced) {
      return { dayClientId: day.clientId, completedSteps: sequence.completedSteps, alreadyFinalized: true };
    }
    if (sequence.status !== "active" || sequence.completedSteps !== day.sequenceStep) {
      throw new Error("Workout sequence has moved");
    }
    if (sequence.lastAdvancedLocalDate === args.localDate) {
      throw new Error("The workout sequence has already advanced on this local date");
    }
    const sameDateDays = await ctx.db
      .query("workoutDays")
      .withIndex("by_user_date", (q) => q.eq("userId", userId).eq("localDate", args.localDate))
      .collect();
    if (sameDateDays.some((other) => other.clientId !== day.clientId && other.sequenceClientId === sequence.clientId && other.advanced)) {
      throw new Error("The workout sequence has already advanced on this local date");
    }
    if (args.outcome === "completed") {
      const [items, sets] = await Promise.all([
        ctx.db
          .query("workoutItems")
          .withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId))
          .collect(),
        ctx.db
          .query("workoutSets")
          .withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId))
          .collect(),
      ]);
      const unresolved = getUnresolvedWorkoutItemIds(
        items,
        sets,
        day.selectedPathId,
        day.planDaySnapshot.paths[day.selectedPathId],
      );
      if (unresolved.length > 0) throw new Error(`${unresolved.length} unresolved workout items remain`);
    }
    await ctx.db.patch(day._id, {
      status: args.outcome,
      skipReason: args.outcome === "skipped" ? args.skipReason : undefined,
      completedAt: args.completedAt,
      advanced: true,
      updatedAt: args.completedAt,
      writeId: args.writeId,
    });
    await ctx.db.patch(sequence._id, {
      completedSteps: sequence.completedSteps + 1,
      lastAdvancedLocalDate: args.localDate,
      updatedAt: args.completedAt,
      writeId: args.writeId,
    });
    return { dayClientId: day.clientId, completedSteps: sequence.completedSteps + 1, alreadyFinalized: false };
  },
});

export const finishDay = mutation({
  args: { dayClientId: v.string(), localDate: v.string(), completedAt: v.number(), writeId: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    assertLocalDate(args.localDate);
    const day = await requireOwnedDay(ctx, userId, args.dayClientId);
    const sequence = await requireOwnedByClientId(ctx, "workoutSequences", userId, day.sequenceClientId);
    if (day.advanced) return { dayClientId: day.clientId, completedSteps: sequence.completedSteps, alreadyFinalized: true };
    if (sequence.status !== "active" || sequence.completedSteps !== day.sequenceStep) throw new Error("Workout sequence has moved");
    if (sequence.lastAdvancedLocalDate === args.localDate) throw new Error("The workout sequence has already advanced on this local date");
    const sameDateDays = await ctx.db.query("workoutDays").withIndex("by_user_date", (q) => q.eq("userId", userId).eq("localDate", args.localDate)).collect();
    if (sameDateDays.some((other) => other.clientId !== day.clientId && other.advanced)) throw new Error("A workout day has already advanced on this local date");
    const [items, sets] = await Promise.all([
      ctx.db.query("workoutItems").withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId)).collect(),
      ctx.db.query("workoutSets").withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId)).collect(),
    ]);
    const unresolved = getUnresolvedWorkoutItemIds(
      items,
      sets,
      day.selectedPathId,
      day.planDaySnapshot.paths[day.selectedPathId],
    );
    if (unresolved.length) throw new Error(`${unresolved.length} unresolved workout items remain`);
    await ctx.db.patch(day._id, { status: "completed", completedAt: args.completedAt, advanced: true, updatedAt: args.completedAt, writeId: args.writeId });
    await ctx.db.patch(sequence._id, { completedSteps: sequence.completedSteps + 1, lastAdvancedLocalDate: args.localDate, updatedAt: args.completedAt, writeId: args.writeId });
    return { dayClientId: day.clientId, completedSteps: sequence.completedSteps + 1, alreadyFinalized: false };
  },
});

export const skipDay = mutation({
  args: { dayClientId: v.string(), localDate: v.string(), completedAt: v.number(), skipReason: v.optional(v.string()), writeId: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    assertLocalDate(args.localDate);
    const day = await requireOwnedDay(ctx, userId, args.dayClientId);
    const sequence = await requireOwnedByClientId(ctx, "workoutSequences", userId, day.sequenceClientId);
    if (day.advanced) return { dayClientId: day.clientId, completedSteps: sequence.completedSteps, alreadyFinalized: true };
    if (sequence.status !== "active" || sequence.completedSteps !== day.sequenceStep) throw new Error("Workout sequence has moved");
    if (sequence.lastAdvancedLocalDate === args.localDate) throw new Error("The workout sequence has already advanced on this local date");
    const sameDateDays = await ctx.db.query("workoutDays").withIndex("by_user_date", (q) => q.eq("userId", userId).eq("localDate", args.localDate)).collect();
    if (sameDateDays.some((other) => other.clientId !== day.clientId && other.advanced)) throw new Error("A workout day has already advanced on this local date");
    await ctx.db.patch(day._id, { status: "skipped", skipReason: args.skipReason, completedAt: args.completedAt, advanced: true, updatedAt: args.completedAt, writeId: args.writeId });
    await ctx.db.patch(sequence._id, { completedSteps: sequence.completedSteps + 1, lastAdvancedLocalDate: args.localDate, updatedAt: args.completedAt, writeId: args.writeId });
    return { dayClientId: day.clientId, completedSteps: sequence.completedSteps + 1, alreadyFinalized: false };
  },
});

export const deleteDay = mutation({
  args: { dayClientId: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireWorkoutUser(ctx);
    const day = await requireOwnedDay(ctx, userId, args.dayClientId);
    const [sets, items] = await Promise.all([
      ctx.db.query("workoutSets").withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId)).collect(),
      ctx.db.query("workoutItems").withIndex("by_user_day", (q) => q.eq("userId", userId).eq("dayClientId", day.clientId)).collect(),
    ]);
    for (const set of sets) await ctx.db.delete(set._id);
    for (const item of items) await ctx.db.delete(item._id);
    await ctx.db.delete(day._id);
    return { deletedDayClientId: day.clientId, deletedItems: items.length, deletedSets: sets.length };
  },
});
