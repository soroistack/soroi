import { randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getFixRule, setBillingRule } from "~/features/billing/server/service";
import { zonedTime } from "~/features/clock/zone";
import { applyFix, planFix } from "~/features/entries/server/fix-times";
import {
  createEntry,
  entryHistory,
  getEntry,
} from "~/features/entries/server/service";
import { createLock } from "~/features/locks/server/service";
import {
  createClient,
  createProject,
  listCatalog,
  updateClient,
  updateProject,
} from "~/features/projects/server/service";
import { hoursReport } from "~/features/report/server/service";
import { db, pool } from "~/platform/db";

const zone = "Europe/Tallinn";
const workspaceId = randomUUID();
const boss: Actor = {
  userId: randomUUID(),
  workspaceId,
  isAdmin: true,
  timeZone: zone,
};
const liis: Actor = {
  userId: randomUUID(),
  workspaceId,
  isAdmin: false,
  timeZone: zone,
};
const when = (date: string, time: string) => zonedTime(date, time, zone);
const minutes = (ms: number) => ms / 60_000;
const week = {
  from: when("2026-11-09", "00:00"),
  to: when("2026-11-16", "00:00"),
};
let acme = "";
let website = "";

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Billing test')`,
  );
  for (const [actor, role] of [
    [boss, "owner"],
    [liis, "member"],
  ] as const) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${actor.userId}, ${`${actor.userId}@soroi.test`}, ${role})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${actor.userId}, ${role})`,
    );
  }
  acme = (await createClient(db, boss, { name: "Acme" })).id;
  website = (
    await createProject(db, boss, {
      name: "Website",
      clientId: acme,
      billPercent: 150,
    })
  ).id;
});

afterAll(async () => {
  for (const table of [
    "lock",
    "entry",
    "entry_change",
    "project",
    "client",
    "billing_rule",
    "fix_rule",
  ]) {
    await db.execute(
      sql`delete from ${sql.identifier("time")}.${sql.identifier(table)} where workspace_id = ${workspaceId}`,
    );
  }
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await pool.end();
});

describe("billed hours", () => {
  it("bills the rule and the multiplier, and keeps worked hours", async () => {
    await setBillingRule(db, boss, { minMinutes: 30, roundMinutes: 0 });
    await createEntry(db, liis, {
      projectId: website,
      startedAt: when("2026-11-02", "09:00"),
      endedAt: when("2026-11-02", "09:10"),
    });
    await createEntry(db, liis, {
      projectId: website,
      startedAt: when("2026-11-02", "10:00"),
      endedAt: when("2026-11-02", "11:00"),
    });
    const report = await hoursReport(db, boss, {
      client: acme,
      from: "2026-11-02",
      to: "2026-11-02",
    });
    expect(minutes(report.totalMs)).toBe(70);
    // (30 + 60) * 1.5
    expect(minutes(report.totalBilledMs)).toBe(135);
    expect(report.lines.map((line) => minutes(line.billedMs))).toEqual([
      45, 90,
    ]);
  });

  it("prices the billed hours", async () => {
    await updateClient(db, boss, acme, { hourlyRate: 10_000 });
    const report = await hoursReport(db, boss, {
      client: acme,
      from: "2026-11-02",
      to: "2026-11-02",
    });
    // 2.25 billed hours at 100 EUR
    expect(report.totals).toEqual([{ currency: "EUR", amount: 22_500 }]);
    await updateClient(db, boss, acme, { hourlyRate: null });
  });

  it("shows the multiplier only to owners and admins", async () => {
    const own = await listCatalog(db, boss);
    const member = await listCatalog(db, liis);
    expect(own.projects[0]?.billPercent).toBe(150);
    expect(member.projects[0]?.billPercent).toBeNull();
    await updateProject(db, boss, website, { billPercent: 100 });
    expect((await listCatalog(db, boss)).projects[0]?.billPercent).toBe(100);
    await updateProject(db, boss, website, { billPercent: 150 });
  });
});

describe("fix times", () => {
  it("starts from the workspace rule", async () => {
    expect(await getFixRule(db, liis)).toEqual({
      minMinutes: 30,
      roundMinutes: 0,
    });
  });

  it("makes short entries longer, warns about overlaps and skips locks", async () => {
    const short = await createEntry(db, liis, {
      projectId: website,
      startedAt: when("2026-11-10", "09:00"),
      endedAt: when("2026-11-10", "09:10"),
    });
    const next = await createEntry(db, liis, {
      projectId: website,
      startedAt: when("2026-11-10", "09:20"),
      endedAt: when("2026-11-10", "10:07"),
    });
    const locked = await createEntry(db, liis, {
      startedAt: when("2026-11-13", "09:00"),
      endedAt: when("2026-11-13", "09:05"),
    });
    await createLock(db, boss, {
      clientId: null,
      from: "2026-11-13",
      to: "2026-11-13",
    });
    const rule = { minMinutes: 30, roundMinutes: 15 };
    const plan = await planFix(db, liis, { ...week, rule });
    expect(
      plan.changes.map((item) => [item.entryId, minutes(item.addedMs)]),
    ).toEqual([
      [short.id, 20],
      [next.id, 13],
    ]);
    expect(plan.changes[0]?.overlapsNext).toBe(true);
    expect(plan.locked).toBe(1);

    expect(await applyFix(db, liis, { ...week, rule })).toEqual({
      changed: 2,
      addedMs: 33 * 60_000,
    });
    const fixed = await getEntry(db, liis, short.id);
    expect(fixed.endedAt).toEqual(when("2026-11-10", "09:30"));
    expect(fixed.startedAt).toEqual(when("2026-11-10", "09:00"));
    expect((await getEntry(db, liis, locked.id)).endedAt).toEqual(
      when("2026-11-13", "09:05"),
    );
    const history = await entryHistory(db, boss, short.id);
    expect(history.at(-1)?.after?.endedAt).toBe(
      when("2026-11-10", "09:30").toISOString(),
    );
    expect(await getFixRule(db, liis)).toEqual(rule);
    expect((await planFix(db, liis, { ...week, rule })).changes).toEqual([]);
  });
});
