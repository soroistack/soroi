import { createFileRoute } from "@tanstack/react-router";
import { IncidentPage } from "~/features/incidents/components/IncidentPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/_uptime/incidents/$incidentId")({
  loader: async ({ context, params }) => {
    const item = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.incidents.get.queryOptions({ id: params.incidentId }),
      ),
    );
    return { title: item.title };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Incident"} · Soroi Monitor` }],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { incidentId } = Route.useParams();
  return <IncidentPage key={incidentId} incidentId={incidentId} />;
}
