import type { Platform } from "~/features/platforms/platform";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { adAccount } from "~/features/accounts/server/schema";
import { monthBudget } from "~/features/budget/server/schema";
import { addDays, todayIn } from "~/features/clock/days";
import { demoCampaigns } from "~/features/platforms/server/demo-campaigns";
import { mockAd, mockCampaign } from "~/features/platforms/server/mock-schema";

const DEMO_ZONE = "Europe/Tallinn";
const DEMO_HISTORY_DAYS = 75;

export function listAccounts(db: DbOrTx, workspaceId: string) {
  return db
    .select()
    .from(adAccount)
    .where(eq(adAccount.workspaceId, workspaceId))
    .orderBy(asc(adAccount.platform), asc(adAccount.name));
}

export async function findAccount(
  db: DbOrTx,
  workspaceId: string,
  accountId: string,
) {
  const [found] = await db
    .select()
    .from(adAccount)
    .where(
      and(eq(adAccount.id, accountId), eq(adAccount.workspaceId, workspaceId)),
    );
  if (!found) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No such ad account in this workspace.",
    });
  }
  return found;
}

function demoExternalId(platform: Platform) {
  const digits = (count: number) =>
    Array.from({ length: count }, () => Math.floor(Math.random() * 10)).join(
      "",
    );
  return platform === "google"
    ? `${digits(3)}-${digits(3)}-${digits(4)}`
    : `act_${digits(15)}`;
}

// A demo account with the campaigns in demo-campaigns.ts and some history, in the workspace's currency.
// A workspace without a month budget gets one that fits the demo campaigns.
export async function connectDemoAccount(
  db: DbOrTx,
  input: {
    workspaceId: string;
    userId: string;
    platform: Platform;
    name: string;
    link?: string;
  },
) {
  const [budget] = await db
    .select()
    .from(monthBudget)
    .where(eq(monthBudget.workspaceId, input.workspaceId));
  const currency = budget?.currency ?? "EUR";
  const [account] = await db
    .insert(adAccount)
    .values({
      workspaceId: input.workspaceId,
      platform: input.platform,
      externalId: demoExternalId(input.platform),
      name: input.name,
      currency,
      timeZone: DEMO_ZONE,
      demo: true,
      connectedBy: input.userId,
    })
    .returning();
  if (!account) throw new Error("The account was not saved.");
  const startDay = addDays(todayIn(DEMO_ZONE), -DEMO_HISTORY_DAYS);
  const site = (input.link ?? "https://example.com").replace(/\/$/, "");
  const campaigns = demoCampaigns[input.platform];
  for (const [i, demo] of campaigns.entries()) {
    const [campaign] = await db
      .insert(mockCampaign)
      .values({
        accountId: account.id,
        name: demo.name,
        kind: demo.kind,
        status: demo.status,
        dailyBudget: demo.dailyBudget,
        cpc: demo.cpc,
        ctrBp: demo.ctrBp,
        resultBp: demo.resultBp,
        startDay,
        createdAt: new Date(Date.now() - (campaigns.length - i) * 60_000),
      })
      .returning();
    if (!campaign) continue;
    await db.insert(mockAd).values(
      demo.ads.map((ad) => ({
        campaignId: campaign.id,
        headline: ad.headline,
        body: ad.body,
        cta: ad.cta,
        link: `${site}${ad.path}`,
      })),
    );
  }
  const planned = campaigns
    .filter((row) => row.status === "active")
    .reduce((sum, row) => sum + row.dailyBudget * 31, 0);
  const rounded = Math.ceil(planned / 50_000) * 50_000;
  if (!budget) {
    await db.insert(monthBudget).values({
      workspaceId: input.workspaceId,
      currency,
      [input.platform]: rounded,
      updatedBy: input.userId,
    });
  } else if (budget[input.platform] === 0) {
    await db
      .update(monthBudget)
      .set({ [input.platform]: rounded })
      .where(eq(monthBudget.workspaceId, input.workspaceId));
  }
  return account;
}

export async function disconnectAccount(
  db: DbOrTx,
  workspaceId: string,
  accountId: string,
) {
  await findAccount(db, workspaceId, accountId);
  await db
    .delete(adAccount)
    .where(
      and(eq(adAccount.id, accountId), eq(adAccount.workspaceId, workspaceId)),
    );
}
