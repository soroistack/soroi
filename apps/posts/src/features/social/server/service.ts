import type { SocialNetwork } from "~/features/social/network";
import type { ItemStatus, RunState } from "~/features/social/social";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  inArray,
  sql,
} from "drizzle-orm";
import { socialNetworkName } from "~/features/social/network";
import {
  socialBrand,
  socialItem,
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
  network: SocialNetwork;
  url: string;
  title: string;
  why: string;
  draft: string;
};

const conflict = (message: string) =>
  new TRPCError({ code: "CONFLICT", message });

export async function listBrands(db: DbOrTx, workspaceId: string) {
  const brands = await db
    .select()
    .from(socialBrand)
    .where(eq(socialBrand.workspaceId, workspaceId))
    .orderBy(asc(socialBrand.name));
  const accounts = await db
    .select()
    .from(socialProfile)
    .where(eq(socialProfile.workspaceId, workspaceId))
    .orderBy(asc(socialProfile.network));
  return brands.map((brand) => ({
    ...brand,
    accounts: accounts.filter((account) => account.brandId === brand.id),
  }));
}

export async function brandOf(
  db: DbOrTx,
  workspaceId: string,
  brandId: string,
) {
  const brand = (await listBrands(db, workspaceId)).find(
    (row) => row.id === brandId,
  );
  if (!brand) {
    throw new TRPCError({ code: "NOT_FOUND", message: "No such brand." });
  }
  return brand;
}

// A part of a folder name and of a command, so only plain letters.
function spaceOf(name: string) {
  const plain = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-|-$/g, "");
  return plain || "brand";
}

export async function addBrand(db: DbOrTx, actor: Actor, name: string) {
  const [brand] = await db
    .insert(socialBrand)
    .values({
      workspaceId: actor.workspaceId,
      createdBy: actor.userId,
      name,
      space: spaceOf(name),
    })
    .onConflictDoNothing()
    .returning({ id: socialBrand.id });
  if (!brand) throw conflict("You have a brand with this name.");
  return brand;
}

const ownBrand = (workspaceId: string, brandId: string) =>
  and(eq(socialBrand.id, brandId), eq(socialBrand.workspaceId, workspaceId));

export async function saveBrief(
  db: DbOrTx,
  workspaceId: string,
  brandId: string,
  brief: string,
) {
  await db
    .update(socialBrand)
    .set({ brief })
    .where(ownBrand(workspaceId, brandId));
}

export async function removeBrand(
  db: DbOrTx,
  workspaceId: string,
  brandId: string,
) {
  await db.delete(socialBrand).where(ownBrand(workspaceId, brandId));
}

export async function addAccount(
  db: DbOrTx,
  actor: Actor,
  input: { brandId: string; network: SocialNetwork; handle: string },
) {
  await brandOf(db, actor.workspaceId, input.brandId);
  const [account] = await db
    .insert(socialProfile)
    .values({
      workspaceId: actor.workspaceId,
      createdBy: actor.userId,
      ...input,
    })
    .onConflictDoNothing()
    .returning({ id: socialProfile.id });
  if (!account) {
    throw conflict(
      `This brand has an account on ${socialNetworkName[input.network]} already, or another brand uses this one.`,
    );
  }
}

export async function removeAccount(
  db: DbOrTx,
  workspaceId: string,
  accountId: string,
) {
  await db
    .delete(socialProfile)
    .where(
      and(
        eq(socialProfile.id, accountId),
        eq(socialProfile.workspaceId, workspaceId),
      ),
    );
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

// Each thread with its brand and the account that answers it.
function selectItems(db: DbOrTx) {
  return db
    .select({
      ...getTableColumns(socialItem),
      brand: socialBrand.name,
      space: socialBrand.space,
      handle: sql<
        string | null
      >`coalesce(${socialItem.handle}, ${socialProfile.handle})`,
    })
    .from(socialItem)
    .innerJoin(socialBrand, eq(socialBrand.id, socialItem.brandId))
    .leftJoin(
      socialProfile,
      and(
        eq(socialProfile.brandId, socialItem.brandId),
        eq(socialProfile.network, socialItem.network),
      ),
    );
}

export function waitingItems(db: DbOrTx, workspaceId: string) {
  return selectItems(db)
    .where(
      and(
        eq(socialItem.workspaceId, workspaceId),
        eq(socialItem.status, "waiting"),
      ),
    )
    .orderBy(desc(socialItem.createdAt));
}

export function decidedItems(db: DbOrTx, workspaceId: string) {
  return selectItems(db)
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
  const rows = await selectItems(db)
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
    .select({ ...getTableColumns(socialRun), brand: socialBrand.name })
    .from(socialRun)
    .innerJoin(socialBrand, eq(socialBrand.id, socialRun.brandId))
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
    throw conflict("This one changed in the meantime. Look at it again.");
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
  const [account] = await db
    .select({ handle: socialProfile.handle })
    .from(socialItem)
    .innerJoin(
      socialProfile,
      and(
        eq(socialProfile.brandId, socialItem.brandId),
        eq(socialProfile.network, socialItem.network),
      ),
    )
    .where(
      and(
        eq(socialItem.id, input.itemId),
        eq(socialItem.workspaceId, actor.workspaceId),
      ),
    );
  if (!account) {
    throw conflict("The brand has no account on this network any more.");
  }
  await moveItem(db, actor.workspaceId, input.itemId, ["waiting"], {
    status: "approved",
    handle: account.handle,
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
    handle: null,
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
    { status: "waiting", handle: null, error: null, postingAt: null },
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
  brandId: string,
) {
  await brandOf(db, actor.workspaceId, brandId);
  const [last] = await db
    .select()
    .from(socialRun)
    .where(eq(socialRun.workspaceId, actor.workspaceId))
    .orderBy(desc(socialRun.startedAt))
    .limit(1);
  if (last && stateOf(last) === "running") {
    throw conflict("Another run is going on already.");
  }
  const [run] = await db
    .insert(socialRun)
    .values({
      workspaceId: actor.workspaceId,
      brandId,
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
  const [run] = await db
    .update(socialRun)
    .set({ activeAt: new Date() })
    .where(openRun(workspaceId, runId))
    .returning({ brandId: socialRun.brandId });
  if (!run) throw noOpenRun();
  const { accounts } = await brandOf(db, workspaceId, run.brandId);
  if (!accounts.some((account) => account.network === item.network)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `This brand has no account on ${socialNetworkName[item.network]}.`,
    });
  }
  const [row] = await db
    .insert(socialItem)
    .values({
      ...item,
      workspaceId,
      brandId: run.brandId,
      runId,
      url: threadUrl(item.url),
    })
    .onConflictDoNothing()
    .returning({ id: socialItem.id });
  return row ?? null;
}

// When each brand was looked for last. A new brand counts from the day it was added, so an old "Look now"
// starts nothing for it.
export async function lastLooks(db: DbOrTx, workspaceId: string) {
  const rows = await db
    .select({
      brandId: socialBrand.id,
      at: sql`coalesce(max(${socialRun.startedAt}), ${socialBrand.createdAt})`.mapWith(
        socialRun.startedAt,
      ),
    })
    .from(socialBrand)
    .leftJoin(socialRun, eq(socialRun.brandId, socialBrand.id))
    .where(eq(socialBrand.workspaceId, workspaceId))
    .groupBy(socialBrand.id);
  return new Map(rows.map((row) => [row.brandId, row.at]));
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
