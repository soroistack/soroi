import { defineHandler } from "nitro/h3";
import { badgeSvg } from "~/features/public/badge";
import { badgeSummary } from "~/features/public/server/service";
import { statusDb } from "~/platform/postgres";

// An image other sites embed. A plain Nitro route, not a TanStack one: in dev, Nitro hands
// image requests to Vite's static files unless an explicit Nitro route matches.
// Short caching, so a change shows within a minute.
export default defineHandler(async (event) => {
  const slug = (event.context.params?.slug ?? "").replace(/\.svg$/, "");
  const summary = await badgeSummary(statusDb, slug).catch(() => null);
  return new Response(badgeSvg(summary), {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "public, max-age=60",
    },
  });
});
