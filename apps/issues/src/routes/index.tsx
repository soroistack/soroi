import type { BoardSearch } from "~/features/issues/issues";
import { createFileRoute } from "@tanstack/react-router";
import { BoardPage } from "~/features/issues/components/BoardPage";
import { boardSearchSchema } from "~/features/issues/issues";
import { canManage } from "~/features/workspaces/workspaces";

// The board of the active workspace. The root route has already sent everyone else to Soroi Account.
export const Route = createFileRoute("/")({
  validateSearch: boardSearchSchema,
  loaderDeps: ({ search }) => ({ issue: search.issue }),
  loader: async ({ context, deps }) => {
    const { queryClient, trpc } = context;
    await Promise.all([
      queryClient.ensureQueryData(trpc.workspaces.overview.queryOptions()),
      queryClient.ensureQueryData(trpc.issues.board.queryOptions()),
      deps.issue
        ? queryClient
            .ensureQueryData(trpc.issues.get.queryOptions({ ref: deps.issue }))
            .catch(() => undefined)
        : null,
    ]);
  },
  head: ({ match }) => ({
    meta: [
      {
        title: `${match.search.issue ? `${match.search.issue} · ` : ""}${match.context.workspace.name} · Soroi Issues`,
      },
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { viewer, workspace, baseUrl } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const setSearch = (patch: Partial<BoardSearch>) =>
    navigate({
      search: (prev) => ({ ...prev, ...patch }),
      replace: "q" in patch,
    });
  return (
    <BoardPage
      search={search}
      setSearch={setSearch}
      viewerId={viewer.id}
      canManage={canManage(workspace.role)}
      baseUrl={baseUrl}
    />
  );
}
