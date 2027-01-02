import { useRouteContext } from "@tanstack/react-router";

export function useRecentSignIn() {
  return useRouteContext({
    from: "__root__",
    select: (c) => c.recentSignIn,
  });
}
