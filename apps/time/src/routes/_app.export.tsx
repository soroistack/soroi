import { createFileRoute } from "@tanstack/react-router";
import { localDate } from "~/features/clock/zone";
import { ExportPage } from "~/features/report/components/ExportPage";
import {
  lastMonth,
  validateReportSearch,
} from "~/features/report/report-search";
import { requireAdmin } from "~/features/session/require-admin";

export const Route = createFileRoute("/_app/export")({
  validateSearch: validateReportSearch,
  beforeLoad: ({ context }) => {
    requireAdmin(context);
    return { today: localDate(new Date(), context.session.timeZone) };
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    const period = deps.from ? deps : lastMonth(context.today);
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.admin.hours.queryOptions({
          client: deps.client ?? "all",
          from: period.from!,
          to: period.to!,
        }),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.admin.locks.queryOptions(),
      ),
    ]);
  },
  head: () => ({ meta: [{ title: "Export · Soroi Time" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const search = Route.useSearch();
  const { today } = Route.useRouteContext();
  const period = search.from ? search : lastMonth(today);
  return (
    <ExportPage
      client={search.client ?? "all"}
      from={period.from!}
      to={period.to!}
      today={today}
    />
  );
}
