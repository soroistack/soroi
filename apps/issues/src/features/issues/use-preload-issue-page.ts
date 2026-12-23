import { useRouter } from "@tanstack/react-router";

// Loads the code of the issue page, which the router loads only on the first open. Called on
// hover, touch and submit, so the page renders in the same moment as its data.
export function usePreloadIssuePage() {
  const router = useRouter();
  return () => {
    void router
      .loadRouteChunk(router.routesById["/issue/$ref"])
      ?.catch(() => undefined);
  };
}
