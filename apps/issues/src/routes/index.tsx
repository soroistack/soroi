import type { BoardSearch } from "~/features/issues/issues";
import { useCallback } from "react";
import { landingHead } from "@soroi/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { BoardPage } from "~/features/issues/components/BoardPage";
import { boardSearchSchema, issuePath } from "~/features/issues/issues";
import { Landing } from "~/features/landing/components/Landing";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

// The board of the active workspace. The root route has already sent everyone else to Soroi Account.
export const Route = createFileRoute("/")({
  validateSearch: boardSearchSchema,
  // Old links and agents opened issues as "/?issue=WEB-12". Issues have their own page now.
  beforeLoad: ({ search }) => {
    if (search.issue) throw redirect({ href: issuePath(search.issue) });
  },
  loader: async ({ context }) => {
    if (context.landing) return;
    const { queryClient, trpc } = context;
    await Promise.all([
      queryClient.ensureQueryData(trpc.workspaces.overview.queryOptions()),
      queryClient.ensureQueryData(trpc.issues.board.queryOptions()),
    ]);
  },
  head: ({ match }) => {
    if (!match.context.landing)
      return {
        meta: [{ title: `${match.context.workspace.name} · Soroi Issues` }],
      };
    const { meta, links } = landingHead("issues", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { viewer, landing } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const setSearch = (patch: Partial<BoardSearch>) =>
    navigate({
      search: (prev) => ({ ...prev, ...patch }),
      replace: "q" in patch || "backlog" in patch || "newTitle" in patch,
    });
  // Stable, so the memoized cards do not all render again when a dragged card changes column.
  const openIssue = useCallback(
    (ref: string) =>
      navigate({
        to: "/issue/$ref",
        params: { ref },
        state: { fromBoard: true },
      }),
    [navigate],
  );
  if (landing) return <Landing />;
  return (
    <BoardPage
      search={search}
      setSearch={setSearch}
      openIssue={openIssue}
      viewerId={viewer.id}
    />
  );
}
