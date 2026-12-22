import { createFileRoute } from "@tanstack/react-router";
import { MonitorPage } from "~/features/monitors/components/MonitorPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/_uptime/monitors/$monitorId")({
  loader: async ({ context, params }) => {
    const [item] = await Promise.all([
      notFoundOnMissing(
        context.queryClient.ensureQueryData(
          context.trpc.monitors.get.queryOptions({ id: params.monitorId }),
        ),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.incidents.list.queryOptions({
          monitorId: params.monitorId,
        }),
      ),
    ]);
    return { name: item.name };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Monitor"} · Soroi Monitor` }],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { monitorId } = Route.useParams();
  return <MonitorPage key={monitorId} monitorId={monitorId} />;
}
