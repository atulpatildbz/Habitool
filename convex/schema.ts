import { defineSchema, defineTable } from "convex/server";
import { authTables } from "@convex-dev/auth/server";
import { v } from "convex/values";

export const loadUnitValidator = v.union(v.literal("kg"), v.literal("lb"));
export const workoutPathValidator = v.union(
  v.literal("full"),
  v.literal("short"),
  v.literal("snacks"),
);
export const workoutSectionValidator = v.union(v.literal("main"), v.literal("snack"));
export const entryStateValidator = v.union(
  v.literal("pending"),
  v.literal("completed"),
  v.literal("skipped"),
);
export const workoutDayStatusValidator = v.union(
  v.literal("draft"),
  v.literal("inProgress"),
  v.literal("completed"),
  v.literal("skipped"),
);
export const exerciseModalityValidator = v.union(
  v.literal("reps"),
  v.literal("duration"),
  v.literal("completion"),
);
export const loadSupportValidator = v.union(
  v.literal("dumbbell"),
  v.literal("bodyweight"),
  v.literal("none"),
);
export const loadModeValidator = v.union(
  v.literal("external"),
  v.literal("added"),
  v.literal("assisted"),
);
export const itemOriginValidator = v.union(
  v.literal("planned"),
  v.literal("officialExtra"),
  v.literal("personalExtra"),
);

export const prescriptionValidator = v.union(
  v.object({
    kind: v.literal("reps"),
    sourceText: v.string(),
    section: workoutSectionValidator,
    required: v.optional(v.boolean()),
    sets: v.number(),
    repMin: v.optional(v.number()),
    repMax: v.optional(v.number()),
  }),
  v.object({
    kind: v.literal("duration"),
    sourceText: v.string(),
    section: workoutSectionValidator,
    required: v.optional(v.boolean()),
    sets: v.optional(v.number()),
    durationMin: v.number(),
    durationMax: v.optional(v.number()),
  }),
  v.object({
    kind: v.literal("completion"),
    sourceText: v.string(),
    section: workoutSectionValidator,
    required: v.optional(v.boolean()),
  }),
);

export const prescriptionsValidator = v.object({
  full: v.optional(prescriptionValidator),
  short: v.optional(prescriptionValidator),
  snacks: v.optional(prescriptionValidator),
});

const exerciseDefinitionValidator = v.object({
  id: v.string(),
  name: v.string(),
  modality: exerciseModalityValidator,
  loadSupport: loadSupportValidator,
  unilateral: v.optional(v.boolean()),
  instructions: v.optional(v.string()),
});

const pathDefinitionValidator = v.object({
  label: v.string(),
  estimatedMinutes: v.optional(v.array(v.number())),
  snackExpectation: v.union(
    v.literal("optional"),
    v.literal("expected"),
    v.literal("none"),
  ),
});

const programItemValidator = v.object({
  id: v.string(),
  exerciseId: v.string(),
  prescriptions: prescriptionsValidator,
});

export const programDayValidator = v.object({
  id: v.string(),
  sequence: v.number(),
  name: v.string(),
  originalWeekday: v.string(),
  guidance: v.string(),
  items: v.array(programItemValidator),
  paths: v.object({
    full: pathDefinitionValidator,
    short: pathDefinitionValidator,
    snacks: pathDefinitionValidator,
  }),
});

export const programSnapshotValidator = v.object({
  schemaVersion: v.literal(1),
  programId: v.string(),
  programVersion: v.string(),
  programName: v.string(),
  source: v.string(),
  warmup: v.string(),
  globalRules: v.array(v.string()),
  exercises: v.record(v.string(), exerciseDefinitionValidator),
  days: v.array(programDayValidator),
});

export default defineSchema({
  ...authTables,
  allowedEmails: defineTable({
    email: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_email", ["email"]),
  habits: defineTable({
    userId: v.id("users"),
    name: v.string(),
    color: v.string(),
    icon: v.optional(v.string()),
    target: v.number(),
    streakGoal: v.optional(v.number()),
  }).index("by_user", ["userId"]),
  logs: defineTable({
    userId: v.id("users"),
    habitId: v.id("habits"),
    date: v.string(),
    value: v.number(),
  }).index("by_user", ["userId"]).index("by_habit_date", ["habitId", "date"]),

  workoutSettings: defineTable({
    userId: v.id("users"),
    clientId: v.string(),
    loadUnit: loadUnitValidator,
    updatedAt: v.number(),
    writeId: v.string(),
  })
    .index("by_user", ["userId"])
    .index("by_user_client", ["userId", "clientId"]),

  workoutSequences: defineTable({
    userId: v.id("users"),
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
  })
    .index("by_user", ["userId"])
    .index("by_user_client", ["userId", "clientId"])
    .index("by_user_status", ["userId", "status"]),

  workoutDays: defineTable({
    userId: v.id("users"),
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
  })
    .index("by_user", ["userId"])
    .index("by_user_client", ["userId", "clientId"])
    .index("by_user_date", ["userId", "localDate"])
    .index("by_user_sequence", ["userId", "sequenceClientId"])
    .index("by_user_sequence_step", ["userId", "sequenceClientId", "sequenceStep"]),

  workoutItems: defineTable({
    userId: v.id("users"),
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
  })
    .index("by_user", ["userId"])
    .index("by_user_client", ["userId", "clientId"])
    .index("by_user_day", ["userId", "dayClientId"])
    .index("by_user_exercise", ["userId", "exerciseId", "updatedAt"]),

  workoutSets: defineTable({
    userId: v.id("users"),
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
  })
    .index("by_user", ["userId"])
    .index("by_user_client", ["userId", "clientId"])
    .index("by_user_day", ["userId", "dayClientId"])
    .index("by_user_item", ["userId", "itemClientId"]),

  workoutPersonalExercises: defineTable({
    userId: v.id("users"),
    clientId: v.string(),
    name: v.string(),
    modality: exerciseModalityValidator,
    loadSupport: loadSupportValidator,
    unilateral: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
    writeId: v.string(),
  })
    .index("by_user", ["userId"])
    .index("by_user_client", ["userId", "clientId"]),
});
