import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { SIDE_AREA_COOKIE } from "~/features/shell/side-area";

const sideAreaKey = ["side-area-hidden"];

// Shows or hides the left side area. The query cache shares the state between the shell and the toolbar.
export function useSideArea() {
  const { session } = useRouteContext({ from: "/_app" });
  const queryClient = useQueryClient();
  const { data: hidden } = useQuery({
    queryKey: sideAreaKey,
    queryFn: () => session.sideHidden,
    initialData: session.sideHidden,
    staleTime: Infinity,
  });

  function toggle() {
    const next = !hidden;
    document.cookie = `${SIDE_AREA_COOKIE}=${next ? "hidden" : "shown"}; path=/; max-age=31536000; samesite=lax`;
    queryClient.setQueryData(sideAreaKey, next);
  }

  return { hidden, toggle };
}
