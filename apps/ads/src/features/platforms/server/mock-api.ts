import type { AdAccount } from "~/features/accounts/server/schema";
import type {
  PlatformApi,
  RemoteDay,
} from "~/features/platforms/server/platform-api";
import type { DbOrTx } from "~/platform/db";
import { and, asc, between, desc, eq, inArray, max, sql } from "drizzle-orm";
import { addDays, dayFraction, todayIn } from "~/features/clock/days";
import { boostName } from "~/features/platforms/boost-name";
import { boostAd } from "~/features/platforms/server/boost-ad";
import {
  mockAd,
  mockCampaign,
  mockDay,
  mockPage,
  mockPagePost,
} from "~/features/platforms/server/mock-schema";
import { dayTraffic } from "~/features/platforms/server/mock-traffic";

const MAX_FILL_DAYS = 400;

async function ownCampaign(db: DbOrTx, account: AdAccount, campaignId: string) {
  const [found] = await db
    .select()
    .from(mockCampaign)
    .where(
      and(
        eq(mockCampaign.id, campaignId),
        eq(mockCampaign.accountId, account.id),
      ),
    );
  if (!found) throw new Error(`No campaign ${campaignId} in ${account.name}.`);
  return found;
}

// Writes the days since the last read with each campaign's current budget and status.
// A paused day gets a zero row, so resuming later does not fill the pause with spend.
// Today grows with the clock and never shrinks. Nothing is written after a campaign's end day.
async function fillDays(db: DbOrTx, account: AdAccount) {
  const campaigns = await db
    .select()
    .from(mockCampaign)
    .where(eq(mockCampaign.accountId, account.id));
  if (campaigns.length === 0) return;
  const today = todayIn(account.timeZone);
  const lastDays = await db
    .select({ campaignId: mockDay.campaignId, last: max(mockDay.day) })
    .from(mockDay)
    .where(
      inArray(
        mockDay.campaignId,
        campaigns.map((row) => row.id),
      ),
    )
    .groupBy(mockDay.campaignId);
  const lastOf = new Map(lastDays.map((row) => [row.campaignId, row.last]));
  const rows: (typeof mockDay.$inferInsert)[] = [];
  for (const campaign of campaigns) {
    const last = lastOf.get(campaign.id);
    let day = last ? addDays(last, 1) : campaign.startDay;
    const earliest = addDays(today, -MAX_FILL_DAYS);
    if (day < earliest) day = earliest;
    const end = campaign.endDay ?? today;
    for (; day < today && day <= end; day = addDays(day, 1)) {
      rows.push({
        campaignId: campaign.id,
        day,
        ...(campaign.status === "active"
          ? dayTraffic(campaign, day)
          : { spend: 0, impressions: 0, clicks: 0, results: 0 }),
      });
    }
    if (campaign.startDay <= today && today <= end) {
      rows.push({
        campaignId: campaign.id,
        day: today,
        ...(campaign.status === "active"
          ? dayTraffic(campaign, today, dayFraction(account.timeZone))
          : { spend: 0, impressions: 0, clicks: 0, results: 0 }),
      });
    }
  }
  for (let i = 0; i < rows.length; i += 1000) {
    await db
      .insert(mockDay)
      .values(rows.slice(i, i + 1000))
      .onConflictDoUpdate({
        target: [mockDay.campaignId, mockDay.day],
        set: {
          spend: sql`greatest(${mockDay.spend}, excluded.spend)`,
          impressions: sql`greatest(${mockDay.impressions}, excluded.impressions)`,
          clicks: sql`greatest(${mockDay.clicks}, excluded.clicks)`,
          results: sql`greatest(${mockDay.results}, excluded.results)`,
        },
      });
  }
}

export function mockApi(db: DbOrTx): PlatformApi {
  return {
    async campaigns(account) {
      const rows = await db
        .select()
        .from(mockCampaign)
        .where(eq(mockCampaign.accountId, account.id))
        .orderBy(asc(mockCampaign.createdAt), asc(mockCampaign.name));
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        kind: row.kind,
        status: row.status,
        dailyBudget: row.dailyBudget,
        startDay: row.startDay,
        endDay: row.endDay,
        postId: row.pagePostId,
      }));
    },

    async days(account, from, to): Promise<RemoteDay[]> {
      await fillDays(db, account);
      return db
        .select({
          campaignId: mockDay.campaignId,
          day: mockDay.day,
          spend: mockDay.spend,
          impressions: mockDay.impressions,
          clicks: mockDay.clicks,
          results: mockDay.results,
        })
        .from(mockDay)
        .innerJoin(mockCampaign, eq(mockCampaign.id, mockDay.campaignId))
        .where(
          and(
            eq(mockCampaign.accountId, account.id),
            between(mockDay.day, from, to),
          ),
        )
        .orderBy(asc(mockDay.day));
    },

    async ads(account, campaignId) {
      await ownCampaign(db, account, campaignId);
      return db
        .select({
          id: mockAd.id,
          headline: mockAd.headline,
          body: mockAd.body,
          cta: mockAd.cta,
          link: mockAd.link,
          postId: mockAd.postId,
          postTitle: mockAd.postTitle,
          createdAt: mockAd.createdAt,
        })
        .from(mockAd)
        .where(eq(mockAd.campaignId, campaignId))
        .orderBy(asc(mockAd.createdAt));
    },

    async setDailyBudget(account, campaignId, cents) {
      // Today so far is counted with the old budget first.
      await fillDays(db, account);
      await ownCampaign(db, account, campaignId);
      await db
        .update(mockCampaign)
        .set({ dailyBudget: cents })
        .where(eq(mockCampaign.id, campaignId));
    },

    async setStatus(account, campaignId, status) {
      await fillDays(db, account);
      await ownCampaign(db, account, campaignId);
      await db
        .update(mockCampaign)
        .set({ status })
        .where(eq(mockCampaign.id, campaignId));
    },

    async createAd(account, campaignId, ad) {
      await ownCampaign(db, account, campaignId);
      await db.insert(mockAd).values({ campaignId, ...ad });
    },

    pages(account) {
      return db
        .select({
          id: mockPage.id,
          network: mockPage.network,
          name: mockPage.name,
          handle: mockPage.handle,
        })
        .from(mockPage)
        .where(eq(mockPage.accountId, account.id))
        .orderBy(asc(mockPage.network));
    },

    pagePosts(account) {
      return db
        .select({
          id: mockPagePost.id,
          pageId: mockPagePost.pageId,
          text: mockPagePost.text,
          publishedDay: mockPagePost.publishedDay,
          reactions: mockPagePost.reactions,
        })
        .from(mockPagePost)
        .innerJoin(mockPage, eq(mockPage.id, mockPagePost.pageId))
        .where(eq(mockPage.accountId, account.id))
        .orderBy(desc(mockPagePost.publishedDay));
    },

    async boostPost(account, boost) {
      const [post] = await db
        .select({
          id: mockPagePost.id,
          text: mockPagePost.text,
          network: mockPage.network,
          handle: mockPage.handle,
        })
        .from(mockPagePost)
        .innerJoin(mockPage, eq(mockPage.id, mockPagePost.pageId))
        .where(
          and(
            eq(mockPagePost.id, boost.postId),
            eq(mockPage.accountId, account.id),
          ),
        );
      if (!post) throw new Error(`No post ${boost.postId} in ${account.name}.`);
      const today = todayIn(account.timeZone);
      const [campaign] = await db
        .insert(mockCampaign)
        .values({
          accountId: account.id,
          name: boostName(post.text),
          kind: "Boosted post",
          status: "active",
          dailyBudget: boost.dailyBudget,
          cpc: 35,
          ctrBp: 160,
          resultBp: 220,
          startDay: today,
          endDay: addDays(today, boost.days - 1),
          pagePostId: post.id,
        })
        .returning({ id: mockCampaign.id });
      if (!campaign) throw new Error("The boost was not saved.");
      await db.insert(mockAd).values({
        campaignId: campaign.id,
        ...boostAd(post.text, post.network, post.handle),
      });
      return campaign.id;
    },
  };
}
