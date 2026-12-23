import { createFileRoute } from "@tanstack/react-router";
import { searchPlaces } from "~/features/places/server/search";

function nearParam(value: string | null): [number, number] | undefined {
  const [lng, lat] = (value ?? "").split(",").map(Number);
  return Number.isFinite(lng) && Number.isFinite(lat)
    ? [lng!, lat!]
    : undefined;
}

export const Route = createFileRoute("/api/search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const q = (url.searchParams.get("q") ?? "").slice(0, 120);
        const places = await searchPlaces(q, {
          near: nearParam(url.searchParams.get("near")),
        });
        return Response.json({ places });
      },
    },
  },
});
