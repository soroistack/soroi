export const SOCIAL_NETWORKS = [
  "x",
  "reddit",
  "hackernews",
  "linkedin",
  "bluesky",
] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];

export const socialNetworkName: Record<SocialNetwork, string> = {
  x: "X",
  reddit: "Reddit",
  hackernews: "Hacker News",
  linkedin: "LinkedIn",
  bluesky: "Bluesky",
};

// Hacker News bans AI-written and AI-edited comments, so its threads never carry a draft.
export const takesDrafts = (network: SocialNetwork) => network !== "hackernews";

export const composeUrl: Record<SocialNetwork, string> = {
  x: "https://x.com/compose/post",
  reddit: "https://www.reddit.com/submit",
  hackernews: "https://news.ycombinator.com/submit",
  linkedin: "https://www.linkedin.com/feed/",
  bluesky: "https://bsky.app/",
};

export function profileUrl(network: SocialNetwork, handle: string) {
  const name = encodeURIComponent(handle);
  switch (network) {
    case "x":
      return `https://x.com/${name}`;
    case "reddit":
      return `https://www.reddit.com/user/${name}`;
    case "hackernews":
      return `https://news.ycombinator.com/user?id=${name}`;
    case "linkedin":
      return `https://www.linkedin.com/in/${name}`;
    case "bluesky":
      return `https://bsky.app/profile/${name}`;
  }
}
