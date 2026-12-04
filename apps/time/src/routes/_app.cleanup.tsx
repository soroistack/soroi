import { createFileRoute } from "@tanstack/react-router";
import { CleanupPage } from "~/features/cleanup/components/CleanupPage";
import { addDays, localDate } from "~/features/clock/zone";
import { validatePeriodSearch } from "~/features/report/report-search";
import { requireAdmin } from "~/features/session/require-admin";

// Default: the last 30 days.
function periodOf(search: { from?: string; to?: string }, today: string) {
  return search.from && search.to
    ? { from: search.from, to: search.to }
    : { from: addDays(today, -30), to: today };
}

export const Route = createFileRoute("/_app/cleanup")({
  validateSearch: validatePeriodSearch,
  beforeLoad: ({ context }) => {
    requireAdmin(context);
    return { today: localDate(new Date(), context.session.timeZone) };
  },
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    context.queryClient.ensureQueryData(
      context.trpc.admin.cleanup.queryOptions(periodOf(deps, context.today)),
    ),
  head: () => ({ meta: [{ title: "Clean up · Soroi Time" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const search = Route.useSearch();
  const { today } = Route.useRouteContext();
  return <CleanupPage {...periodOf(search, today)} today={today} />;
}
