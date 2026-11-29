import { useRouteContext } from "@tanstack/react-router";

// The Soroi Account links in suite mode, else null.
export function useSuite() {
  return useRouteContext({ from: "__root__", select: (c) => c.suite });
}
