import type { AdAccount } from "~/features/accounts/server/schema";
import type { ChangeStatus, ChangeValue } from "~/features/changes/change";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { findAccount } from "~/features/accounts/server/service";
import { change } from "~/features/changes/server/schema";
import { authUser } from "~/features/people/server/auth-tables";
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

// The campaign as it is now on the platform, and the value the change replaces.
async function current(db: DbOrTx, account: AdAccount, input: ChangeInput) {
  const campaigns = await platformApi(db, account).campaigns(account);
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
  return { campaign, before };
}

function unchanged(before: ChangeValue | null, after: ChangeValue) {
  return before !== null && JSON.stringify(before) === JSON.stringify(after);
}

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
}

// A change a member makes in the app. It runs at once and goes into the history.
export async function applyNow(db: DbOrTx, actor: Actor, input: ChangeInput) {
  const account = await findAccount(db, actor.workspaceId, input.accountId);
  const { campaign, before } = await current(db, account, input);
  if (unchanged(before, input.after)) return null;
  await applyOnPlatform(db, account, campaign.id, input.after);
  const [row] = await db
    .insert(change)
    .values({
      workspaceId: actor.workspaceId,
      accountId: account.id,
      campaignId: campaign.id,
      campaignName: campaign.name,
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
  const { campaign, before } = await current(db, account, input);
  if (unchanged(before, input.after)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `"${campaign.name}" already has this value.`,
    });
  }
  const [row] = await db
    .insert(change)
    .values({
      workspaceId: actor.workspaceId,
      accountId: account.id,
      campaignId: campaign.id,
      campaignName: campaign.name,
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
  try {
    await applyOnPlatform(db, account, row.campaignId, row.after);
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "The platform refused it.";
  }
  await db
    .update(change)
    .set({
      status: error ? "failed" : "applied",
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

// Proposals with their campaign as it is now, so the app can show what approving does to the forecast.
export async function waitingChanges(db: DbOrTx, workspaceId: string) {
  const rows = await listChanges(db, workspaceId, { status: ["proposed"] });
  const accountIds = [...new Set(rows.map((row) => row.accountId))];
  const campaignsOf = new Map(
    await Promise.all(
      accountIds.map(async (accountId) => {
        const account = await findAccount(db, workspaceId, accountId);
        const campaigns = await platformApi(db, account).campaigns(account);
        return [accountId, { account, campaigns }] as const;
      }),
    ),
  );
  return rows.map((row) => {
    const found = campaignsOf.get(row.accountId);
    const campaign = found?.campaigns.find(
      (item) => item.id === row.campaignId,
    );
    return {
      ...row,
      platform: found?.account.platform ?? null,
      campaign: campaign
        ? { status: campaign.status, dailyBudget: campaign.dailyBudget }
        : null,
    };
  });
}
