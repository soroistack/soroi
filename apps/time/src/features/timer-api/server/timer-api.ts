import type { EntryRow } from "~/features/entries/server/service";
import type { Actor } from "~/platform/actor";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { getFixRule } from "~/features/billing/server/service";
import { entryLength } from "~/features/clock/duration";
import {
  addDays,
  localDate,
  mondayOf,
  startOfDay,
} from "~/features/clock/zone";
import { applyFix } from "~/features/entries/server/fix-times";
import {
  listEntries,
  recentWork,
  runningEntry,
  startTimer,
  stopTimer,
} from "~/features/entries/server/service";
import { isAdminRole } from "~/features/members/roles";
import { resolveTimeZone } from "~/features/people/server/service";
import { timeZoneFromCookie } from "~/features/people/time-zone-cookie";
import { listCatalog } from "~/features/projects/server/service";
import { TIMER_SCOPE } from "~/features/timer-api/timer-scope";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const startInput = z.object({
  description: z.string().trim().max(500).optional(),
  projectId: z.uuid().nullable().optional(),
});

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

// A cookie POST must come from Time itself or from a browser extension. A web page cannot send a
// chrome-extension:// origin, so other sites cannot start or stop a timer with the person's cookie.
function trustedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  return (
    origin === new URL(env.BASE_URL).origin ||
    origin.startsWith("chrome-extension://")
  );
}

// The desktop app sends a `tm_` token with the "time" scope. The extension sends the session cookie.
async function actorOf(request: Request): Promise<Actor | Response> {
  const scoped = auth.withRequest(request);
  const session = await scoped.session();
  if (!session) return json({ error: "Sign in to Soroi Time." }, 401);
  if (session.session.method === "token") {
    if (!session.scopes?.includes(TIMER_SCOPE)) {
      return json({ error: "This token cannot use the timer." }, 403);
    }
  } else if (request.method !== "GET" && !trustedOrigin(request)) {
    return json({ error: "Not allowed from this origin." }, 403);
  }
  const current = await scoped.workspaces.current();
  if (!current) return json({ error: "Pick a workspace first." }, 403);
  return {
    userId: session.user.id,
    workspaceId: current.workspace.id,
    isAdmin: isAdminRole(current.role),
    timeZone: await resolveTimeZone(
      db,
      session.user.id,
      timeZoneFromCookie(request.headers.get("cookie")),
    ),
  };
}

async function timerState(actor: Actor) {
  const today = localDate(new Date(), actor.timeZone);
  const monday = mondayOf(today);
  const [running, recent, catalog, week, fixRule] = await Promise.all([
    runningEntry(db, actor),
    recentWork(db, actor),
    listCatalog(db, actor),
    listEntries(db, actor, {
      from: startOfDay(monday, actor.timeZone),
      to: startOfDay(addDays(monday, 7), actor.timeZone),
    }),
    getFixRule(db, actor),
  ]);
  const now = Date.now();
  const todayStart = startOfDay(today, actor.timeZone);
  const todayEntries = week.filter((item) => item.startedAt >= todayStart);
  const projects = catalog.projects
    .filter((item) => !item.archived)
    .map((item) => ({
      id: item.id,
      name: item.name,
      client: item.clientName,
      color: item.color,
    }));
  const byId = new Map(projects.map((item) => [item.id, item]));
  const view = (entry: EntryRow) => ({
    id: entry.id,
    description: entry.description,
    projectId: entry.projectId,
    startedAt: entry.startedAt.toISOString(),
    endedAt: entry.endedAt?.toISOString() ?? null,
  });
  return {
    running: running ? view(running) : null,
    recent: recent.filter(
      (item) => item.projectId === null || byId.has(item.projectId),
    ),
    projects,
    today: todayEntries.map(view),
    todayMs: todayEntries.reduce(
      (sum, item) => sum + entryLength(item, now),
      0,
    ),
    weekMs: week.reduce((sum, item) => sum + entryLength(item, now), 0),
    // The rule POST /api/timer/fix uses. The person sets it with "Fix times" on the web.
    fixRule,
    url: env.BASE_URL,
  };
}

async function run(
  request: Request,
  action: (actor: Actor) => Promise<unknown>,
) {
  const actor = await actorOf(request);
  if (actor instanceof Response) return actor;
  try {
    await action(actor);
    return json(await timerState(actor));
  } catch (error) {
    if (error instanceof TRPCError && error.code !== "INTERNAL_SERVER_ERROR") {
      return json({ error: error.message }, 400);
    }
    if (error instanceof z.ZodError) {
      return json({ error: "Send a description and a project id." }, 400);
    }
    throw error;
  }
}

// GET /api/timer: the running timer, recent work, the projects to pick from, today's entries and the week's total.
export const getTimer = (request: Request) =>
  run(request, async () => undefined);

// POST /api/timer/start { description?, projectId? }: stops a running timer and starts a new one.
export const postStart = (request: Request) =>
  run(request, async (actor) => {
    const body = startInput.parse(await request.json().catch(() => ({})));
    await startTimer(db, actor, body);
  });

// POST /api/timer/stop
export const postStop = (request: Request) =>
  run(request, (actor) => stopTimer(db, actor));

// POST /api/timer/fix: makes this week's finished entries as long as the person's "Fix times" rule asks.
export const postFix = (request: Request) =>
  run(request, async (actor) => {
    const today = localDate(new Date(), actor.timeZone);
    const monday = mondayOf(today);
    await applyFix(db, actor, {
      from: startOfDay(monday, actor.timeZone),
      to: startOfDay(addDays(monday, 7), actor.timeZone),
      rule: await getFixRule(db, actor),
    });
  });
