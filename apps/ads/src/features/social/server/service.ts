import type { SocialNetwork } from "~/features/social/network";
import type { ItemKind, RunState } from "~/features/social/social";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, count, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { socialNetworkName, takesDrafts } from "~/features/social/network";
import {
  socialBrief,
  socialItem,
  socialProfile,
  socialRun,
} from "~/features/social/server/schema";
import { threadUrl } from "~/features/social/thread-url";

type Actor = { workspaceId: string; userId: string };

// An agent that was closed in the middle never finishes its run.
const STOPPED_AFTER_MS = 30 * 60_000;

export type NewItem = {
  kind: ItemKind;
  network: SocialNetwork;
  url?: string;
  title: string;
  why: string;
  draft: string;
};

export function listProfiles(db: DbOrTx, workspaceId: string) {
  return db
    .select()
    .from(socialProfile)
    .where(eq(socialProfile.workspaceId, workspaceId))
    .orderBy(asc(socialProfile.network), asc(socialProfile.handle));
}

export async function addProfile(
  db: DbOrTx,
  actor: Actor,
  input: { network: SocialNetwork; handle: string },
) {
  await db
    .insert(socialProfile)
    .values({
      workspaceId: actor.workspaceId,
      createdBy: actor.userId,
      ...input,
    })
    .onConflictDoNothing();
}

export async function removeProfile(
  db: DbOrTx,
  workspaceId: string,
  profileId: string,
) {
  await db
    .delete(socialProfile)
    .where(
      and(
        eq(socialProfile.id, profileId),
        eq(socialProfile.workspaceId, workspaceId),
      ),
    );
}

export async function briefOf(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select({ text: socialBrief.text })
    .from(socialBrief)
    .where(eq(socialBrief.workspaceId, workspaceId));
  return row?.text ?? "";
}

export async function saveBrief(db: DbOrTx, actor: Actor, text: string) {
  await db
    .insert(socialBrief)
    .values({ workspaceId: actor.workspaceId, text, updatedBy: actor.userId })
    .onConflictDoUpdate({
      target: socialBrief.workspaceId,
      set: { text, updatedBy: actor.userId, updatedAt: new Date() },
    });
}

export function waitingItems(db: DbOrTx, workspaceId: string) {
  return db
    .select()
    .from(socialItem)
    .where(
      and(
        eq(socialItem.workspaceId, workspaceId),
        eq(socialItem.status, "waiting"),
      ),
    )
    .orderBy(desc(socialItem.createdAt));
}

export function decidedItems(db: DbOrTx, workspaceId: string) {
  return db
    .select()
    .from(socialItem)
    .where(
      and(
        eq(socialItem.workspaceId, workspaceId),
        ne(socialItem.status, "waiting"),
      ),
    )
    .orderBy(desc(socialItem.decidedAt))
    .limit(50);
}

function stateOf(run: typeof socialRun.$inferSelect): RunState {
  if (run.failed) return "failed";
  if (run.finishedAt) return "done";
  return Date.now() - run.activeAt.getTime() > STOPPED_AFTER_MS
    ? "stopped"
    : "running";
}

export async function listRuns(db: DbOrTx, workspaceId: string) {
  const runs = await db
    .select()
    .from(socialRun)
    .where(eq(socialRun.workspaceId, workspaceId))
    .orderBy(desc(socialRun.startedAt))
    .limit(30);
  if (runs.length === 0) return [];
  const found = await db
    .select({ runId: socialItem.runId, items: count() })
    .from(socialItem)
    .where(
      inArray(
        socialItem.runId,
        runs.map((run) => run.id),
      ),
    )
    .groupBy(socialItem.runId);
  return runs.map((run) => ({
    ...run,
    state: stateOf(run),
    items: found.find((row) => row.runId === run.id)?.items ?? 0,
  }));
}

export async function decideItem(
  db: DbOrTx,
  actor: Actor,
  input: { itemId: string; status: "sent" | "skipped"; text: string },
) {
  const [row] = await db
    .update(socialItem)
    .set({
      status: input.status,
      sentText: input.status === "sent" ? input.text : null,
      decidedBy: actor.userId,
      decidedAt: new Date(),
    })
    .where(
      and(
        eq(socialItem.id, input.itemId),
        eq(socialItem.workspaceId, actor.workspaceId),
        eq(socialItem.status, "waiting"),
      ),
    )
    .returning({ id: socialItem.id });
  if (!row) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "This one was already sent or skipped.",
    });
  }
}

export async function startRun(
  db: DbOrTx,
  actor: Actor & { agentName: string },
) {
  const [run] = await db
    .insert(socialRun)
    .values({
      workspaceId: actor.workspaceId,
      startedBy: actor.userId,
      agentName: actor.agentName,
    })
    .returning({ id: socialRun.id });
  if (!run) throw new Error("The run was not saved.");
  return run;
}

const openRun = (workspaceId: string, runId: string) =>
  and(
    eq(socialRun.id, runId),
    eq(socialRun.workspaceId, workspaceId),
    sql`${socialRun.finishedAt} is null`,
  );

const noOpenRun = () =>
  new TRPCError({
    code: "NOT_FOUND",
    message: "No such open run. Call start_social_run first.",
  });

export async function logStep(
  db: DbOrTx,
  workspaceId: string,
  runId: string,
  text: string,
) {
  const step = JSON.stringify([{ at: new Date().toISOString(), text }]);
  const [run] = await db
    .update(socialRun)
    .set({
      steps: sql`${socialRun.steps} || ${step}::jsonb`,
      activeAt: new Date(),
    })
    .where(openRun(workspaceId, runId))
    .returning({ id: socialRun.id });
  if (!run) throw noOpenRun();
}

export async function addItem(
  db: DbOrTx,
  workspaceId: string,
  runId: string,
  item: NewItem,
) {
  if (item.kind === "reply" && !item.url) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "A reply needs the url of its thread.",
    });
  }
  if (item.draft && !takesDrafts(item.network)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `${socialNetworkName[item.network]} does not allow AI-written comments. Add the thread without a draft.`,
    });
  }
  const [run] = await db
    .update(socialRun)
    .set({ activeAt: new Date() })
    .where(openRun(workspaceId, runId))
    .returning({ id: socialRun.id });
  if (!run) throw noOpenRun();
  const [row] = await db
    .insert(socialItem)
    .values({
      ...item,
      workspaceId,
      runId,
      url: item.kind === "reply" && item.url ? threadUrl(item.url) : null,
    })
    .onConflictDoNothing()
    .returning({ id: socialItem.id });
  return row ?? null;
}

export async function finishRun(
  db: DbOrTx,
  workspaceId: string,
  runId: string,
  input: { summary: string; failed: boolean },
) {
  const now = new Date();
  const [run] = await db
    .update(socialRun)
    .set({ ...input, finishedAt: now, activeAt: now })
    .where(openRun(workspaceId, runId))
    .returning({ id: socialRun.id });
  if (!run) throw noOpenRun();
}
