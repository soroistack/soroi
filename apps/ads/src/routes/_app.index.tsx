import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { CampaignsPage } from "~/features/campaigns/components/CampaignsPage";
import { DEFAULT_RANGE, parseRange } from "~/features/clock/range-search";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  validateSearch: parseRange,
  loaderDeps: ({ search }) => ({ range: search.range ?? DEFAULT_RANGE }),
  loader: ({ context, deps }) =>
    context.landing
      ? undefined
      : Promise.all([
          context.queryClient.ensureQueryData(
            context.trpc.campaigns.table.queryOptions({ range: deps.range }),
          ),
          context.queryClient.ensureQueryData(
            context.trpc.campaigns.results.queryOptions({ range: deps.range }),
          ),
          context.queryClient.ensureQueryData(
            context.trpc.budget.month.queryOptions(),
          ),
          context.queryClient.ensureQueryData(
            context.trpc.changes.waiting.queryOptions(),
          ),
        ]),
  head: ({ match }) => {
    if (!match.context.landing)
      return { meta: [{ title: "Campaigns · Soroi Ads" }] };
    const { meta, links } = landingHead("ads", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: CampaignsPage,
});
