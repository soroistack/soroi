import { createFileRoute } from "@tanstack/react-router";
import { RefsPage } from "~/features/browse/components/RefsPage";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/branches")({
  loader: async ({ context, params }) => {
    await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.browse.branches.queryOptions(params),
      ),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  return <RefsPage ns={params.ns} name={params.name} kind="branches" />;
}
