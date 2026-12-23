import { randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  deleteEntry,
  entryHistory,
  getEntry,
  runningEntry,
  startTimer,
  stopTimer,
  updateEntry,
} from "~/features/entries/server/service";
import { createLock, removeLock } from "~/features/locks/server/service";
import { applyOps, phoneState } from "~/features/mobile/server/sync";
import {
  createProject,
  updateProject,
} from "~/features/projects/server/service";
import { questionPushes, registerDevice } from "~/features/push/server/service";
import { askQuestion, getQuestion } from "~/features/questions/server/service";
import { db, pool } from "~/platform/db";

const zone = "Europe/Tallinn";
const workspaceId = randomUUID();
const boss: Actor = {
  userId: randomUUID(),
  workspaceId,
  isAdmin: true,
  timeZone: zone,
};
const mari: Actor = {
  userId: randomUUID(),
  workspaceId,
  isAdmin: false,
  timeZone: zone,
};
let website = "";

const ago = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Phone test')`,
  );
  for (const [actor, role, name] of [
    [boss, "owner", "Boss"],
    [mari, "member", "Mari"],
  ] as const) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${actor.userId}, ${`${actor.userId}@soroi.test`}, ${name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${actor.userId}, ${role})`,
    );
  }
  website = (await createProject(db, boss, { name: "Website" })).id;
});

afterAll(async () => {
  for (const table of ["question", "entry", "entry_change", "push_device"]) {
    await db.execute(
      sql`delete from ${sql.identifier("time")}.${sql.identifier(table)} where workspace_id = ${workspaceId}`,
    );
  }
  await db.execute(
    sql`delete from time.project where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await pool.end();
});

describe("phone sync", () => {
  it("keeps the phone's times and applies a resent batch once", async () => {
    const id = randomUUID();
    const ops = [
      {
        op: "1",
        kind: "start",
        id,
        at: ago(90),
        description: "Offline",
        projectId: website,
      },
      { op: "2", kind: "stop", id, at: ago(30) },
    ];
    expect(await applyOps(mari, ops)).toEqual([
      { op: "1", ok: true },
      { op: "2", ok: true },
    ]);
    expect(await applyOps(mari, ops)).toEqual([
      { op: "1", ok: true },
      { op: "2", ok: true },
    ]);
    const saved = await getEntry(db, mari, id);
    expect(saved.startedAt.toISOString()).toBe(ops[0]!.at);
    expect(saved.endedAt?.toISOString()).toBe(ops[1]!.at);
    const state = await phoneState(mari);
    expect(state.entries.filter((item) => item.id === id)).toHaveLength(1);
  });

  it("saves an entry once when the same request arrives twice at the same time", async () => {
    const id = randomUUID();
    const ops = [
      {
        op: "1",
        kind: "start",
        id,
        at: ago(90),
        description: "Twice",
        projectId: null,
      },
      { op: "2", kind: "stop", id, at: ago(80) },
    ];
    const done = [
      { op: "1", ok: true },
      { op: "2", ok: true },
    ];
    expect(
      await Promise.all([1, 2, 3, 4].map(() => applyOps(mari, ops))),
    ).toEqual([done, done, done, done]);
    const history = await entryHistory(db, mari, id);
    expect(history.map((change) => change.kind)).toEqual([
      "created",
      "updated",
    ]);
    const saved = await getEntry(db, mari, id);
    expect(saved.endedAt?.toISOString()).toBe(ops[1]!.at);
  });

  it("does not bring back a deleted entry when the phone sends it again", async () => {
    const id = randomUUID();
    const ops = [
      {
        op: "1",
        kind: "create",
        id,
        description: "Deleted on the web",
        projectId: null,
        startedAt: ago(200),
        endedAt: ago(190),
      },
    ];
    await applyOps(mari, ops);
    await deleteEntry(db, mari, id);
    expect(await applyOps(mari, ops)).toEqual([{ op: "1", ok: true }]);
    expect(
      (await phoneState(mari)).entries.filter((item) => item.id === id),
    ).toEqual([]);
  });

  it("keeps offline hours of a project that was archived meanwhile", async () => {
    const { id: old } = await createProject(db, boss, { name: "Old site" });
    await updateProject(db, boss, old, { archived: true });
    const id = randomUUID();
    const [start] = await applyOps(mari, [
      {
        op: "1",
        kind: "start",
        id,
        at: ago(70),
        description: "On the train",
        projectId: old,
      },
      { op: "2", kind: "stop", id, at: ago(60) },
    ]);
    expect(start).toMatchObject({ ok: true, note: /without a project/ });
    expect(await getEntry(db, mari, id)).toMatchObject({
      projectId: null,
      description: "On the train",
    });
  });

  it("keeps the other changes of an edit whose new project was archived meanwhile", async () => {
    const { id: old } = await createProject(db, boss, { name: "Old shop" });
    await updateProject(db, boss, old, { archived: true });
    const id = randomUUID();
    const [, edited] = await applyOps(mari, [
      {
        op: "1",
        kind: "create",
        id,
        description: "Call",
        projectId: website,
        startedAt: ago(900),
        endedAt: ago(890),
      },
      {
        op: "2",
        kind: "update",
        id,
        base: null,
        description: "Long call",
        projectId: old,
        endedAt: ago(870),
      },
    ]);
    expect(edited).toMatchObject({ ok: true, note: /project/ });
    const saved = await getEntry(db, mari, id);
    expect(saved).toMatchObject({
      projectId: website,
      description: "Long call",
    });
    expect(saved.endedAt!.getTime() - saved.startedAt.getTime()).toBe(
      30 * 60_000,
    );
  });

  it("gives one reason for an entry it refused and for the changes after it", async () => {
    const lock = await createLock(db, boss, {
      clientId: null,
      from: "2026-03-02",
      to: "2026-03-08",
    });
    const id = randomUUID();
    const refused = { ok: false, error: /locked/ };
    expect(
      await applyOps(mari, [
        {
          op: "1",
          kind: "start",
          id,
          at: "2026-03-04T08:00:00.000Z",
          description: "Too late",
          projectId: null,
        },
        { op: "2", kind: "stop", id, at: "2026-03-04T09:00:00.000Z" },
        { op: "3", kind: "update", id, base: null, description: "Later" },
      ]),
    ).toMatchObject([refused, refused, refused]);
    await removeLock(db, boss, lock.id);
  });

  it("files a late offline start before a newer running timer", async () => {
    const desktop = await startTimer(db, mari, { description: "Desktop" });
    const id = randomUUID();
    const [result] = await applyOps(mari, [
      {
        op: "1",
        kind: "start",
        id,
        at: ago(20),
        description: "Phone",
        projectId: null,
      },
      { op: "2", kind: "stop", id, at: ago(1) },
    ]);
    expect(result).toEqual({ op: "1", ok: true });
    const late = await getEntry(db, mari, id);
    expect(late.endedAt?.getTime()).toBe(desktop.startedAt.getTime());
    expect((await runningEntry(db, mari))?.id).toBe(desktop.id);
    await stopTimer(db, mari);
  });

  it("refuses an edit of an entry someone changed after the phone got it", async () => {
    const id = randomUUID();
    await applyOps(mari, [
      {
        op: "1",
        kind: "create",
        id,
        description: "Draft",
        projectId: null,
        startedAt: ago(300),
        endedAt: ago(240),
      },
    ]);
    const base = (await phoneState(mari)).entries.find(
      (item) => item.id === id,
    )!.updatedAt;
    await updateEntry(db, boss, id, { description: "Admin fix" });
    const [result] = await applyOps(mari, [
      { op: "1", kind: "update", id, base, description: "Phone fix" },
    ]);
    expect(result).toMatchObject({ ok: false, error: /another device/ });
    expect((await getEntry(db, mari, id)).description).toBe("Admin fix");

    const fresh = (await phoneState(mari)).entries.find(
      (item) => item.id === id,
    )!.updatedAt;
    expect(
      await applyOps(mari, [
        { op: "1", kind: "update", id, base: fresh, description: "One" },
        { op: "2", kind: "update", id, base: fresh, description: "Two" },
        { op: "3", kind: "delete", id, base: fresh },
      ]),
    ).toEqual([
      { op: "1", ok: true },
      { op: "2", ok: true },
      { op: "3", ok: true },
    ]);
  });

  it("takes a resent edit after a lost answer as done", async () => {
    const id = randomUUID();
    await applyOps(mari, [
      {
        op: "1",
        kind: "create",
        id,
        description: "First",
        projectId: null,
        startedAt: ago(500),
        endedAt: ago(450),
      },
    ]);
    const base = (await phoneState(mari)).entries.find(
      (item) => item.id === id,
    )!.updatedAt;
    const ops = [
      { op: "1", kind: "update", id, base, description: "Second" },
      { op: "2", kind: "update", id, base, endedAt: ago(440) },
    ];
    await applyOps(mari, ops.slice(0, 1));
    expect(await applyOps(mari, ops)).toEqual([
      { op: "1", ok: true },
      { op: "2", ok: true },
    ]);
  });

  it("leaves out the ops after a server failure, so the phone sends them again", async () => {
    const make = (op: string, description: string) => ({
      op,
      kind: "create",
      id: randomUUID(),
      description,
      projectId: null,
      startedAt: ago(700),
      endedAt: ago(690),
    });
    // Postgres cannot store a NUL character, so this insert fails in the database.
    const results = await applyOps(mari, [
      make("1", "Fine"),
      make("2", `Broken ${String.fromCharCode(0)} text`),
      make("3", "Waits"),
    ]);
    expect(results).toEqual([{ op: "1", ok: true }]);
  });

  it("reports a broken op and still applies the rest", async () => {
    const results = await applyOps(mari, [
      { op: "1", kind: "start", id: "nope" },
      { op: "2", kind: "stop", id: randomUUID(), at: ago(0) },
    ]);
    expect(results[0]).toMatchObject({ op: "1", ok: false });
    expect(results[1]).toEqual({ op: "2", ok: true });
  });

  it("saves a resent answer once and tells the admin's phone", async () => {
    const entry = await startTimer(db, mari, { description: "Asked" });
    await stopTimer(db, mari);
    const { id: questionId } = await askQuestion(db, boss, {
      entryId: entry.id,
      body: "What was this?",
    });
    await registerDevice(db, boss, "ExponentPushToken[boss-phone-1234]");
    await registerDevice(db, mari, "ExponentPushToken[mari-phone-1234]");
    await registerDevice(db, mari, "not a token");

    const reply = {
      op: "1",
      kind: "reply",
      id: randomUUID(),
      questionId,
      body: "A call with Acme.",
    };
    await applyOps(mari, [reply]);
    await applyOps(mari, [reply]);
    const thread = await getQuestion(db, boss, questionId);
    expect(thread.messages.map((message) => message.body)).toEqual([
      "What was this?",
      "A call with Acme.",
    ]);

    expect(
      await questionPushes(db, mari, questionId, "A call with Acme."),
    ).toEqual([
      {
        to: "ExponentPushToken[boss-phone-1234]",
        title: "New answer about hours",
        body: "A call with Acme.",
        data: { questionId },
      },
    ]);
    expect(
      (await questionPushes(db, boss, questionId, "Thanks")).map(
        (push) => push.to,
      ),
    ).toEqual(["ExponentPushToken[mari-phone-1234]"]);

    const state = await phoneState(mari);
    expect(state.questions.map((item) => item.id)).toContain(questionId);
    expect(state.people.map((person) => person.name)).toContain("Boss");
  });
});
