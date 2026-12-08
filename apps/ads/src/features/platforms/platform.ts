export const PLATFORMS = ["google", "meta"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const platformName: Record<Platform, string> = {
  google: "Google Ads",
  meta: "Meta",
};

export const CAMPAIGN_STATUSES = ["active", "paused"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
