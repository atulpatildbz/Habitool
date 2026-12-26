import type { Page, WebSocketRoute } from "@playwright/test";
import { packLogs } from "../../convex/packedLogs";

// Nothing listens here: every request to it is answered by the page routes below.
export const BACKEND_URL = "http://127.0.0.1:3999";

type Doc = { _id: string; _creationTime: number };
type HabitDoc = Doc & { name: string; color: string; icon?: string; target: number; streakGoal?: number };
type LogDoc = Doc & { habitId: string; date: string; value: number };
type Session = { socket: WebSocketRoute; signedIn: boolean; queries: Map<number, any>; version: { querySet: number; identity: number; ts: string } };

const encodeTs = (n: number) => {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64LE(BigInt(n));
  return bytes.toString("base64");
};

const base64Url = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

function newToken() {
  const now = Math.floor(Date.now() / 1000);
  return `${base64Url({ alg: "RS256" })}.${base64Url({ sub: "user|session", iat: now, exp: now + 3600 })}.x`;
}

/**
 * One account on an in-memory stand-in for the Convex deployment, speaking its sync protocol.
 * Sign in several pages to act as several devices.
 */
export class FakeBackend {
  private habits: HabitDoc[] = [];
  private logs: LogDoc[] = [];
  private sessions = new Set<Session>();
  private clock = 1;
  /** While true, changes sent by the app never arrive. */
  offline = false;
  /** While true, connections open but nothing is ever answered. */
  unreachable = false;

  constructor(private user = { name: "Ada Lovelace", email: "ada@example.com", image: null }) {}

  addHabit(name: string, options: Partial<HabitDoc> = {}) {
    const habit = { _id: `habit${++this.clock}`, _creationTime: Date.now(), name, color: "#10b981", target: 1, ...options };
    this.habits.push(habit);
    return habit;
  }

  savedAmounts() {
    return this.logs.map((log) => log.value);
  }

  async signIn(page: Page) {
    await page.routeWebSocket((url) => url.port === "3999", (socket) => this.serve(socket));
    await page.route(`${BACKEND_URL}/**`, (route) =>
      route.fulfill({
        headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
        json: { status: "success", value: { tokens: { token: newToken(), refreshToken: "refresh" } }, logLines: [] },
      }),
    );
    await page.addInitScript(({ namespace, token }) => {
      // Init scripts run again on reload, where a signed-out page must stay signed out.
      if (sessionStorage.getItem("signedInOnce")) return;
      sessionStorage.setItem("signedInOnce", "1");
      localStorage.setItem(`__convexAuthJWT_${namespace}`, token);
      localStorage.setItem(`__convexAuthRefreshToken_${namespace}`, "refresh");
    }, { namespace: BACKEND_URL.replace(/[^a-zA-Z0-9]/g, ""), token: newToken() });
  }

  private serve(socket: WebSocketRoute) {
    const session: Session = { socket, signedIn: false, queries: new Map(), version: { querySet: 0, identity: 0, ts: encodeTs(0) } };
    this.sessions.add(session);
    socket.onClose(() => void this.sessions.delete(session));
    socket.onMessage((data) => {
      if (this.unreachable) return;
      const message = JSON.parse(String(data));
      switch (message.type) {
        case "Authenticate":
          session.signedIn = message.tokenType === "User";
          this.push(session, { identity: message.baseVersion + 1 });
          break;
        case "ModifyQuerySet":
          for (const change of message.modifications) {
            if (change.type === "Add") session.queries.set(change.queryId, change);
            else session.queries.delete(change.queryId);
          }
          this.push(session, { querySet: message.newVersion });
          break;
        case "Mutation": {
          if (this.offline) break;
          if (!session.signedIn) throw new Error(`${message.udfPath} sent while signed out`);
          const result = this.mutate(message.udfPath, message.args[0]);
          this.clock++;
          socket.send(JSON.stringify({ type: "MutationResponse", requestId: message.requestId, success: true, result, ts: encodeTs(this.clock), logLines: [] }));
          for (const each of this.sessions) this.push(each);
          break;
        }
        case "Action":
          socket.send(JSON.stringify({ type: "ActionResponse", requestId: message.requestId, success: true, result: null, logLines: [] }));
          break;
      }
    });
  }

  private push(session: Session, change: Partial<Session["version"]> = {}) {
    const startVersion = session.version;
    session.version = { ...startVersion, ...change, ts: encodeTs(this.clock) };
    const modifications = [...session.queries.values()].map(({ queryId, udfPath, args }) => ({
      type: "QueryUpdated", queryId, value: this.query(session, udfPath, args[0]), logLines: [], journal: null,
    }));
    session.socket.send(JSON.stringify({ type: "Transition", startVersion, endVersion: session.version, modifications }));
  }

  private query({ signedIn }: Session, path: string, args: any) {
    switch (path) {
      case "users:getCurrent":
        return signedIn ? this.user : null;
      case "habits:get":
        return signedIn ? this.habits : [];
      case "logs:getWindow":
        return signedIn
          ? packLogs(this.logs.filter((log) => log._creationTime >= (args.from ?? 0) && log._creationTime < (args.to ?? Infinity)))
          : [];
      default:
        throw new Error(`The fake backend has no query ${path}`);
    }
  }

  private mutate(path: string, args: any) {
    switch (path) {
      case "habits:create":
        return this.addHabit(args.name, args)._id;
      case "habits:update":
        Object.assign(this.habits.find((habit) => habit._id === args.id)!, { ...args, id: undefined });
        return null;
      case "habits:remove":
        this.habits = this.habits.filter((habit) => habit._id !== args.id);
        this.logs = this.logs.filter((log) => log.habitId !== args.id);
        return null;
      case "logs:toggle":
      case "logs:update": {
        const existing = this.logs.find((log) => log.habitId === args.habitId && log.date === args.date);
        const value = path === "logs:update" ? args.value : (existing?.value ?? 0) >= args.target ? 0 : args.target;
        this.logs = this.logs.filter((log) => log !== existing);
        if (value > 0) {
          this.logs.push({ _id: `log${this.clock}`, _creationTime: Date.now(), ...existing, habitId: args.habitId, date: args.date, value });
        }
        return null;
      }
      default:
        throw new Error(`The fake backend has no mutation ${path}`);
    }
  }
}
