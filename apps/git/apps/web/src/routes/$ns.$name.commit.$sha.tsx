import { createFileRoute } from "@tanstack/react-router";
import { CommitPage } from "~/features/browse/components/CommitPage";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/commit/$sha")({
  loader: async ({ context, params }) => {
    await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.browse.commit.queryOptions(params),
      ),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  return <CommitPage ns={params.ns} name={params.name} sha={params.sha} />;
}
