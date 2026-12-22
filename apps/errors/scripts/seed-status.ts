import type { Actor } from "~/platform/actor";
import { eq, sql } from "drizzle-orm";
import { addDays, dayKey } from "~/features/history/days";
import { incident, incidentUpdate } from "~/features/incidents/server/schema";
import {
  createIncident,
  postUpdate,
  savePostmortem,
} from "~/features/incidents/server/service";
import { check, monitor, monitorDay } from "~/features/monitors/server/schema";
import { createMonitor } from "~/features/monitors/server/service";
import { page } from "~/features/pages/server/schema";
import { createPage, setPageMonitors } from "~/features/pages/server/service";
import { pool, statusDb } from "~/platform/postgres";

// Demo monitors, 90 days of history, incidents and a public page for Acme.
// The people come from the account seed: run `pnpm seed` in apps/account first. A second run replaces Acme's data.
const [workspace] = (
  await statusDb.execute<{ id: string }>(
    sql`select id from auth.workspaces where name = 'Acme'`,
  )
).rows;
if (!workspace)
  throw new Error("No Acme workspace. Run `pnpm seed` in apps/account first.");
const [mari] = (
  await statusDb.execute<{ id: string }>(
    sql`select id from auth.users where email = 'mari@soroi.test'`,
  )
).rows;
if (!mari)
  throw new Error("No mari@soroi.test. Run `pnpm seed` in apps/account first.");
const actor: Actor = { userId: mari.id, workspaceId: workspace.id };

await statusDb.delete(page).where(eq(page.workspaceId, workspace.id));
await statusDb.delete(incident).where(eq(incident.workspaceId, workspace.id));
await statusDb.delete(monitor).where(eq(monitor.workspaceId, workspace.id));

const now = new Date();
const today = dayKey(now);
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

// A fixed pseudo-random sequence, so every seed looks the same.
let state = 7;
const random = () => {
  state = (state * 16807) % 2147483647;
  return state / 2147483647;
};

const specs = [
  {
    name: "Website",
    url: "https://soroi.dev",
    ms: 120,
    badDays: [] as number[],
    slowDays: [40],
  },
  {
    name: "Dashboard",
    url: "https://notes.soroi.dev",
    ms: 210,
    badDays: [5],
    slowDays: [0, 22, 61],
  },
  {
    name: "API",
    url: "https://issues.soroi.dev/api/health",
    ms: 90,
    badDays: [5, 47],
    slowDays: [],
  },
  {
    name: "Docs",
    url: "https://example.com",
    ms: 160,
    badDays: [],
    slowDays: [12],
  },
  {
    name: "Billing webhooks",
    url: "http://127.0.0.1:4599/webhooks",
    ms: 0,
    badDays: [0],
    slowDays: [],
  },
];

const monitors: Record<string, string> = {};
for (const spec of specs) {
  const row = await createMonitor(statusDb, actor, {
    name: spec.name,
    url: spec.url,
    intervalSeconds: 180,
    expectedStatus: null,
    keyword: null,
    slowMs: spec.name === "Dashboard" ? 400 : 2000,
  });
  monitors[spec.name] = row.id;
  const days = [];
  for (let back = 89; back >= 0; back--) {
    const checks =
      back === 0 ? Math.floor((now.getTime() % DAY) / 180_000) : 480;
    const bad = spec.badDays.includes(back);
    const slow = spec.slowDays.includes(back);
    const down =
      spec.name === "Billing webhooks" && back === 0
        ? Math.min(checks, 9)
        : bad
          ? 4 + Math.floor(random() * 12)
          : 0;
    days.push({
      monitorId: row.id,
      day: addDays(today, -back),
      checks,
      down,
      degraded: slow ? 6 + Math.floor(random() * 20) : 0,
      maintenance: spec.name === "API" && back === 20 ? 20 : 0,
      responseMsTotal: Math.round(checks * spec.ms * (0.9 + random() * 0.3)),
      responses: spec.ms ? checks - down : 0,
    });
  }
  // Billing webhooks has no history before today: it was added this morning.
  await statusDb
    .insert(monitorDay)
    .values(spec.name === "Billing webhooks" ? days.slice(-1) : days);
  if (spec.ms) {
    const rows = [];
    for (let at = now.getTime() - DAY; at < now.getTime(); at += 180_000) {
      const wave = Math.sin(at / (3 * HOUR)) * 0.25 + 1;
      const spike = random() > 0.985 ? 3 + random() * 4 : 1;
      rows.push({
        monitorId: row.id,
        checkedAt: new Date(at),
        result: "up",
        state: "operational",
        statusCode: 200,
        responseMs: Math.round(
          spec.ms * wave * spike * (0.85 + random() * 0.3),
        ),
        error: null,
      });
    }
    await statusDb.insert(check).values(rows);
  }
  await statusDb
    .update(monitor)
    .set({
      createdAt: new Date(
        now.getTime() -
          (spec.name === "Billing webhooks" ? 6 * HOUR : 90 * DAY),
      ),
      stateSince: new Date(
        now.getTime() -
          (spec.name === "Billing webhooks" ? 25 * 60_000 : 5 * DAY),
      ),
    })
    .where(eq(monitor.id, row.id));
}

// Updates get their times from the story, not from the seed run.
async function backdate(
  id: string,
  startsAt: Date,
  updateTimes: Date[],
  resolvedAt?: Date,
) {
  await statusDb
    .update(incident)
    .set({ startsAt, createdAt: startsAt, resolvedAt: resolvedAt ?? null })
    .where(eq(incident.id, id));
  const updates = await statusDb
    .select({ id: incidentUpdate.id })
    .from(incidentUpdate)
    .where(eq(incidentUpdate.incidentId, id))
    .orderBy(incidentUpdate.createdAt);
  for (const [index, update] of updates.entries()) {
    await statusDb
      .update(incidentUpdate)
      .set({ createdAt: updateTimes[index]! })
      .where(eq(incidentUpdate.id, update.id));
  }
}

const past = await createIncident(statusDb, actor, {
  kind: "incident",
  title: "Dashboard and API not loading",
  impact: "down",
  status: "investigating",
  body: "The dashboard and the API do not answer. We are looking into it.",
  monitorIds: [monitors.Dashboard!, monitors.API!],
});
await postUpdate(statusDb, actor, past.id, {
  status: "identified",
  body: "A database migration locked the `orders` table. We are stopping it.",
});
await postUpdate(statusDb, actor, past.id, {
  status: "monitoring",
  body: "The migration is stopped and requests go through again. We are watching the error rate.",
});
await postUpdate(statusDb, actor, past.id, {
  status: "resolved",
  body: "Everything works again. A postmortem follows.",
});
const pastStart = new Date(now.getTime() - 5 * DAY - 3 * HOUR);
await backdate(
  past.id,
  pastStart,
  [0, 14, 31, 58].map(
    (minutes) => new Date(pastStart.getTime() + minutes * 60_000),
  ),
  new Date(pastStart.getTime() + 58 * 60_000),
);
await savePostmortem(
  statusDb,
  actor,
  past.id,
  `## What happened

For 58 minutes the dashboard and the API did not answer. A database migration took a lock on the \`orders\` table, and every request that read orders waited for it.

## Impact

- The dashboard did not load for all customers.
- API calls timed out. Webhooks were sent again after the fix, so no data was lost.

## Cause

The migration added an index without \`CONCURRENTLY\`. On a large table this blocks reads until it ends.

## Fix

We stopped the migration and added the index again with \`CREATE INDEX CONCURRENTLY\`.

## Follow-ups

1. A check in CI refuses migrations that lock large tables.
2. Migrations run with a lock timeout of 5 seconds.
`,
);

const open = await createIncident(statusDb, actor, {
  kind: "incident",
  title: "Slow loading of the dashboard",
  impact: "degraded",
  status: "investigating",
  body: "We are investigating slow loading of the dashboard. Everything else works.",
  monitorIds: [monitors.Dashboard!],
});
await postUpdate(statusDb, actor, open.id, {
  status: "identified",
  body: "A report query runs much longer than usual. We are adding an index.",
});
const openStart = new Date(now.getTime() - 42 * 60_000);
await backdate(open.id, openStart, [
  openStart,
  new Date(now.getTime() - 15 * 60_000),
]);

const tomorrow = new Date(Math.ceil(now.getTime() / DAY) * DAY + 2 * HOUR);
await createIncident(statusDb, actor, {
  kind: "maintenance",
  title: "Database upgrade",
  body: "We upgrade the database to a new version. The API may answer slowly for up to 10 minutes.",
  monitorIds: [monitors.API!],
  startsAt: tomorrow,
  endsAt: new Date(tomorrow.getTime() + HOUR),
});

const publicPage = await createPage(statusDb, actor, {
  title: "Acme",
  slug: "acme",
  published: true,
});
await setPageMonitors(statusDb, actor, publicPage.id, [
  { monitorId: monitors.Website!, label: "Website" },
  { monitorId: monitors.Dashboard!, label: "Dashboard" },
  { monitorId: monitors.API!, label: "Public API" },
  { monitorId: monitors.Docs!, label: "Documentation" },
]);
await createPage(statusDb, actor, {
  title: "Acme internal",
  slug: "acme-internal",
  published: false,
});

await pool.end();
console.info("Seeded Acme: 5 monitors, 3 incidents, 2 status pages.");
