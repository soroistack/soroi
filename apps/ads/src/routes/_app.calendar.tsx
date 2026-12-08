import { createFileRoute } from "@tanstack/react-router";
import { CalendarPage } from "~/features/calendar/components/CalendarPage";
import { parseMonth } from "~/features/calendar/month-search";

export const Route = createFileRoute("/_app/calendar")({
  validateSearch: parseMonth,
  loaderDeps: ({ search }) => ({ month: search.month }),
  loader: ({ context, deps }) =>
    context.queryClient.ensureQueryData(
      context.trpc.calendar.month.queryOptions({ month: deps.month }),
    ),
  head: () => ({ meta: [{ title: "Calendar · Soroi Ads" }] }),
  component: CalendarPage,
});
