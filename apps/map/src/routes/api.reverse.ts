import { createFileRoute } from "@tanstack/react-router";
import { reversePlace } from "~/features/places/server/search";

export const Route = createFileRoute("/api/reverse")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const lng = Number(url.searchParams.get("lng"));
        const lat = Number(url.searchParams.get("lat"));
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
          return Response.json(
            { error: "lng and lat are needed." },
            { status: 400 },
          );
        }
        return Response.json({ place: await reversePlace([lng, lat]) });
      },
    },
  },
});
