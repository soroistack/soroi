import { getBaseUrl } from "~/platform/base-url";

export const LANDING_TITLE = "Soroi Deploy: your apps on your own server";
export const LANDING_DESCRIPTION =
  "Push to GitHub and Soroi Deploy builds, ships with zero downtime and serves HTTPS on your own server. Many apps share one server, each with its own Postgres and locked nightly backups.";

// Head tags for the public landing page. Social previews need absolute URLs.
export function landingHead() {
  const base = getBaseUrl();
  const image = `${base}/og.png`;
  const imageAlt =
    "Soroi Deploy: many small apps on one server, deployed from GitHub.";
  return {
    meta: [
      { title: LANDING_TITLE },
      { name: "description", content: LANDING_DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Soroi Deploy" },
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
