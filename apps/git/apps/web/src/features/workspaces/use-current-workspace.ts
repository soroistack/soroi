import { useParams } from "@tanstack/react-router";
import { useViewer } from "~/features/accounts/use-viewer";
import { useWorkspaces } from "~/features/workspaces/use-workspaces";

// The workspace of the page: the repo's owner, the workspace page itself, or else the viewer's
// first workspace (the personal one, or the first Soroi workspace in suite mode).
export function useCurrentWorkspace() {
  const viewer = useViewer();
  const workspaces = useWorkspaces();
  const ns = useParams({ strict: false, select: (p) => p.ns });
  return ns ?? workspaces[0]?.slug ?? viewer?.username ?? "";
}
