import { useRouteContext } from "@tanstack/react-router";

// The logged-in user from the root route, or null.
export function useViewer() {
  return useRouteContext({ from: "__root__", select: (c) => c.viewer });
}
