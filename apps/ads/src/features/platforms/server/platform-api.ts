import type { AdAccount } from "~/features/accounts/server/schema";
import type { AdDraft } from "~/features/changes/change";
import type { CampaignStatus } from "~/features/platforms/platform";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { mockApi } from "~/features/platforms/server/mock-api";

export type RemoteCampaign = {
  id: string;
  name: string;
  kind: string;
  status: CampaignStatus;
  dailyBudget: number;
};

export type RemoteDay = {
  campaignId: string;
  day: string;
  spend: number;
  impressions: number;
  clicks: number;
  results: number;
};

export type RemoteAd = AdDraft & { id: string; createdAt: Date };

// What Ads needs from Google Ads and Meta. One implementation per platform; today only the mock.
export type PlatformApi = {
  campaigns(account: AdAccount): Promise<RemoteCampaign[]>;
  days(account: AdAccount, from: string, to: string): Promise<RemoteDay[]>;
  ads(account: AdAccount, campaignId: string): Promise<RemoteAd[]>;
  setDailyBudget(
    account: AdAccount,
    campaignId: string,
    cents: number,
  ): Promise<void>;
  setStatus(
    account: AdAccount,
    campaignId: string,
    status: CampaignStatus,
  ): Promise<void>;
  createAd(account: AdAccount, campaignId: string, ad: AdDraft): Promise<void>;
};

// Real accounts need a Google Ads developer token and Meta app review first (KAA-85).
export function platformApi(db: DbOrTx, account: AdAccount): PlatformApi {
  if (account.demo) return mockApi(db);
  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "Soroi Ads cannot reach this platform yet.",
  });
}
