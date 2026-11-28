import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { getSignupState } from "~/features/accounts/session";
import { LandingPage } from "~/features/landing/components/LandingPage";
import { OverviewPage } from "~/features/stats/components/OverviewPage";
import { chartModeSchema, sortSchema } from "~/features/stats/stats";

// Signed-out visitors get the landing page, signed-in ones the overview of their apps.
export const Route = createFileRoute("/")({
  validateSearch: z.object({
    sort: sortSchema.optional(),
    tag: z.string().optional().catch(undefined),
    chart: chartModeSchema.optional(),
  }),
  loader: async ({ context }) => {
    if (!context.viewer)
      return { signupAllowed: (await getSignupState()).allowed };
    await context.queryClient.ensureQueryData(
      context.trpc.stats.overview.queryOptions(),
    );
    return { signupAllowed: false };
  },
  head: ({ match }) => ({
    meta: [
      {
        title: match.context.viewer
          ? "All apps · Glance"
          : "Glance · All your apps at a glance",
      },
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { viewer, baseUrl } = Route.useRouteContext();
  const { signupAllowed } = Route.useLoaderData();
  const { sort, tag, chart } = Route.useSearch();
  if (!viewer) {
    return (
      <LandingPage
        chart={chart ?? "visitors"}
        signupAllowed={signupAllowed}
        baseUrl={baseUrl}
      />
    );
  }
  return (
    <OverviewPage
      sort={sort ?? "visitors"}
      tag={tag ?? ""}
      chart={chart ?? "visitors"}
    />
  );
}
