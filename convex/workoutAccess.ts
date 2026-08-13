import { getAuthUserId } from "@convex-dev/auth/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

export type WorkoutCtx = QueryCtx | MutationCtx;
export type WorkoutTable =
  | "workoutSettings"
  | "workoutSequences"
  | "workoutDays"
  | "workoutItems"
  | "workoutSets"
  | "workoutPersonalExercises";


export async function requireWorkoutUser(ctx: WorkoutCtx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new Error("Not authenticated");
  return userId;
}

type OwnedWorkoutDoc = Doc<WorkoutTable>;

async function findOwnedByClientId(
  ctx: WorkoutCtx,
  table: WorkoutTable,
  userId: Id<"users">,
  clientId: string,
): Promise<OwnedWorkoutDoc | null> {
  switch (table) {
    case "workoutSettings":
      return await ctx.db.query(table).withIndex("by_user_client", (q) => q.eq("userId", userId).eq("clientId", clientId)).unique();
    case "workoutSequences":
      return await ctx.db.query(table).withIndex("by_user_client", (q) => q.eq("userId", userId).eq("clientId", clientId)).unique();
    case "workoutDays":
      return await ctx.db.query(table).withIndex("by_user_client", (q) => q.eq("userId", userId).eq("clientId", clientId)).unique();
    case "workoutItems":
      return await ctx.db.query(table).withIndex("by_user_client", (q) => q.eq("userId", userId).eq("clientId", clientId)).unique();
    case "workoutSets":
      return await ctx.db.query(table).withIndex("by_user_client", (q) => q.eq("userId", userId).eq("clientId", clientId)).unique();
    case "workoutPersonalExercises":
      return await ctx.db.query(table).withIndex("by_user_client", (q) => q.eq("userId", userId).eq("clientId", clientId)).unique();
  }
}

export function getOwnedByClientId(ctx: WorkoutCtx, table: "workoutSettings", userId: Id<"users">, clientId: string): Promise<Doc<"workoutSettings"> | null>;
export function getOwnedByClientId(ctx: WorkoutCtx, table: "workoutSequences", userId: Id<"users">, clientId: string): Promise<Doc<"workoutSequences"> | null>;
export function getOwnedByClientId(ctx: WorkoutCtx, table: "workoutDays", userId: Id<"users">, clientId: string): Promise<Doc<"workoutDays"> | null>;
export function getOwnedByClientId(ctx: WorkoutCtx, table: "workoutItems", userId: Id<"users">, clientId: string): Promise<Doc<"workoutItems"> | null>;
export function getOwnedByClientId(ctx: WorkoutCtx, table: "workoutSets", userId: Id<"users">, clientId: string): Promise<Doc<"workoutSets"> | null>;
export function getOwnedByClientId(ctx: WorkoutCtx, table: "workoutPersonalExercises", userId: Id<"users">, clientId: string): Promise<Doc<"workoutPersonalExercises"> | null>;
export async function getOwnedByClientId(
  ctx: WorkoutCtx,
  table: WorkoutTable,
  userId: Id<"users">,
  clientId: string,
): Promise<OwnedWorkoutDoc | null> {
  return await findOwnedByClientId(ctx, table, userId, clientId);
}

export function requireOwnedByClientId(ctx: WorkoutCtx, table: "workoutSettings", userId: Id<"users">, clientId: string): Promise<Doc<"workoutSettings">>;
export function requireOwnedByClientId(ctx: WorkoutCtx, table: "workoutSequences", userId: Id<"users">, clientId: string): Promise<Doc<"workoutSequences">>;
export function requireOwnedByClientId(ctx: WorkoutCtx, table: "workoutDays", userId: Id<"users">, clientId: string): Promise<Doc<"workoutDays">>;
export function requireOwnedByClientId(ctx: WorkoutCtx, table: "workoutItems", userId: Id<"users">, clientId: string): Promise<Doc<"workoutItems">>;
export function requireOwnedByClientId(ctx: WorkoutCtx, table: "workoutSets", userId: Id<"users">, clientId: string): Promise<Doc<"workoutSets">>;
export function requireOwnedByClientId(ctx: WorkoutCtx, table: "workoutPersonalExercises", userId: Id<"users">, clientId: string): Promise<Doc<"workoutPersonalExercises">>;
export async function requireOwnedByClientId(
  ctx: WorkoutCtx,
  table: WorkoutTable,
  userId: Id<"users">,
  clientId: string,
): Promise<OwnedWorkoutDoc> {
  const document = await findOwnedByClientId(ctx, table, userId, clientId);
  if (!document) throw new Error(`${table} record not found`);
  return document;
}

export async function requireOwnedDay(
  ctx: WorkoutCtx,
  userId: Id<"users">,
  dayClientId: string,
): Promise<Doc<"workoutDays">> {
  const day = await requireOwnedByClientId(ctx, "workoutDays", userId, dayClientId);
  const sequence = await requireOwnedByClientId(
    ctx,
    "workoutSequences",
    userId,
    day.sequenceClientId,
  );
  if (sequence.clientId !== day.sequenceClientId) throw new Error("Invalid workout day parent");
  return day;
}

export async function requireOwnedItem(
  ctx: WorkoutCtx,
  userId: Id<"users">,
  itemClientId: string,
): Promise<Doc<"workoutItems">> {
  const item = await requireOwnedByClientId(ctx, "workoutItems", userId, itemClientId);
  const day = await requireOwnedDay(ctx, userId, item.dayClientId);
  if (day.clientId !== item.dayClientId) throw new Error("Invalid workout item parent");
  return item;
}

export async function requireOwnedSet(
  ctx: WorkoutCtx,
  userId: Id<"users">,
  setClientId: string,
): Promise<Doc<"workoutSets">> {
  const set = await requireOwnedByClientId(ctx, "workoutSets", userId, setClientId);
  const item = await requireOwnedItem(ctx, userId, set.itemClientId);
  if (item.dayClientId !== set.dayClientId) throw new Error("Invalid workout set parents");
  return set;
}

export function withoutSystemFields<Table extends WorkoutTable>(document: Doc<Table>) {
  const { _id, _creationTime, userId, ...value } = document;
  return value;
}
