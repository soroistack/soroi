import type { AdAccount } from "~/features/accounts/server/schema";
import type { ChangeStatus, ChangeValue } from "~/features/changes/change";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { adAccount } from "~/features/accounts/server/schema";
import { findAccount, listAccounts } from "~/features/accounts/server/service";
import { change } from "~/features/changes/server/schema";
import { readOnly } from "~/features/google/server/google-api";
import { authUser } from "~/features/people/server/auth-tables";
import { boostName } from "~/features/platforms/boost-name";
import { platformApi } from "~/features/platforms/server/platform-api";

export type ChangeInput = {
  accountId: string;
  campaignId: string;
  after: ChangeValue;
  reason?: string;
};

type Actor = { workspaceId: string; userId: string };

const NOT_CONFIRMED =
  "The platform did not confirm this change. Check it there before you try again.";

const creator = alias(authUser, "creator");
const decider = alias(authUser, "decider");

export async function listChanges(
  db: DbOrTx,
  workspaceId: string,
  filter: {
    status?: ChangeStatus[];
    accountId?: string;
    campaignId?: string;
    limit?: number;
  } = {},
) {
  const rows = await db
    .select({
      change,
      createdByName: creator.name,
      createdByEmail: creator.email,
      decidedByName: decider.name,
      decidedByEmail: decider.email,
    })
    .from(change)
    .leftJoin(creator, eq(creator.id, change.createdBy))
    .leftJoin(decider, eq(decider.id, change.decidedBy))
    .where(
      and(
        eq(change.workspaceId, workspaceId),
        filter.status ? inArray(change.status, filter.status) : undefined,
        filter.accountId ? eq(change.accountId, filter.accountId) : undefined,
        filter.campaignId
          ? eq(change.campaignId, filter.campaignId)
          : undefined,
      ),
    )
    .orderBy(desc(change.createdAt))
    .limit(filter.limit ?? 200);
  return rows.map((row) => ({
    ...row.change,
    createdByName: row.createdByName ?? row.createdByEmail ?? "Someone",
    decidedByName: row.decidedByName ?? row.decidedByEmail ?? null,
  }));
}

export type ChangeRow = Awaited<ReturnType<typeof listChanges>>[number];

// What the change is about and the value it replaces. A boost is about a page post, because
// its campaign does not exist yet.
async function target(db: DbOrTx, account: AdAccount, input: ChangeInput) {
  if (!account.demo) throw readOnly();
  const api = platformApi(db, account);
  if (input.after.kind === "boost") {
    const posts = await api.pagePosts(account);
    const post = posts.find((row) => row.id === input.campaignId);
    if (!post) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "No such page post in this account.",
      });
    }
    return { id: post.id, name: boostName(post.text), before: null };
  }
  const campaigns = await api.campaigns(account);
  const campaign = campaigns.find((row) => row.id === input.campaignId);
  if (!campaign) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No such campaign in this account.",
    });
  }
  const before: ChangeValue | null =
    input.after.kind === "budget"
      ? { kind: "budget", dailyBudget: campaign.dailyBudget }
      : input.after.kind === "status"
        ? { kind: "status", status: campaign.status }
        : null;
  return { id: campaign.id, name: campaign.name, before };
}

function unchanged(before: ChangeValue | null, after: ChangeValue) {
  return before !== null && JSON.stringify(before) === JSON.stringify(after);
}

// Runs the change on the platform. Returns the campaign id, which is new for a boost.
async function applyOnPlatform(
  db: DbOrTx,
  account: AdAccount,
  campaignId: string,
  after: ChangeValue,
) {
  const api = platformApi(db, account);
  if (after.kind === "budget") {
    await api.setDailyBudget(account, campaignId, after.dailyBudget);
  } else if (after.kind === "status") {
    await api.setStatus(account, campaignId, after.status);
  } else if (after.kind === "boost") {
    return api.boostPost(account, {
      postId: after.postId,
      text: after.text,
      dailyBudget: after.dailyBudget,
      days: after.days,
    });
  } else {
    await api.createAd(account, campaignId, {
      headline: after.headline,
      body: after.body,
      cta: after.cta,
      link: after.link,
      postId: after.postId,
      postTitle: after.postTitle,
    });
  }
  return campaignId;
}

// Runs a saved change on the platform. The row is "failed" before the call and "applied" only after
// it, so when Ads stops in between, nothing runs the change a second time.
async function run(
  db: DbOrTx,
  account: AdAccount,
  row: typeof change.$inferSelect,
) {
  let campaignId: string;
  try {
    if (row.agentName) await refuseStale(db, account, row);
    campaignId = await applyOnPlatform(db, account, row.campaignId, row.after);
  } catch (cause) {
    if (!(cause instanceof TRPCError)) {
      // The raw error can hold queries or tokens, so people get a fixed text.
      console.error("A platform call failed", cause);
      throw new TRPCError({ code: "BAD_GATEWAY", message: NOT_CONFIRMED });
    }
    await db
      .update(change)
      .set({ error: cause.message })
      .where(eq(change.id, row.id));
    throw cause;
  }
  const [done] = await db
    .update(change)
    .set({ status: "applied", campaignId, error: null })
    .where(eq(change.id, row.id))
    .returning();
  return done ?? null;
}

// The person approved "30 to 25". When the budget is 10 by now, 25 is a raise nobody approved.
async function refuseStale(
  db: DbOrTx,
  account: AdAccount,
  row: typeof change.$inferSelect,
) {
  const { before } = await target(db, account, row);
  if (JSON.stringify(before) !== JSON.stringify(row.before)) {
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "The campaign changed after this was proposed, so nothing ran. Ask your agent for a new proposal.",
    });
  }
}

// A change a member makes in the app. It runs at once and goes into the history.
export async function applyNow(db: DbOrTx, actor: Actor, input: ChangeInput) {
  const account = await findAccount(db, actor.workspaceId, input.accountId);
  const { id, name, before } = await target(db, account, input);
  if (unchanged(before, input.after)) return null;
  const [row] = await db
    .insert(change)
    .values({
      workspaceId: actor.workspaceId,
      accountId: account.id,
      campaignId: id,
      campaignName: name,
      kind: input.after.kind,
      before,
      after: input.after,
      reason: input.reason ?? "",
      status: "failed",
      error: NOT_CONFIRMED,
      createdBy: actor.userId,
      decidedBy: actor.userId,
      decidedAt: new Date(),
    })
    .returning();
  if (!row) throw new Error("The change was not saved.");
  return run(db, account, row);
}

// A change from an agent. It waits until a member approves it in the app. An agent that sends the
// same change again gets the proposal that already waits.
export async function propose(
  db: DbOrTx,
  actor: Actor & { agentName: string },
  input: ChangeInput,
) {
  const account = await findAccount(db, actor.workspaceId, input.accountId);
  const { id, name, before } = await target(db, account, input);
  if (unchanged(before, input.after)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `"${name}" already has this value.`,
    });
  }
  return db.transaction(async (tx) => {
    // One proposal per account at a time, so a retry finds the first one.
    await tx
      .select({ id: adAccount.id })
      .from(adAccount)
      .where(eq(adAccount.id, account.id))
      .for("no key update");
    const [waiting] = await tx
      .select()
      .from(change)
      .where(
        and(
          eq(change.accountId, account.id),
          eq(change.campaignId, id),
          eq(change.status, "proposed"),
          sql`${change.before} is not distinct from ${before && JSON.stringify(before)}::jsonb`,
          sql`${change.after} = ${JSON.stringify(input.after)}::jsonb`,
        ),
      );
    if (waiting) return waiting;
    const [row] = await tx
      .insert(change)
      .values({
        workspaceId: actor.workspaceId,
        accountId: account.id,
        campaignId: id,
        campaignName: name,
        kind: input.after.kind,
        before,
        after: input.after,
        reason: input.reason ?? "",
        status: "proposed",
        agentName: actor.agentName,
        createdBy: actor.userId,
      })
      .returning();
    if (!row) throw new Error("The proposal was not saved.");
    return row;
  });
}

// Saves a decision only while the proposal still waits, so one proposal gets one decision.
async function decide(
  db: DbOrTx,
  actor: Actor,
  changeId: string,
  values: { status: ChangeStatus; error?: string },
) {
  const own = and(
    eq(change.id, changeId),
    eq(change.workspaceId, actor.workspaceId),
  );
  const [row] = await db
    .update(change)
    .set({ ...values, decidedBy: actor.userId, decidedAt: new Date() })
    .where(and(own, eq(change.status, "proposed")))
    .returning();
  if (row) return row;
  const [found] = await db.select({ id: change.id }).from(change).where(own);
  throw found
    ? new TRPCError({
        code: "CONFLICT",
        message: "Someone already decided this change.",
      })
    : new TRPCError({ code: "NOT_FOUND", message: "No such change." });
}

// Applies a proposal on the platform.
export async function approve(db: DbOrTx, actor: Actor, changeId: string) {
  const row = await decide(db, actor, changeId, {
    status: "failed",
    error: NOT_CONFIRMED,
  });
  const account = await findAccount(db, actor.workspaceId, row.accountId);
  await run(db, account, row);
}

export async function reject(db: DbOrTx, actor: Actor, changeId: string) {
  await decide(db, actor, changeId, { status: "rejected" });
}

// Proposals with their account's platform.
export async function waitingChanges(db: DbOrTx, workspaceId: string) {
  const [rows, accounts] = await Promise.all([
    listChanges(db, workspaceId, { status: ["proposed"] }),
    listAccounts(db, workspaceId),
  ]);
  const platformOf = new Map(
    accounts.map((account) => [account.id, account.platform]),
  );
  return rows.map((row) => ({
    ...row,
    platform: platformOf.get(row.accountId) ?? null,
  }));
}
