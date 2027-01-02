import type { AdAccount } from "~/features/accounts/server/schema";
import type { AdDraft, BoostDraft } from "~/features/changes/change";
import type {
  CampaignStatus,
  PageNetwork,
} from "~/features/platforms/platform";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { googleApi } from "~/features/google/server/google-api";
import { mockApi } from "~/features/platforms/server/mock-api";

export type RemoteCampaign = {
  id: string;
  name: string;
  kind: string;
  status: CampaignStatus;
  removed: boolean;
  dailyBudget: number;
  startDay: string;
  endDay: string | null;
  // The boosted page post, for a boost.
  postId: string | null;
};

export type RemotePage = {
  id: string;
  network: PageNetwork;
  name: string;
  handle: string;
};

export type RemotePagePost = {
  id: string;
  pageId: string;
  text: string;
  publishedDay: string;
  reactions: number;
};

export type RemoteDay = {
  campaignId: string;
  day: string;
  spend: number;
  impressions: number;
  clicks: number;
  results: number;
};

export type RemoteAd = AdDraft & { id: string };

// What Ads needs from Google Ads and Meta. Google Ads has its own implementation, demo accounts use the mock.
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
  pages(account: AdAccount): Promise<RemotePage[]>;
  pagePosts(account: AdAccount): Promise<RemotePagePost[]>;
  // Starts a campaign that promotes a page post for `days` days from today. Returns its id.
  boostPost(account: AdAccount, boost: BoostDraft): Promise<string>;
};

export function platformApi(db: DbOrTx, account: AdAccount): PlatformApi {
  if (account.demo) return mockApi(db);
  if (account.platform === "google") return googleApi(db);
  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "Soroi Ads cannot reach this platform yet.",
  });
}
