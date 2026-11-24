import { createFileRoute, notFound } from "@tanstack/react-router";
import { PipelinePage } from "~/features/pipelines/components/PipelinePage";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/pipelines/$id")({
  loader: async ({ context, params }) => {
    if (!/^\d+$/.test(params.id)) throw notFound();
    await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.pipelines.get.queryOptions({
          ns: params.ns,
          name: params.name,
          id: Number(params.id),
        }),
      ),
    );
  },
  head: ({ params }) => ({ meta: [{ title: `Pipeline #${params.id}` }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  return (
    <PipelinePage ns={params.ns} name={params.name} id={Number(params.id)} />
  );
}
