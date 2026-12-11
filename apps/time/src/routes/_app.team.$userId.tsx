import { createFileRoute } from "@tanstack/react-router";
import { validateWeekSearch } from "~/features/clock/week-search";
import { requireAdmin } from "~/features/session/require-admin";
import { PersonWeekPage } from "~/features/team/components/PersonWeekPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/team/$userId")({
  validateSearch: validateWeekSearch,
  beforeLoad: ({ context }) => requireAdmin(context),
  loaderDeps: ({ search }) => ({ week: search.week }),
  loader: ({ context, deps, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.entries.week.queryOptions({
          week: deps.week,
          userId: params.userId,
        }),
      ),
    ),
  head: () => ({ meta: [{ title: "Team · Soroi Time" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { userId } = Route.useParams();
  const { week } = Route.useSearch();
  return <PersonWeekPage userId={userId} week={week} />;
}
