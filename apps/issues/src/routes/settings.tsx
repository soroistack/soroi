import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "~/features/workspaces/components/SettingsPage";
import { canManage } from "~/features/workspaces/workspaces";

export const Route = createFileRoute("/settings")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.workspaces.overview.queryOptions(),
      ),
      ...(canManage(context.workspace.role)
        ? [
            context.queryClient.ensureQueryData(
              context.trpc.git.webhook.queryOptions(),
            ),
            context.queryClient.ensureQueryData(
              context.trpc.feedback.projects.queryOptions(),
            ),
          ]
        : []),
    ]),
  head: () => ({ meta: [{ title: "Settings · Soroi Issues" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { workspace } = Route.useRouteContext();
  return <SettingsPage key={workspace.id} workspace={workspace} />;
}
