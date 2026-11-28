import { createFileRoute } from "@tanstack/react-router";
import { PipelinesPage } from "~/features/pipelines/components/PipelinesPage";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/pipelines/")({
  loader: async ({ context, params }) => {
    await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.pipelines.list.queryOptions(params),
      ),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  return <PipelinesPage ns={params.ns} name={params.name} />;
}
