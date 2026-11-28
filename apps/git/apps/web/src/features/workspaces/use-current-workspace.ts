import { useParams } from "@tanstack/react-router";
import { useViewer } from "~/features/accounts/use-viewer";

// The workspace of the page: the repo's owner, the workspace page itself, or else the viewer's
// personal workspace.
export function useCurrentWorkspace() {
  const viewer = useViewer();
  const ns = useParams({ strict: false, select: (p) => p.ns });
  return ns ?? viewer?.username ?? "";
}
