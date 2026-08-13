/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as allowlist from "../allowlist.js";
import type * as auth from "../auth.js";
import type * as habits from "../habits.js";
import type * as http from "../http.js";
import type * as logs from "../logs.js";
import type * as users from "../users.js";
import type * as workoutAccess from "../workoutAccess.js";
import type * as workoutEntries from "../workoutEntries.js";
import type * as workoutFinalization from "../workoutFinalization.js";
import type * as workouts from "../workouts.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  allowlist: typeof allowlist;
  auth: typeof auth;
  habits: typeof habits;
  http: typeof http;
  logs: typeof logs;
  users: typeof users;
  workoutAccess: typeof workoutAccess;
  workoutEntries: typeof workoutEntries;
  workoutFinalization: typeof workoutFinalization;
  workouts: typeof workouts;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
