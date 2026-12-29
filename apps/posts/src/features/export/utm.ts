import type { Channel } from "~/features/export/formats";

const MEDIUM: Record<Channel, string> = {
  instagram: "social",
  facebook: "social",
  google: "display",
};

export function campaignSlug(title: string) {
  return (
    title
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "post"
  );
}

// Tags the post link per channel, so Soroi Analytics and Google Analytics can tell the traffic apart.
export function utmLink(link: string, channel: Channel, title: string) {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  url.searchParams.set("utm_source", channel);
  url.searchParams.set("utm_medium", MEDIUM[channel]);
  url.searchParams.set("utm_campaign", campaignSlug(title));
  return url.toString();
}
