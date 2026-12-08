import type { PageNetwork } from "~/features/platforms/platform";

// The ad of a boost is the post itself: its first line as the headline, a link to the page.
export function boostAd(text: string, network: PageNetwork, handle: string) {
  const [headline = "", ...rest] = text.split("\n");
  return {
    headline: headline.trim(),
    body: rest.join("\n").trim(),
    cta: "Learn more",
    link: `https://www.${network}.com/${handle}`,
  };
}
