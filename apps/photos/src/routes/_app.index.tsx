import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { TimelinePage } from "~/features/media/components/TimelinePage";
import { photoSearch } from "~/features/media/photo-search";
import { prefetchPhoto } from "~/features/media/prefetch";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  validateSearch: photoSearch,
  loaderDeps: ({ search }) => ({ photo: search.photo }),
  loader: async ({ context, deps }) => {
    if (context.landing) return { today: "" };
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.media.timeline.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.media.memories.queryOptions({ today: context.today }),
      ),
      prefetchPhoto(context, deps.photo),
    ]);
    return { today: context.today };
  },
  head: ({ match }) => {
    if (!match.context.landing) return { meta: [{ title: "Soroi Photos" }] };
    const { meta, links } = landingHead("photos", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: TimelinePage,
});
