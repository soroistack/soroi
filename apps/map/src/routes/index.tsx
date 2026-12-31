import { createFileRoute } from "@tanstack/react-router";
import { MapScreen } from "~/features/map/components/MapScreen";
import {
  parsePointRef,
  mapSearchSchema,
  splitStops,
} from "~/features/map/map-url";
import { placeQuery, routeQuery } from "~/features/map/queries";
import { sessionQuery } from "~/features/session/functions";

// The map is open to everyone. Signed-in people get the suite header with their account menu.
export const Route = createFileRoute("/")({
  validateSearch: mapSearchSchema,
  beforeLoad: async ({ context }) => ({
    session: await context.queryClient.ensureQueryData(sessionQuery),
  }),
  loaderDeps: ({ search }) => ({
    place: search.place,
    dir: search.dir,
    mode: search.mode,
    // A trip time or parking changes the route, and the time needs the browser's time zone.
    plain: !search.at && !search.park,
  }),
  // A shared link opens with its place or routes already in the page.
  loader: async ({ context, deps }) => {
    if (!import.meta.env.SSR) return;
    const { queryClient } = context;
    if (deps.place && !deps.dir)
      await queryClient.ensureQueryData(placeQuery(deps.place));
    if (!deps.dir) return;
    const refs = splitStops(deps.dir);
    if (refs.length < 2 || refs.some((ref) => !ref)) {
      await Promise.all(
        refs
          .filter(Boolean)
          .map((ref) => queryClient.ensureQueryData(placeQuery(ref))),
      );
      return;
    }
    const places = await Promise.all(
      refs.map((ref) => queryClient.ensureQueryData(placeQuery(ref))),
    );
    const points = places.flatMap((p, i) =>
      p
        ? [p.position]
        : parsePointRef(refs[i]!)
          ? [parsePointRef(refs[i]!)!]
          : [],
    );
    if (points.length === refs.length && deps.plain && deps.mode !== "transit")
      await queryClient.ensureQueryData(routeQuery(points, deps.mode ?? "car"));
  },
  head: () => ({ meta: [{ title: "Soroi Map" }] }),
  component: MapScreen,
});
