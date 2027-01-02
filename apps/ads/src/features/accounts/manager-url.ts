import type { Platform } from "~/features/platforms/platform";

// Where the platform's own manager opens, for what Ads leaves out (targeting, keywords, billing).
// A demo account has a made-up id, so it opens the manager's start page.
export function managerUrl(account: {
  platform: Platform;
  externalId: string;
  demo: boolean;
}) {
  if (account.platform === "google")
    return "https://ads.google.com/aw/overview";
  const id = account.externalId.replace(/^act_/, "");
  return account.demo
    ? "https://adsmanager.facebook.com/adsmanager/manage/campaigns"
    : `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${id}`;
}

export const managerName: Record<Platform, string> = {
  google: "Google Ads",
  meta: "Ads Manager",
};
