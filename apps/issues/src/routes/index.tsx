import type { BoardSearch } from "~/features/issues/issues";
import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { BoardPage } from "~/features/issues/components/BoardPage";
import { boardSearchSchema } from "~/features/issues/issues";
import { Landing } from "~/features/landing/components/Landing";
import { landingShots } from "~/features/landing/landing-shots";
import { canManage } from "~/features/workspaces/workspaces";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// The board of the active workspace. The root route has already sent everyone else to Soroi Account.
export const Route = createFileRoute("/")({
  validateSearch: boardSearchSchema,
  loaderDeps: ({ search }) => ({ issue: search.issue }),
  loader: async ({ context, deps }) => {
    if (context.landing) return;
    const { queryClient, trpc } = context;
    const issue = deps.issue
      ? queryClient
          .ensureQueryData(trpc.issues.get.queryOptions({ ref: deps.issue }))
          .catch(() => undefined)
      : null;
    await Promise.all([
      queryClient.ensureQueryData(trpc.workspaces.overview.queryOptions()),
      queryClient.ensureQueryData(trpc.issues.board.queryOptions()),
      // In the browser the panel opens at once and shows the card while the issue loads.
      // The server waits, so a shared link renders the full issue.
      import.meta.env.SSR ? issue : null,
    ]);
  },
  head: ({ match }) =>
    match.context.landing
      ? landingHead("issues", SOROI_DOMAIN, landingShots)
      : {
          meta: [
            {
              title: `${match.search.issue ? `${match.search.issue} · ` : ""}${match.context.workspace.name} · Soroi Issues`,
            },
          ],
        },
  component: RouteComponent,
});

function RouteComponent() {
  const { viewer, workspace, baseUrl, landing } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const setSearch = (patch: Partial<BoardSearch>) =>
    navigate({
      search: (prev) => ({ ...prev, ...patch }),
      replace: "q" in patch,
    });
  if (landing) return <Landing />;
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
