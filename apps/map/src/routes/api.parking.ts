import { createFileRoute } from "@tanstack/react-router";
import { parkingNear } from "~/features/parking/server/near";

// Parking lots near a destination, for the phone app's "Need parking".
export const Route = createFileRoute("/api/parking")({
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
        return Response.json({ lots: await parkingNear([lng, lat]) });
      },
    },
  },
});
