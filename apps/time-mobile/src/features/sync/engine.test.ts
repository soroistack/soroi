/// <reference types="node" />
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Entry, Op, OpResult } from "~/features/sync/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The real store and sync engine on a real SQLite file. Loading the modules again is the app
// closed and opened: only the file and the saved sign-in stay.

const phone = vi.hoisted(() => ({
  file: "",
  keychain: new Map<string, string>(),
}));

vi.mock("expo-sqlite", () => ({
  openDatabaseSync: () => {
    const db = new DatabaseSync(phone.file);
    return {
      execSync: (sql: string) => db.exec(sql),
      runSync: (sql: string, params: string[]) =>
        db.prepare(sql).run(...params),
      getFirstSync: (sql: string, params: string[] = []) =>
        db.prepare(sql).get(...params) ?? null,
      getAllSync: (sql: string) => db.prepare(sql).all(),
      withTransactionSync: (task: () => void) => {
        db.exec("begin");
        try {
          task();
          db.exec("commit");
        } catch (error) {
          db.exec("rollback");
          throw error;
        }
      },
    };
  },
}));
vi.mock("expo-crypto", () => ({ randomUUID: () => randomUUID() }));
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => phone.keychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) =>
    void phone.keychain.set(key, value),
  deleteItemAsync: async (key: string) => void phone.keychain.delete(key),
}));
vi.mock("react-native", () => ({
  AppState: { addEventListener: () => ({ remove: () => undefined }) },
}));

type Sent = { ops: Op[]; zone: string };

// Time's side: keeps entries by id, as `apps/time` features/mobile/server/sync.ts does.
const server = {
  mode: "ok" as "ok" | "offline" | "answer lost" | "signed out",
  entries: new Map<string, Entry>(),
  created: [] as string[],
  sent: [] as Sent[],
  version: 0,
  results: null as ((ops: Op[]) => OpResult[]) | null,
  // Runs while the request is on its way.
  during: null as (() => void) | null,
};

function apply(op: Op) {
  const updatedAt = `v${++server.version}`;
  const entry = server.entries.get(op.id);
  if (op.kind === "start" || op.kind === "create") {
    if (entry) return;
    server.created.push(op.id);
    server.entries.set(op.id, {
      id: op.id,
      description: op.description,
      projectId: op.projectId,
      startedAt: op.kind === "start" ? op.at : op.startedAt,
      endedAt: op.kind === "start" ? null : op.endedAt,
      locked: false,
      updatedAt,
    });
  } else if (op.kind === "stop" && entry && !entry.endedAt) {
    server.entries.set(op.id, { ...entry, endedAt: op.at, updatedAt });
  } else if (op.kind === "update" && entry) {
    const { op: _op, kind: _kind, base: _base, ...changes } = op;
    server.entries.set(op.id, { ...entry, ...changes, updatedAt });
  }
}

const respond = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

async function answer(_url: string, init: RequestInit) {
  if (server.mode === "offline") throw new Error("Network request failed");
  if (server.mode === "signed out") return respond(401, { error: "Sign in." });
  const { ops } = JSON.parse(init.body as string) as { ops: Op[] };
  const zone = new Headers(init.headers).get("X-Time-Zone")!;
  server.sent.push({ ops, zone });
  if (!server.results) for (const op of ops) apply(op);
  server.during?.();
  if (server.mode === "answer lost") throw new Error("Network request failed");
  return respond(200, {
    results: server.results?.(ops) ?? ops.map(({ op }) => ({ op, ok: true })),
    state: {
      user: { id: "mari", email: "mari@example.ee", name: "Mari" },
      isAdmin: false,
      timeZone: zone,
      today: "2026-12-08",
      range: { from: "2026-11-09", to: "2026-12-14" },
      entries: [...server.entries.values()],
      projects: [],
      recent: [],
      questions: [],
      people: [],
    },
  });
}

const account = {
  base: "https://time.test",
  token: "tm_test",
  email: "mari@example.ee",
  workspace: "Ratas",
  workspaceId: "w1",
};

async function openApp() {
  const now = Date.now();
  vi.clearAllTimers();
  vi.setSystemTime(now);
  vi.resetModules();
  const session = await import("~/features/account/session");
  const engine = await import("~/features/sync/engine");
  const data = await import("~/features/sync/data");
  const actions = await import("~/features/timer/actions");
  const store = await import("~/features/store/db");
  await session.startSession();
  data.refreshData();
  return { ...session, ...engine, ...data, ...actions, ...store };
}

const at = (time: string) => vi.setSystemTime(new Date(`2026-12-08T${time}Z`));
const work = { description: "Call with Rauno", projectId: null };

beforeEach(async () => {
  process.env.TZ = "Europe/Tallinn";
  phone.file = join(mkdtempSync(join(tmpdir(), "time-phone-")), "time.db");
  phone.keychain.clear();
  Object.assign(server, {
    mode: "ok",
    entries: new Map(),
    created: [],
    sent: [],
    version: 0,
    results: null,
    during: null,
  });
  vi.stubGlobal("fetch", vi.fn(answer));
  vi.useFakeTimers();
  at("07:00:00");
  await (await openApp()).signIn(account);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the running timer", () => {
  it("keeps its start while the app is closed, offline and in another time zone", async () => {
    server.mode = "offline";
    let app = await openApp();
    at("08:12:34");
    app.startTimer(work);
    await app.sync();

    process.env.TZ = "America/New_York";
    at("11:42:34");
    app = await openApp();
    const running = app.currentData().running!;
    expect(running.startedAt).toBe("2026-12-08T08:12:34.000Z");
    const { clockOf, entryMs, formatTimer } =
      await import("~/features/clock/clock");
    expect(formatTimer(entryMs(running, Date.now()))).toBe("3:30:00");
    expect(clockOf(running.startedAt)).toBe("03:12");

    app.stopTimer();
    server.mode = "ok";
    await app.sync();
    expect([...server.entries.values()]).toMatchObject([
      {
        startedAt: "2026-12-08T08:12:34.000Z",
        endedAt: "2026-12-08T11:42:34.000Z",
      },
    ]);
    expect(server.sent.at(-1)!.zone).toBe("America/New_York");
    expect(app.currentData()).toMatchObject({ running: null, pending: 0 });
  });

  it("takes a fast double tap as one", async () => {
    const app = await openApp();
    app.startTimer(work);
    app.stopTimer();
    expect(app.currentData().running).not.toBeNull();
    expect(app.pendingOps()).toHaveLength(1);
  });
});

describe("a change the phone sends", () => {
  it("makes one entry when the answer is lost and the app closes", async () => {
    server.mode = "answer lost";
    let app = await openApp();
    app.startTimer(work);
    await app.sync();
    expect(app.currentData()).toMatchObject({ pending: 1 });

    app = await openApp();
    await app.sync();
    server.mode = "ok";
    await app.sync();
    await app.sync();

    const [first, second, third, fourth] = server.sent;
    expect(second!.ops).toEqual(first!.ops);
    expect(third!.ops).toEqual(first!.ops);
    expect(fourth!.ops).toEqual([]);
    expect(server.created).toHaveLength(1);
    expect(app.currentData().entries).toHaveLength(1);
    expect(app.currentData()).toMatchObject({
      pending: 0,
      running: { id: server.created[0] },
    });
  });

  it("goes out again when a dead connection never answers", async () => {
    const app = await openApp();
    app.startTimer(work);
    vi.mocked(fetch).mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init!.signal!.addEventListener("abort", () =>
            reject(new Error("Aborted")),
          );
        }),
    );
    const stuck = app.sync();
    await vi.advanceTimersByTimeAsync(20_000);
    await stuck;
    await app.sync();
    expect(server.created).toHaveLength(1);
    expect(app.currentData().pending).toBe(0);
  });

  it("is based on the version that the sync before it saved", async () => {
    const app = await openApp();
    app.startTimer(work);
    await app.sync();
    at("08:00:00");
    app.stopTimer();
    server.during = () => {
      server.during = null;
      app.changeEntry(app.currentData().entries[0]!, { description: "Fixed" });
    };
    await app.sync();
    expect(app.pendingOps()).toMatchObject([
      { kind: "update", base: app.currentData().entries[0]!.updatedAt },
    ]);
  });

  it("stays on the phone when the server fails, and says why when it refuses", async () => {
    const app = await openApp();
    app.startTimer(work);
    server.results = () => [];
    await app.sync();
    expect(app.currentData()).toMatchObject({
      pending: 1,
      status: { failure: expect.stringContaining("keeps it") },
    });

    server.results = (ops) =>
      ops.map(({ op }) => ({ op, ok: false, error: "This period is locked." }));
    await app.sync();
    const reopened = await openApp();
    expect(reopened.currentData()).toMatchObject({
      pending: 0,
      refusals: ["Call with Rauno, Tue 8 Dec 09:00: This period is locked."],
    });
  });

  it("waits for the same person when the access ends", async () => {
    const app = await openApp();
    app.startTimer(work);
    server.mode = "signed out";
    await app.sync();
    await vi.waitFor(() => expect(app.currentAccount()).toBeNull());
    expect(app.loadEntries()).toEqual([]);

    server.mode = "ok";
    await app.signIn(account);
    await app.sync();
    expect(server.created).toHaveLength(1);

    at("09:00:00");
    app.startTimer(work);
    expect(app.pendingOps()).toHaveLength(1);
    await app.signOut();
    await app.signIn({ ...account, workspace: "Other", workspaceId: "w2" });
    expect(app.pendingOps()).toEqual([]);
  });

  it("never sends waiting hours to another workspace with the same name", async () => {
    const app = await openApp();
    app.startTimer(work);
    server.mode = "signed out";
    await app.sync();
    await vi.waitFor(() => expect(app.currentAccount()).toBeNull());

    server.mode = "ok";
    await app.signIn({ ...account, workspaceId: "w2" });
    await app.sync();
    expect(server.created).toEqual([]);
  });

  it("keeps waiting hours when their workspace got a new name", async () => {
    const app = await openApp();
    app.startTimer(work);
    server.mode = "signed out";
    await app.sync();
    await vi.waitFor(() => expect(app.currentAccount()).toBeNull());

    server.mode = "ok";
    await app.signIn({ ...account, workspace: "Ratas OÜ" });
    await app.sync();
    expect(server.created).toHaveLength(1);
  });
});
