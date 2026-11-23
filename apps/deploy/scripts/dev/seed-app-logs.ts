// Seeds about a day of runtime logs for every app of the pilot user, so the Logs tab has data in
// development. Lines go through the same ingest as the agent's, so levels are detected the same way.
// shop crashes once, runs out of memory once and gets a new version. api prints a Python traceback.
// Run: node_modules/.bin/dotenv -- node_modules/.bin/tsx scripts/dev/seed-app-logs.ts [email]
import { randomUUID } from "node:crypto";
import { and, asc, eq, isNull } from "drizzle-orm";

import type { AppLogRequest } from "../../src/features/apps/host-protocol";
import { user } from "../../src/features/accounts/server/auth-schema";
import { ingestAppLogs } from "../../src/features/app-logs/server/ingest";
import {
  App,
  AppServer,
  Deployment,
} from "../../src/features/apps/server/schema";
import { WorkspaceMember } from "../../src/features/workspaces/server/schema";
import { db, pool } from "../../src/platform/db";
import { env } from "../../src/platform/env";
import { requireDevelopment } from "./require-development";

type Line = AppLogRequest["batches"][number]["lines"][number];

const HOUR = 60 * 60 * 1000;

function at(ms: number) {
  return new Date(ms).toISOString().replace("Z", "000000Z");
}

function pino(level: number, msg: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ level, time: 0, pid: 1, msg, ...extra });
}

// What each kind of app prints. `t` is milliseconds from the start of the window.
function shopLines(start: number): { t: number; line: Omit<Line, "at"> }[] {
  const out: { t: number; line: Omit<Line, "at"> }[] = [];
  const say = (t: number, text: string, stream: Line["stream"] = "stdout") =>
    out.push({ t, line: { stream, text } });
  say(0, pino(30, "Server listening on http://0.0.0.0:3000"));
  for (let minute = 1; minute < 26 * 60; minute += 7) {
    const path = ["/", "/cart", "/products/42", "/api/checkout"][minute % 4];
    const status = minute % 97 === 0 ? 500 : 200;
    say(
      minute * 60_000,
      pino(status === 500 ? 50 : 30, "request completed", {
        req: { method: "GET", url: path },
        res: { statusCode: status },
        responseTime: (minute % 40) + 3,
      }),
    );
    if (minute % 61 === 0)
      say(
        minute * 60_000 + 900,
        pino(40, "Slow query", { ms: 1840, query: "select * from orders" }),
      );
  }
  const crash = 9 * HOUR;
  say(
    crash,
    "TypeError: Cannot read properties of undefined (reading 'price')",
    "stderr",
  );
  say(crash + 1, "    at cartTotal (/app/dist/cart.js:18:31)", "stderr");
  say(
    crash + 2,
    "    at async POST (/app/dist/routes/checkout.js:44:17)",
    "stderr",
  );
  out.push({
    t: crash + 50,
    line: {
      stream: "dokkr",
      text: "The app crashed with exit code 1. Docker starts it again.",
      level: "error",
    },
  });
  say(crash + 2_000, pino(30, "Server listening on http://0.0.0.0:3000"));
  const oom = 17 * HOUR;
  say(
    oom - 3_000,
    pino(40, "Heap usage high", { heapUsedMb: 241, limitMb: 256 }),
  );
  out.push({
    t: oom,
    line: {
      stream: "dokkr",
      text: "The app ran out of memory and was stopped (exit code 137). Docker starts it again.",
      level: "error",
    },
  });
  say(oom + 2_500, pino(30, "Server listening on http://0.0.0.0:3000"));
  return out.map((entry) => ({ ...entry, t: entry.t + start }));
}

function apiLines(start: number) {
  const out: { t: number; line: Omit<Line, "at"> }[] = [];
  const say = (t: number, text: string, stream: Line["stream"] = "stderr") =>
    out.push({ t: start + t, line: { stream, text } });
  say(0, "INFO:     Started server process [1]");
  say(
    10,
    "INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)",
  );
  for (let minute = 2; minute < 26 * 60; minute += 11) {
    say(
      minute * 60_000,
      `INFO:     10.0.1.${minute % 200}:5123 - "GET /v1/items HTTP/1.1" 200 OK`,
      "stdout",
    );
  }
  const error = 13 * HOUR;
  say(error, "ERROR:    Exception in ASGI application");
  say(error + 1, "Traceback (most recent call last):");
  say(error + 2, '  File "/app/api/items.py", line 31, in list_items');
  say(error + 3, "    rows = await db.fetch(query)");
  say(
    error + 4,
    "asyncpg.exceptions.TooManyConnectionsError: sorry, too many clients already",
  );
  say(error + 60_000, "WARNING:  Pool exhausted, retrying in 2s");
  return out;
}

function guestbookLines(start: number) {
  const out: { t: number; line: Omit<Line, "at"> }[] = [];
  for (let minute = 0; minute < 26 * 60; minute += 23) {
    out.push({
      t: start + minute * 60_000,
      line: {
        stream: "stdout",
        text: `time=${new Date(start + minute * 60_000).toISOString()} level=info msg="new entry" author=guest${minute % 13}`,
      },
    });
  }
  out.push({
    t: start + 20 * HOUR,
    line: {
      stream: "stdout",
      text: 'level=warn msg="spam filter rejected entry" score=0.93',
    },
  });
  return out;
}

async function main() {
  requireDevelopment(env.APP_ENV);
  const email = process.argv[2] ?? "pilot@orbit.test";
  const [owner] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email));
  if (!owner) throw new Error(`No user ${email}. Run seed-apps.ts first.`);
  const memberships = await db
    .select({ workspaceId: WorkspaceMember.workspaceId })
    .from(WorkspaceMember)
    .where(eq(WorkspaceMember.userId, owner.id));
  const end = Date.now();
  const start = end - 26 * HOUR;
  let stored = 0;
  for (const { workspaceId } of memberships) {
    const apps = await db
      .select({ id: App.id, slug: App.slug, appServerId: App.appServerId })
      .from(App)
      .where(and(eq(App.workspaceId, workspaceId), isNull(App.deletedAt)));
    for (const app of apps) {
      if (!app.appServerId) continue;
      const [server] = await db
        .select()
        .from(AppServer)
        .where(eq(AppServer.id, app.appServerId));
      if (!server) continue;
      const deployments = await db
        .select({ id: Deployment.id })
        .from(Deployment)
        .where(eq(Deployment.appId, app.id))
        .orderBy(asc(Deployment.number));
      const latest = deployments.at(-1)?.id ?? null;
      const previous = deployments.at(-2)?.id ?? latest;
      const timeline =
        app.slug === "shop"
          ? shopLines(start)
          : app.slug === "api"
            ? apiLines(start)
            : guestbookLines(start);
      timeline.sort((a, b) => a.t - b.t);
      // The last few hours ran on the newest version, so the view shows a version change.
      const switchAt = end - 4 * HOUR;
      for (const [deploymentId, part] of [
        [previous, timeline.filter((entry) => entry.t < switchAt)],
        [latest, timeline.filter((entry) => entry.t >= switchAt)],
      ] as const) {
        for (let index = 0; index < part.length; index += 1_000) {
          const lines = part
            .slice(index, index + 1_000)
            .map((entry) => ({ ...entry.line, at: at(entry.t) }));
          if (lines.length === 0) continue;
          const result = await ingestAppLogs(db, {
            server,
            body: {
              batches: [
                {
                  batchId: randomUUID(),
                  appSlug: app.slug,
                  deploymentId,
                  lines,
                },
              ],
            },
          });
          if (!result.ok) throw new Error(result.error);
          stored += result.stored;
        }
      }
    }
  }
  console.log(`Stored ${stored} log lines for ${email}.`);
}

try {
  await main();
} finally {
  await pool.end();
}
