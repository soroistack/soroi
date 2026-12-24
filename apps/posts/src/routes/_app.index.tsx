import headlineFont from "@fontsource-variable/sofia-sans-semi-condensed/files/sofia-sans-semi-condensed-latin-wght-normal.woff2?url";
import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { PostsPage } from "~/features/posts/components/PostsPage";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
    if (context.landing) return;
    await context.queryClient.ensureQueryData(
      context.trpc.posts.list.queryOptions(),
    );
  },
  head: ({ match }) => {
    if (!match.context.landing)
      return { meta: [{ title: "Posts · Soroi Posts" }] };
    const { meta, links } = landingHead("posts", SOROI_DOMAIN, landingShots);
    return {
      meta,
      links: [
        ...links,
        { rel: "stylesheet", href: landingCss },
        // The headline of the bun post, so the film does not start in another font.
        {
          rel: "preload",
          href: headlineFont,
          as: "font",
          type: "font/woff2",
          crossOrigin: "anonymous",
        },
      ],
    };
  },
  component: PostsPage,
});
