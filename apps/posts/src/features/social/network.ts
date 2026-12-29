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

// Networks where a design goes out as a post on the workspace's own profile. The picture size is an
// export format id. The text limit of a free account is what the page warns about.
export const PROFILE_NETWORKS = {
  instagram: { formatId: "instagram-portrait", maxText: 2_200 },
  facebook: { formatId: "facebook-feed", maxText: 5_000 },
  x: { formatId: "facebook-feed", maxText: 280 },
  bluesky: { formatId: "facebook-feed", maxText: 300 },
  linkedin: { formatId: "facebook-feed", maxText: 3_000 },
} as const satisfies Partial<
  Record<SocialNetwork, { formatId: string; maxText: number }>
>;
export type ProfileNetwork = keyof typeof PROFILE_NETWORKS;

export function isProfileNetwork(
  network: SocialNetwork,
): network is ProfileNetwork {
  return network in PROFILE_NETWORKS;
}

export const socialNetworkName: Record<SocialNetwork, string> = {
  x: "X",
  reddit: "Reddit",
  hackernews: "Hacker News",
  linkedin: "LinkedIn",
  bluesky: "Bluesky",
  instagram: "Instagram",
  facebook: "Facebook",
};

const composeUrl: Record<SocialNetwork, string> = {
  x: "https://x.com/compose/post",
  reddit: "https://www.reddit.com/submit",
  hackernews: "https://news.ycombinator.com/submit",
  linkedin: "https://www.linkedin.com/feed/",
  bluesky: "https://bsky.app/",
  instagram: "https://www.instagram.com/",
  facebook: "https://www.facebook.com/",
};

// The page where a new post starts. A Facebook Page posts from its own page.
export function postUrl(network: SocialNetwork, handle: string | null) {
  return network === "facebook" && handle
    ? profileUrl(network, handle)
    : composeUrl[network];
}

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
