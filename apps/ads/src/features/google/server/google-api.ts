import type { AdAccount } from "~/features/accounts/server/schema";
import type {
  PlatformApi,
  RemoteAd,
} from "~/features/platforms/server/platform-api";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { daysBetween } from "~/features/clock/days";
import { googleCustomer } from "~/features/google/server/accounts";
import { search } from "~/features/google/server/ads-api";

type CampaignRow = {
  campaign: {
    id: string;
    name: string;
    status: "ENABLED" | "PAUSED" | "REMOVED";
    advertisingChannelType?: string;
    startDateTime?: string;
    endDateTime?: string;
  };
  campaignBudget?: { amountMicros?: string; totalAmountMicros?: string };
};

type DayRow = {
  campaign: { id: string };
  segments: { date: string };
  metrics: {
    costMicros?: string;
    impressions?: string;
    clicks?: string;
    conversions?: number;
  };
};

type Texts = { text?: string }[];

type AdRow = {
  adGroupAd: {
    ad: {
      id: string;
      finalUrls?: string[];
      responsiveSearchAd?: { headlines?: Texts; descriptions?: Texts };
      responsiveDisplayAd?: { headlines?: Texts; descriptions?: Texts };
      smartCampaignAd?: { headlines?: Texts; descriptions?: Texts };
      expandedTextAd?: {
        headlinePart1?: string;
        headlinePart2?: string;
        description?: string;
      };
    };
  };
};

const cents = (micros: string | undefined) =>
  Math.round(Number(micros ?? 0) / 10_000);

const firstTexts = (texts: Texts = []) =>
  texts.slice(0, 2).map((row) => row.text ?? "");

function kindOf(channel = "") {
  const words = channel.toLowerCase().replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function dailyBudget({ campaign, campaignBudget }: CampaignRow) {
  if (!campaignBudget?.totalAmountMicros)
    return cents(campaignBudget?.amountMicros);
  const { startDateTime, endDateTime } = campaign;
  const days =
    startDateTime && endDateTime
      ? daysBetween(startDateTime.slice(0, 10), endDateTime.slice(0, 10)) + 1
      : 1;
  return Math.round(cents(campaignBudget.totalAmountMicros) / days);
}

function adOf({ adGroupAd: { ad } }: AdRow): RemoteAd {
  const asset =
    ad.responsiveSearchAd ?? ad.responsiveDisplayAd ?? ad.smartCampaignAd;
  const old = ad.expandedTextAd;
  const headlines = asset
    ? firstTexts(asset.headlines)
    : [old?.headlinePart1, old?.headlinePart2];
  const body = asset ? firstTexts(asset.descriptions) : [old?.description];
  return {
    id: String(ad.id),
    headline: headlines.filter(Boolean).join(" | "),
    body: body.filter(Boolean).join(" "),
    cta: "",
    link: ad.finalUrls?.[0] ?? "",
    postId: null,
    postTitle: null,
  };
}

export const readOnly = () =>
  new TRPCError({
    code: "PRECONDITION_FAILED",
    message:
      "Soroi Ads only reads this account for now. Make the change in Google Ads.",
  });

const refuse = () => Promise.reject(readOnly());

export function googleApi(db: DbOrTx): PlatformApi {
  const ask = async <Row>(account: AdAccount, query: string) => {
    const { login, customer } = await googleCustomer(db, account);
    return search<Row>(db, login, customer, query);
  };
  return {
    async campaigns(account) {
      const rows = await ask<CampaignRow>(
        account,
        "SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign.start_date_time, campaign.end_date_time, campaign_budget.amount_micros, campaign_budget.total_amount_micros FROM campaign ORDER BY campaign.name",
      );
      return rows.map((row) => ({
        id: String(row.campaign.id),
        name: row.campaign.name,
        kind: kindOf(row.campaign.advertisingChannelType),
        status: row.campaign.status === "ENABLED" ? "active" : "paused",
        removed: row.campaign.status === "REMOVED",
        dailyBudget: dailyBudget(row),
        startDay: (row.campaign.startDateTime ?? "").slice(0, 10),
        endDay: row.campaign.endDateTime?.slice(0, 10) ?? null,
        postId: null,
      }));
    },

    async days(account, from, to) {
      const rows = await ask<DayRow>(
        account,
        `SELECT campaign.id, segments.date, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions FROM campaign WHERE segments.date BETWEEN '${from}' AND '${to}' ORDER BY segments.date`,
      );
      return rows.map(({ campaign, segments, metrics }) => ({
        campaignId: String(campaign.id),
        day: segments.date,
        spend: cents(metrics.costMicros),
        impressions: Number(metrics.impressions ?? 0),
        clicks: Number(metrics.clicks ?? 0),
        results: metrics.conversions ?? 0,
      }));
    },

    async ads(account, campaignId) {
      const rows = await ask<AdRow>(
        account,
        `SELECT ad_group_ad.ad.id, ad_group_ad.ad.final_urls, ad_group_ad.ad.responsive_search_ad.headlines, ad_group_ad.ad.responsive_search_ad.descriptions, ad_group_ad.ad.responsive_display_ad.headlines, ad_group_ad.ad.responsive_display_ad.descriptions, ad_group_ad.ad.smart_campaign_ad.headlines, ad_group_ad.ad.smart_campaign_ad.descriptions, ad_group_ad.ad.expanded_text_ad.headline_part1, ad_group_ad.ad.expanded_text_ad.headline_part2, ad_group_ad.ad.expanded_text_ad.description FROM ad_group_ad WHERE campaign.id = ${campaignId} AND ad_group_ad.status != 'REMOVED'`,
      );
      return rows.map(adOf).filter((ad) => ad.headline !== "");
    },

    pages: () => Promise.resolve([]),
    pagePosts: () => Promise.resolve([]),
    setDailyBudget: refuse,
    setStatus: refuse,
    createAd: refuse,
    boostPost: refuse,
  };
}
