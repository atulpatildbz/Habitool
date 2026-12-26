/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HabitList } from './components/HabitList';
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { EarlyRefreshClient } from "./lib/earlyRefreshClient";
import { HybridHabitProvider, LocalOnlyProvider } from "./hooks/HabitContext";
import { ConnectTimeoutWebSocket } from "./lib/connectTimeoutWebSocket";

const convexUrl = import.meta.env.VITE_CONVEX_URL;
const convex = convexUrl ? new EarlyRefreshClient(convexUrl, { webSocketConstructor: ConnectTimeoutWebSocket }) : null;

export default function App() {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-sans pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {convex ? (
        <ConvexAuthProvider client={convex} shouldHandleCode={false}>
          <HybridHabitProvider>
            <HabitList />
          </HybridHabitProvider>
        </ConvexAuthProvider>
      ) : (
        <LocalOnlyProvider>
          <HabitList />
        </LocalOnlyProvider>
      )}
    </div>
  );
}
