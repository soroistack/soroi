import { landingHead } from "@soroi/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { accountUrl } from "~/features/accounts/account-links";
import { Landing } from "~/features/landing/components/Landing";
import { landingShots } from "~/features/landing/landing-shots";
import { OverviewPage } from "~/features/stats/components/OverviewPage";
import { chartModeSchema, sortSchema } from "~/features/stats/stats";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

// Signed-out visitors get the landing page, signed-in ones the overview of their apps.
export const Route = createFileRoute("/")({
  validateSearch: z.object({
    sort: sortSchema.optional(),
    tag: z.string().optional().catch(undefined),
    chart: chartModeSchema.optional(),
  }),
  loader: async ({ context }) => {
    if (!context.viewer) return;
    if (!context.viewer.workspaceId)
      throw redirect({ href: accountUrl("/welcome") });
    await context.queryClient.ensureQueryData(
      context.trpc.stats.overview.queryOptions(),
    );
  },
  head: ({ match }) => {
    if (match.context.viewer)
      return { meta: [{ title: "All apps · Soroi Analytics" }] };
    const { meta, links } = landingHead(
      "analytics",
      SOROI_DOMAIN,
      landingShots,
    );
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { viewer } = Route.useRouteContext();
  const { sort, tag, chart } = Route.useSearch();
  if (!viewer) return <Landing />;
  return (
    <OverviewPage
      sort={sort ?? "visitors"}
      tag={tag ?? ""}
      chart={chart ?? "visitors"}
    />
  );
}
