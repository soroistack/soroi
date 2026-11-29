import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "~/features/workspaces/components/SettingsPage";

export const Route = createFileRoute("/settings")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.workspaces.overview.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Settings · Soroi Issues" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { workspace } = Route.useRouteContext();
  return <SettingsPage key={workspace.id} workspace={workspace} />;
}
