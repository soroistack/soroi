import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { validateWeekSearch } from "~/features/clock/week-search";
import { TimerPage } from "~/features/entries/components/TimerPage";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  validateSearch: validateWeekSearch,
  loaderDeps: ({ search }) => ({ week: search.week }),
  loader: async ({ context, deps }) => {
    if (context.landing) return;
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.entries.timer.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.entries.week.queryOptions({ week: deps.week }),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.billing.fixRule.queryOptions(),
      ),
    ]);
  },
  head: ({ match }) => {
    if (!match.context.landing) return { meta: [{ title: "Soroi Time" }] };
    const { meta, links } = landingHead("time", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { week } = Route.useSearch();
  return <TimerPage week={week} />;
}
