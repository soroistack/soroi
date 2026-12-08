import type { AdAccount } from "~/features/accounts/server/schema";
import type { ChangeStatus, ChangeValue } from "~/features/changes/change";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { findAccount, listAccounts } from "~/features/accounts/server/service";
import { change } from "~/features/changes/server/schema";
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

// A change a member makes in the app. It runs at once and goes into the history.
export async function applyNow(db: DbOrTx, actor: Actor, input: ChangeInput) {
  const account = await findAccount(db, actor.workspaceId, input.accountId);
  const { id, name, before } = await target(db, account, input);
  if (unchanged(before, input.after)) return null;
  const campaignId = await applyOnPlatform(db, account, id, input.after);
  const [row] = await db
    .insert(change)
    .values({
      workspaceId: actor.workspaceId,
      accountId: account.id,
      campaignId,
      campaignName: name,
      kind: input.after.kind,
      before,
      after: input.after,
      reason: input.reason ?? "",
      status: "applied",
      createdBy: actor.userId,
      decidedBy: actor.userId,
      decidedAt: new Date(),
    })
    .returning();
  return row ?? null;
}

// A change from an agent. It waits until a member approves it in the app.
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
      status: "proposed",
      agentName: actor.agentName,
      createdBy: actor.userId,
    })
    .returning();
  if (!row) throw new Error("The proposal was not saved.");
  return row;
}

async function proposal(db: DbOrTx, workspaceId: string, changeId: string) {
  const [row] = await db
    .select()
    .from(change)
    .where(and(eq(change.id, changeId), eq(change.workspaceId, workspaceId)));
  if (!row) {
    throw new TRPCError({ code: "NOT_FOUND", message: "No such change." });
  }
  if (row.status !== "proposed") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Someone already decided this change.",
    });
  }
  return row;
}

// Applies a proposal on the platform. A platform error marks it failed with the error text.
export async function approve(db: DbOrTx, actor: Actor, changeId: string) {
  const row = await proposal(db, actor.workspaceId, changeId);
  const account = await findAccount(db, actor.workspaceId, row.accountId);
  let error: string | null = null;
  let campaignId = row.campaignId;
  try {
    campaignId = await applyOnPlatform(db, account, row.campaignId, row.after);
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "The platform refused it.";
  }
  await db
    .update(change)
    .set({
      status: error ? "failed" : "applied",
      campaignId,
      error,
      decidedBy: actor.userId,
      decidedAt: new Date(),
    })
    .where(eq(change.id, row.id));
  if (error) throw new TRPCError({ code: "BAD_GATEWAY", message: error });
}

export async function reject(db: DbOrTx, actor: Actor, changeId: string) {
  const row = await proposal(db, actor.workspaceId, changeId);
  await db
    .update(change)
    .set({
      status: "rejected",
      decidedBy: actor.userId,
      decidedAt: new Date(),
    })
    .where(eq(change.id, row.id));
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
