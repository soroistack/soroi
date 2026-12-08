import type { Provider } from "~/features/links/server/schema";

// Browser-safe: the composer and the server both read links with these.

const HOSTS: [Provider, RegExp][] = [
  ["youtube", /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/],
  ["tiktok", /(^|\.)tiktok\.com$/],
  ["instagram", /(^|\.)(instagram\.com|instagr\.am)$/],
  ["x", /(^|\.)(x\.com|twitter\.com)$/],
  ["reddit", /(^|\.)(reddit\.com|redd\.it)$/],
];

export function providerOf(url: URL): Provider {
  const host = url.hostname.toLowerCase();
  return HOSTS.find(([, pattern]) => pattern.test(host))?.[0] ?? "web";
}

export const PROVIDER_NAMES: Record<Provider, string> = {
  youtube: "YouTube",
  tiktok: "TikTok",
  instagram: "Instagram",
  x: "X",
  reddit: "Reddit",
  web: "Web",
};

// Tracking parameters say who shared a link, not what it shows. Dropping them makes the same link match.
const TRACKING = /^(utm_\w+|fbclid|gclid|mc_eid|igsh|igshid)$/i;
const TRACKING_BY_PROVIDER: Partial<Record<Provider, RegExp>> = {
  youtube: /^(si|feature|pp)$/,
  x: /^(s|t|ref_src|ref_url)$/,
  tiktok: /^(_r|_t|is_from_webapp|sender_device|web_id|share_\w+)$/,
  reddit: /^(share_id|context)$/,
};

// The canonical form of a pasted link, or null when it is not an http(s) link.
export function normalizeUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const provider = providerOf(url);
  const own = TRACKING_BY_PROVIDER[provider];
  for (const key of Array.from(url.searchParams.keys()))
    if (TRACKING.test(key) || own?.test(key)) url.searchParams.delete(key);
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  return url.toString();
}

// The first link in a text, for a pasted caption that holds one.
export function firstUrl(text: string): string | null {
  const match = /https?:\/\/[^\s<>"']+/i.exec(text);
  return match ? match[0].replace(/[).,!?]+$/, "") : null;
}

export function youtubeId(url: URL) {
  const host = url.hostname.toLowerCase();
  if (host.endsWith("youtu.be"))
    return url.pathname.slice(1).split("/")[0] || null;
  if (url.pathname === "/watch") return url.searchParams.get("v");
  const match = /^\/(shorts|embed|live|v)\/([\w-]{6,})/.exec(url.pathname);
  return match?.[2] ?? null;
}

// Instagram shows nothing to servers without a Meta app. The link itself says what it is.
export function instagramFacts(url: URL) {
  const parts = url.pathname.split("/").filter(Boolean);
  const [first, second, third] = parts;
  if (!first) return { title: "Instagram", author: null, isVideo: false };
  if (first === "p")
    return { title: "Instagram post", author: null, isVideo: false };
  if (first === "reel" || first === "reels" || first === "tv")
    return { title: "Instagram reel", author: null, isVideo: true };
  if (first === "stories" && second)
    return { title: "Instagram story", author: `@${second}`, isVideo: false };
  if (second === "p" || second === "reel")
    return {
      title: second === "reel" ? "Instagram reel" : "Instagram post",
      author: `@${first}`,
      isVideo: second === "reel" && Boolean(third),
    };
  return {
    title: `@${first} on Instagram`,
    author: `@${first}`,
    isVideo: false,
  };
}

// TikTok's oEmbed leaves out the title and cover of some videos. The link still names the account.
export function tiktokAuthor(url: URL) {
  const match = /^\/@([\w.-]+)/.exec(url.pathname);
  return match ? `@${match[1]}` : null;
}
