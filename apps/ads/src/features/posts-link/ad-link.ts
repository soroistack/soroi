import type { Platform } from "~/features/platforms/platform";

// The post's link with UTM tags, so Soroi Analytics can tell the ad visits apart.
export function adLink(link: string, platform: Platform, campaign: string) {
  if (!link) return "";
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return link;
  }
  url.searchParams.set("utm_source", platform === "google" ? "google" : "meta");
  url.searchParams.set(
    "utm_medium",
    platform === "google" ? "cpc" : "paid_social",
  );
  url.searchParams.set(
    "utm_campaign",
    campaign
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
  );
  return url.toString();
}
