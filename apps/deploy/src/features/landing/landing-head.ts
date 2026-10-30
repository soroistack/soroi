import { getBaseUrl } from "~/platform/base-url";

export const LANDING_TITLE = "Orbit: put your apps online with one approval";
export const LANDING_DESCRIPTION =
  "Describe your app. Orbit sets up the server, database, domain and push-to-deploy from GitHub or GitLab on Hetzner Cloud, and shows the monthly price before you approve. Works from Claude Code too.";

// Head tags for the public landing page. Social previews need absolute URLs.
export function landingHead() {
  const base = getBaseUrl();
  const image = `${base}/og.png`;
  const imageAlt =
    "Orbit: a launch plan with a small server, a Postgres database, a domain and deploys from GitHub, for one monthly price.";
  return {
    meta: [
      { title: LANDING_TITLE },
      { name: "description", content: LANDING_DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Orbit" },
      { property: "og:url", content: `${base}/` },
      { property: "og:title", content: LANDING_TITLE },
      { property: "og:description", content: LANDING_DESCRIPTION },
      { property: "og:image", content: image },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: imageAlt },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: LANDING_TITLE },
      { name: "twitter:description", content: LANDING_DESCRIPTION },
      { name: "twitter:image", content: image },
      { name: "twitter:image:alt", content: imageAlt },
    ],
    links: [{ rel: "canonical", href: `${base}/` }],
  };
}
