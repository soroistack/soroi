import type { Actor } from "~/features/social-api/server/token-actor";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { actorOf, json } from "~/features/social-api/server/token-actor";
import {
  approveInput,
  dailyAtSchema,
  itemInput,
} from "~/features/social/input";
import {
  composeUrl,
  SOCIAL_NETWORKS,
  takesDrafts,
} from "~/features/social/network";
import {
  addItem,
  approveItem,
  briefOf,
  decidedItems,
  finishPosting,
  finishRun,
  listProfiles,
  listRuns,
  logStep,
  markSent,
  outgoingItems,
  reopenItem,
  saveWorker,
  skipItem,
  startPosting,
  startRun,
  waitingItems,
  workerOf,
} from "~/features/social/server/service";
import { ITEM_KINDS } from "~/features/social/social";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// GET /api/social: everything the desktop app shows and works from. The app sends its computer's name
// only while it is ready to work, so the web app can say whether a computer is on.
export async function getSocial(request: Request) {
  const actor = await actorOf(request);
  if (actor instanceof Response) return actor;
  const { workspaceId } = actor;
  const computer = request.headers.get("x-computer")?.slice(0, 80);
  if (computer) {
    await saveWorker(db, workspaceId, { computer, seenAt: new Date() });
  }
  const [brief, profiles, worker, waiting, outgoing, decided, runs] =
    await Promise.all([
      briefOf(db, workspaceId),
      listProfiles(db, workspaceId),
      workerOf(db, workspaceId),
      waitingItems(db, workspaceId),
      outgoingItems(db, workspaceId),
      decidedItems(db, workspaceId),
      listRuns(db, workspaceId),
    ]);
  const answerable = <T extends { network: (typeof SOCIAL_NETWORKS)[number] }>(
    item: T,
  ) => ({ ...item, answerYourself: !takesDrafts(item.network) });
  return json({
    url: env.BASE_URL,
    brief,
    accounts: profiles.map(({ network, handle }) => ({ network, handle })),
    worker,
    waiting: waiting.map(answerable),
    outgoing: outgoing.map(answerable),
    decided: decided.map(answerable),
    runs: runs.slice(0, 10),
  });
}

const webUrl = z.url({ protocol: /^https?$/ }).max(2_000);
const runInput = z.object({ runId: z.uuid() });

function action<T>(
  input: z.ZodType<T>,
  run: (actor: Actor, input: T) => Promise<unknown>,
) {
  return async (actor: Actor, body: unknown) =>
    (await run(actor, input.parse(body))) ?? {};
}

const actions = new Map([
  [
    "approve",
    action(approveInput, (actor, body) => approveItem(db, actor, body)),
  ],
  [
    "skip",
    action(itemInput, (actor, body) => skipItem(db, actor, body.itemId)),
  ],
  [
    "mark-sent",
    action(itemInput, (actor, body) => markSent(db, actor, body.itemId)),
  ],
  [
    "reopen",
    action(itemInput, (actor, body) => reopenItem(db, actor, body.itemId)),
  ],
  [
    "look",
    action(z.object({}), (actor) =>
      saveWorker(db, actor.workspaceId, { requestedAt: new Date() }),
    ),
  ],
  [
    "daily",
    action(z.object({ dailyAt: dailyAtSchema }), (actor, body) =>
      saveWorker(db, actor.workspaceId, body),
    ),
  ],
  [
    "start-run",
    action(
      z.object({ agentName: z.string().trim().min(1).max(80) }),
      async (actor, body) => ({
        runId: (await startRun(db, { ...actor, ...body })).id,
      }),
    ),
  ],
  [
    "step",
    action(
      runInput.extend({ text: z.string().trim().min(1).max(300) }),
      (actor, body) => logStep(db, actor.workspaceId, body.runId, body.text),
    ),
  ],
  [
    "add-item",
    action(
      runInput.extend({
        kind: z.enum(ITEM_KINDS),
        network: z.enum(SOCIAL_NETWORKS),
        url: webUrl.optional(),
        title: z.string().trim().min(1).max(300),
        why: z.string().trim().min(1).max(500),
        draft: z.string().trim().max(5_000).default(""),
      }),
      async (actor, { runId, ...item }) => ({
        added: (await addItem(db, actor.workspaceId, runId, item)) !== null,
      }),
    ),
  ],
  [
    "finish-run",
    action(
      runInput.extend({
        summary: z.string().trim().min(1).max(500),
        failed: z.boolean(),
      }),
      (actor, { runId, ...body }) =>
        finishRun(db, actor.workspaceId, runId, body),
    ),
  ],
  [
    "start-posting",
    action(itemInput, async (actor, body) => {
      const item = await startPosting(db, actor.workspaceId, body.itemId);
      return {
        kind: item.kind,
        network: item.network,
        open: item.url ?? composeUrl[item.network],
        text: item.sentText,
      };
    }),
  ],
  [
    "finish-posting",
    action(
      itemInput.extend({
        url: webUrl.optional(),
        error: z.string().trim().min(1).max(500).optional(),
      }),
      (actor, body) =>
        finishPosting(
          db,
          actor.workspaceId,
          body.itemId,
          body.error ? { error: body.error } : { url: body.url ?? null },
        ),
    ),
  ],
]);

// POST /api/social/<action>: one change by the person (approve, skip, look) or by the run on their computer.
export async function postSocial(request: Request, name: string) {
  const run = actions.get(name);
  if (!run) return json({ error: "No such action." }, 404);
  const actor = await actorOf(request);
  if (actor instanceof Response) return actor;
  try {
    return json(await run(actor, await request.json().catch(() => ({}))));
  } catch (error) {
    if (error instanceof TRPCError && error.code !== "INTERNAL_SERVER_ERROR") {
      return json({ error: error.message }, 400);
    }
    if (error instanceof z.ZodError) {
      return json({ error: error.issues[0]?.message ?? "Not allowed." }, 400);
    }
    throw error;
  }
}
