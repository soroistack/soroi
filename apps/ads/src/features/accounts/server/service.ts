import type { Platform } from "~/features/platforms/platform";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, getTableColumns } from "drizzle-orm";
import { adAccount } from "~/features/accounts/server/schema";
import { monthBudget } from "~/features/budget/server/schema";
import { addDays, todayIn } from "~/features/clock/days";
import { dropUnusedLogin } from "~/features/google/server/logins";
import { googleLogin } from "~/features/google/server/schema";
import { boostName } from "~/features/platforms/boost-name";
import { boostAd } from "~/features/platforms/server/boost-ad";
import { demoCampaigns } from "~/features/platforms/server/demo-campaigns";
import { demoPosts } from "~/features/platforms/server/demo-pages";
import {
  mockAd,
  mockCampaign,
  mockPage,
  mockPagePost,
} from "~/features/platforms/server/mock-schema";

const DEMO_ZONE = "Europe/Tallinn";
const DEMO_HISTORY_DAYS = 75;

export function listAccounts(db: DbOrTx, workspaceId: string) {
  return db
    .select()
    .from(adAccount)
    .where(eq(adAccount.workspaceId, workspaceId))
    .orderBy(asc(adAccount.platform), asc(adAccount.name));
}

export function accountsWithAccess(db: DbOrTx, workspaceId: string) {
  return db
    .select({ ...getTableColumns(adAccount), lostAt: googleLogin.lostAt })
    .from(adAccount)
    .leftJoin(googleLogin, eq(googleLogin.id, adAccount.googleLoginId))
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

// Pages show one date for the workspace: the day in its first ad account's zone.
export function workspaceToday(accounts: { timeZone: string }[]) {
  return todayIn(accounts[0]?.timeZone ?? DEMO_ZONE);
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
  // Two people can connect the first accounts at the same time, so the budget row comes first.
  await db
    .insert(monthBudget)
    .values({ workspaceId: input.workspaceId, updatedBy: input.userId })
    .onConflictDoNothing();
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
  if (input.platform === "meta") await addDemoPages(db, account.id, input.name);
  const planned = campaigns
    .filter((row) => row.status === "active")
    .reduce((sum, row) => sum + row.dailyBudget * 31, 0);
  const rounded = Math.ceil(planned / 50_000) * 50_000;
  await db
    .update(monthBudget)
    .set({ [input.platform]: rounded })
    .where(
      and(
        eq(monthBudget.workspaceId, input.workspaceId),
        eq(monthBudget[input.platform], 0),
      ),
    );
  return account;
}

// A Facebook page and an Instagram profile with posts. Some posts were boosted, one boost still runs.
async function addDemoPages(
  db: DbOrTx,
  accountId: string,
  accountName: string,
) {
  const name = accountName.replace(/ on Meta$/i, "");
  const handle = name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const pages = await db
    .insert(mockPage)
    .values([
      { accountId, network: "facebook" as const, name, handle },
      { accountId, network: "instagram" as const, name, handle },
    ])
    .returning();
  const today = todayIn(DEMO_ZONE);
  for (const demo of demoPosts) {
    const page = pages.find((row) => row.network === demo.network);
    if (!page) continue;
    const publishedDay = addDays(today, -demo.daysAgo);
    const [post] = await db
      .insert(mockPagePost)
      .values({
        pageId: page.id,
        text: demo.text,
        publishedDay,
        reactions: demo.reactions,
      })
      .returning();
    if (!post || !demo.boost) continue;
    const [campaign] = await db
      .insert(mockCampaign)
      .values({
        accountId,
        name: boostName(demo.text),
        kind: "Boosted post",
        status: "active",
        dailyBudget: demo.boost.dailyBudget,
        cpc: 35,
        ctrBp: 160,
        resultBp: 220,
        startDay: publishedDay,
        endDay: addDays(publishedDay, demo.boost.days - 1),
        pagePostId: post.id,
      })
      .returning();
    if (!campaign) continue;
    await db.insert(mockAd).values({
      campaignId: campaign.id,
      ...boostAd(demo.text, page.network, handle),
    });
  }
}

export async function disconnectAccount(
  db: DbOrTx,
  workspaceId: string,
  accountId: string,
) {
  const account = await findAccount(db, workspaceId, accountId);
  await db
    .delete(adAccount)
    .where(
      and(eq(adAccount.id, accountId), eq(adAccount.workspaceId, workspaceId)),
    );
  if (account.googleLoginId) await dropUnusedLogin(db, account.googleLoginId);
}
