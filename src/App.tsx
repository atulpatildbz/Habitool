/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppShell } from './shell/AppShell';
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexReactClient } from "convex/react";
import { HybridHabitProvider, LocalOnlyProvider } from "./hooks/HabitContext";
import { HybridWorkoutProvider, LocalWorkoutProvider } from './workout/data/WorkoutContext';

const convexUrl = import.meta.env.VITE_CONVEX_URL;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

export default function App() {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-sans pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {convex ? (
        <ConvexAuthProvider client={convex} shouldHandleCode={false}>
          <HybridHabitProvider>
            <HybridWorkoutProvider deployment={convexUrl}>
              <AppShell />
            </HybridWorkoutProvider>
          </HybridHabitProvider>
        </ConvexAuthProvider>
      ) : (
        <LocalOnlyProvider>
          <LocalWorkoutProvider>
            <AppShell />
          </LocalWorkoutProvider>
        </LocalOnlyProvider>
      )}
    </div>
  );
}
