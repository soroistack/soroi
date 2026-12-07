import { useParams, useRouteContext } from "@tanstack/react-router";
import { useViewer } from "~/features/accounts/use-viewer";
import { useWorkspaces } from "~/features/workspaces/use-workspaces";

// The workspace of the page: the repo's owner, the workspace page itself, the workspace active in
// Soroi Account, or else the viewer's first workspace (the personal one outside suite mode).
export function useCurrentWorkspace() {
  const viewer = useViewer();
  const workspaces = useWorkspaces();
  const active = useRouteContext({
    from: "__root__",
    select: (c) => c.activeWorkspace,
  });
  const ns = useParams({ strict: false, select: (p) => p.ns });
  return ns ?? active ?? workspaces[0]?.slug ?? viewer?.username ?? "";
}
