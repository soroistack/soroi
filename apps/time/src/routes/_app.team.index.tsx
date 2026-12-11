import { createFileRoute } from "@tanstack/react-router";
import { validateWeekSearch } from "~/features/clock/week-search";
import { localDate } from "~/features/clock/zone";
import { requireAdmin } from "~/features/session/require-admin";
import { TeamPage } from "~/features/team/components/TeamPage";

export const Route = createFileRoute("/_app/team/")({
  validateSearch: validateWeekSearch,
  beforeLoad: ({ context }) => requireAdmin(context),
  loaderDeps: ({ search }) => ({ week: search.week }),
  loader: ({ context, deps }) =>
    context.queryClient.ensureQueryData(
      context.trpc.admin.team.queryOptions({ week: deps.week }),
    ),
  head: () => ({ meta: [{ title: "Team · Soroi Time" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { week } = Route.useSearch();
  const { session } = Route.useRouteContext();
  return (
    <TeamPage week={week} today={localDate(new Date(), session.timeZone)} />
  );
}
