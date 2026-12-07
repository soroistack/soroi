import { createFileRoute } from "@tanstack/react-router";
import { IssuePage } from "~/features/issues/components/IssuePage";
import { ErrorPage } from "~/features/shell/components/ErrorPage";
import { canManage } from "~/features/workspaces/workspaces";

export const Route = createFileRoute("/issue/$ref")({
  loader: async ({ context, params }) => {
    const { queryClient, trpc } = context;
    await Promise.all([
      queryClient.ensureQueryData(trpc.workspaces.overview.queryOptions()),
      queryClient.ensureQueryData(trpc.issues.board.queryOptions()),
      // In the browser the page opens at once and shows the card while the issue loads.
      // The server waits, so a shared link renders the full issue.
      import.meta.env.SSR
        ? queryClient
            .ensureQueryData(trpc.issues.get.queryOptions({ ref: params.ref }))
            .catch(() => undefined)
        : null,
    ]);
  },
  head: ({ match }) => ({
    meta: [
      {
        title: `${match.params.ref} · ${match.context.workspace.name} · Soroi Issues`,
      },
    ],
  }),
  errorComponent: ErrorPage,
  component: RouteComponent,
});

function RouteComponent() {
  const { viewer, workspace, baseUrl } = Route.useRouteContext();
  const { ref } = Route.useParams();
  return (
    <IssuePage
      key={ref}
      issueRef={ref}
      viewerId={viewer.id}
      viewerEmail={viewer.email}
      canManage={canManage(workspace.role)}
      baseUrl={baseUrl}
    />
  );
}
