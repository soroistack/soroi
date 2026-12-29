export const SOCIAL_NETWORKS = [
  "x",
  "reddit",
  "hackernews",
  "linkedin",
  "bluesky",
  "instagram",
  "facebook",
] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];

export const socialNetworkName: Record<SocialNetwork, string> = {
  x: "X",
  reddit: "Reddit",
  hackernews: "Hacker News",
  linkedin: "LinkedIn",
  bluesky: "Bluesky",
  instagram: "Instagram",
  facebook: "Facebook",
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
    case "instagram":
      return `https://www.instagram.com/${name}/`;
    case "facebook":
      return `https://www.facebook.com/${name}`;
  }
}
