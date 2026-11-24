import { createFileRoute } from "@tanstack/react-router";
import { RepoSettingsPage } from "~/features/repos/components/RepoSettingsPage";
import { orNotFound } from "~/platform/not-found";

// Repo admins only. Everyone else gets the same 404 as for a missing repo.
export const Route = createFileRoute("/$ns/$name/settings")({
  loader: async ({ context, params }) => {
    await orNotFound(
      Promise.all([
        context.queryClient.ensureQueryData(
          context.trpc.repos.settings.queryOptions(params),
        ),
        context.queryClient.ensureQueryData(
          context.trpc.webhooks.list.queryOptions(params),
        ),
      ]),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  return <RepoSettingsPage ns={params.ns} name={params.name} />;
}
