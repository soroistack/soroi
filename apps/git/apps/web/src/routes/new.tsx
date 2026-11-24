import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { requireViewer } from "~/features/accounts/session";
import { NewRepoForm } from "~/features/repos/components/NewRepoForm";

export const Route = createFileRoute("/new")({
  validateSearch: z.object({ workspace: z.string().optional() }),
  beforeLoad: ({ location }) =>
    requireViewer({ data: { next: location.href } }),
  head: ({ match }) => ({
    meta: [{ title: `New repository · ${match.context.instanceName}` }],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.repos.namespaces.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.integrations.list.queryOptions(),
      ),
    ]),
  component: RouteComponent,
});

function RouteComponent() {
  const { workspace } = Route.useSearch();
  return <NewRepoForm workspace={workspace} />;
}
