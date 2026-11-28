import { useRouteContext } from "@tanstack/react-router";

// The viewer's workspaces from the root route: the personal one first, then team workspaces.
export function useWorkspaces() {
  return useRouteContext({ from: "__root__", select: (c) => c.workspaces });
}
