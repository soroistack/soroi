import type { Workspace } from "~/features/workspaces/workspaces";
import { activateWorkspace } from "~/features/accounts/session";
import { useSuite } from "~/features/accounts/use-suite";

// Suite mode: a workspace picked in Git becomes the active one in Soroi Account too.
export function useActivateWorkspace() {
  const suite = useSuite();
  return (workspace: Workspace) => {
    if (!suite || workspace.personal) return;
    activateWorkspace({ data: { slug: workspace.slug } }).catch(
      () => undefined,
    );
  };
}
