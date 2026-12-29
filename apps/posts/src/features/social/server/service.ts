import type { z } from "zod/v4";
import type { queuePostInput } from "~/features/social/input";
import type { SocialNetwork } from "~/features/social/network";
import type { ItemKind, ItemStatus, RunState } from "~/features/social/social";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { post } from "~/features/posts/server/schema";
import { isProfileNetwork, socialNetworkName } from "~/features/social/network";
import {
  socialBrief,
  socialItem,
  socialPicture,
  socialProfile,
  socialRun,
  socialWorker,
} from "~/features/social/server/schema";
import { threadUrl } from "~/features/social/thread-url";

type Actor = { workspaceId: string; userId: string };

// An agent that was closed in the middle never finishes its run.
const STOPPED_AFTER_MS = 30 * 60_000;

// The desktop app asks for work every 15 seconds.
const ONLINE_MS = 90_000;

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

export async function workerOf(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select()
    .from(socialWorker)
    .where(eq(socialWorker.workspaceId, workspaceId));
  return {
    dailyAt: row?.dailyAt ?? null,
    requestedAt: row?.requestedAt ?? null,
    computer: row?.computer ?? null,
    seenAt: row?.seenAt ?? null,
    online: Date.now() - (row?.seenAt?.getTime() ?? 0) < ONLINE_MS,
  };
}

export async function saveWorker(
  db: DbOrTx,
  workspaceId: string,
  set: Partial<Omit<typeof socialWorker.$inferInsert, "workspaceId">>,
) {
  await db
    .insert(socialWorker)
    .values({ workspaceId, ...set })
    .onConflictDoUpdate({ target: socialWorker.workspaceId, set });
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
        inArray(socialItem.status, ["sent", "skipped"]),
      ),
    )
    .orderBy(desc(socialItem.decidedAt))
    .limit(50);
}

// Approved texts on their way to the network.
export async function outgoingItems(db: DbOrTx, workspaceId: string) {
  const rows = await db
    .select()
    .from(socialItem)
    .where(
      and(
        eq(socialItem.workspaceId, workspaceId),
        inArray(socialItem.status, ["approved", "posting", "failed"]),
      ),
    )
    .orderBy(asc(socialItem.decidedAt));
  return rows.map((row) => ({
    ...row,
    stopped:
      row.status === "posting" &&
      row.postingAt !== null &&
      Date.now() - row.postingAt.getTime() > STOPPED_AFTER_MS,
  }));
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

// Moves an item on, only from one of the given statuses, so two people or agents never both do it.
async function moveItem(
  db: DbOrTx,
  workspaceId: string,
  itemId: string,
  from: ItemStatus[],
  set: Partial<typeof socialItem.$inferInsert>,
) {
  const [row] = await db
    .update(socialItem)
    .set(set)
    .where(
      and(
        eq(socialItem.id, itemId),
        eq(socialItem.workspaceId, workspaceId),
        inArray(socialItem.status, from),
      ),
    )
    .returning();
  if (!row) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "This one changed in the meantime. Look at it again.",
    });
  }
  return row;
}

const decidedNow = (actor: Actor) => ({
  decidedBy: actor.userId,
  decidedAt: new Date(),
});

export async function approveItem(
  db: DbOrTx,
  actor: Actor,
  input: { itemId: string; text: string },
) {
  await moveItem(db, actor.workspaceId, input.itemId, ["waiting"], {
    status: "approved",
    sentText: input.text,
    error: null,
    ...decidedNow(actor),
  });
}

// The app could not put the text on the page. Nothing was sent, so the person can try again.
export async function returnItem(
  db: DbOrTx,
  workspaceId: string,
  itemId: string,
  error: string,
) {
  await moveItem(db, workspaceId, itemId, ["approved"], {
    status: "waiting",
    error,
  });
}

export async function skipItem(db: DbOrTx, actor: Actor, itemId: string) {
  await moveItem(
    db,
    actor.workspaceId,
    itemId,
    ["waiting", "approved", "failed"],
    { status: "skipped", ...decidedNow(actor) },
  );
}

// The person sent it, or saw that an interrupted post did go out.
export async function markSent(db: DbOrTx, actor: Actor, itemId: string) {
  await moveItem(
    db,
    actor.workspaceId,
    itemId,
    ["waiting", "approved", "posting", "failed"],
    { status: "sent", error: null, ...decidedNow(actor) },
  );
}

// Back to the person's list, with the text they approved.
export async function reopenItem(db: DbOrTx, actor: Actor, itemId: string) {
  await moveItem(
    db,
    actor.workspaceId,
    itemId,
    ["approved", "posting", "failed"],
    { status: "waiting", error: null, postingAt: null },
  );
}

// The person pressed Enter on the filled-in page. The app calls this right before it clicks send, and
// each item passes once.
export function startPosting(db: DbOrTx, workspaceId: string, itemId: string) {
  return moveItem(db, workspaceId, itemId, ["approved"], {
    status: "posting",
    postingAt: new Date(),
  });
}

export async function finishPosting(
  db: DbOrTx,
  workspaceId: string,
  itemId: string,
  result: { url: string | null } | { error: string },
) {
  await moveItem(
    db,
    workspaceId,
    itemId,
    ["posting"],
    "error" in result
      ? { status: "failed", error: result.error }
      : { status: "sent", sentUrl: result.url, decidedAt: new Date() },
  );
}

export async function startRun(
  db: DbOrTx,
  actor: Actor & { agentName: string },
) {
  const [last] = await db
    .select()
    .from(socialRun)
    .where(eq(socialRun.workspaceId, actor.workspaceId))
    .orderBy(desc(socialRun.startedAt))
    .limit(1);
  if (last && stateOf(last) === "running") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Another run is going on already.",
    });
  }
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
    message: "No such open run. It may have ended.",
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
  if (item.kind === "post" && item.network === "instagram") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Instagram needs a picture, so the person makes that post.",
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

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Puts a post in the queue once per account. The person sends each one from the desktop app.
export async function queuePost(
  db: DbOrTx,
  actor: Actor,
  input: z.infer<typeof queuePostInput>,
) {
  const [own] = await db
    .select({ title: post.title })
    .from(post)
    .where(
      and(eq(post.id, input.postId), eq(post.workspaceId, actor.workspaceId)),
    );
  if (!own) {
    throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
  }
  const files = input.pictures.map((file) => Buffer.from(file, "base64"));
  if (files.some((file) => !file.subarray(0, 8).equals(PNG_START))) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Not a PNG picture." });
  }
  const profiles = await listProfiles(db, actor.workspaceId);
  await db.transaction(async (tx) => {
    const pictures = await tx
      .insert(socialPicture)
      .values(files.map((data) => ({ workspaceId: actor.workspaceId, data })))
      .returning({ id: socialPicture.id });
    await tx.insert(socialItem).values(
      input.items.map((item) => {
        const profile = profiles.find((row) => row.id === item.profileId);
        const picture = pictures[item.picture];
        if (!profile || !isProfileNetwork(profile.network) || !picture) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "This account cannot get posts.",
          });
        }
        return {
          workspaceId: actor.workspaceId,
          postId: input.postId,
          pictureId: picture.id,
          kind: "post" as const,
          network: profile.network,
          handle: profile.handle,
          title: own.title,
          why: `Your post for ${socialNetworkName[profile.network]}`,
          draft: item.text,
        };
      }),
    );
  });
}

export function itemsOfPost(db: DbOrTx, workspaceId: string, postId: string) {
  return db
    .select()
    .from(socialItem)
    .where(
      and(
        eq(socialItem.postId, postId),
        eq(socialItem.workspaceId, workspaceId),
      ),
    )
    .orderBy(desc(socialItem.createdAt));
}

export async function pictureOf(
  db: DbOrTx,
  workspaceId: string,
  pictureId: string,
) {
  const [row] = await db
    .select({ data: socialPicture.data })
    .from(socialPicture)
    .where(
      and(
        eq(socialPicture.id, pictureId),
        eq(socialPicture.workspaceId, workspaceId),
      ),
    );
  return row?.data ?? null;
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
