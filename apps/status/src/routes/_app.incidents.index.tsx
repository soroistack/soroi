import { createFileRoute } from "@tanstack/react-router";
import { IncidentsPage } from "~/features/incidents/components/IncidentsPage";

export const Route = createFileRoute("/_app/incidents/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.incidents.list.queryOptions({}),
    ),
  head: () => ({ meta: [{ title: "Incidents · Soroi Status" }] }),
  component: IncidentsPage,
});
