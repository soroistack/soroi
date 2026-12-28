import type { LandingAppId } from "./landing-content";
import type { LandingShots } from "./landing-shot";
import { appUrl, suiteApp } from "@soroi/suite";

import { landingContent } from "./landing-content";

/** The route head of the landing page. Link previews need absolute URLs. */
export function landingHead(app: LandingAppId, domain: string, shots: Pick<LandingShots, "main">) {
  const { title, description } = landingContent[app];
  const name = `Soroi ${suiteApp(app).name}`;
  const url = appUrl(app, domain);
  return {
    meta: [
      { title: `${name}: ${title}` },
      { name: "description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Soroi" },
      { property: "og:title", content: `${name}: ${title}` },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:image", content: new URL(shots.main.light, url).toString() },
      { property: "og:image:width", content: String(shots.main.width) },
      { property: "og:image:height", content: String(shots.main.height) },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}
