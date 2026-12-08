export const PLATFORMS = ["google", "meta"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const platformName: Record<Platform, string> = {
  google: "Google Ads",
  meta: "Meta",
};

export const CAMPAIGN_STATUSES = ["active", "paused"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const PAGE_NETWORKS = ["facebook", "instagram"] as const;
export type PageNetwork = (typeof PAGE_NETWORKS)[number];

export const networkName: Record<PageNetwork, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
};
