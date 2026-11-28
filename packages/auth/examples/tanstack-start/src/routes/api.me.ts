import { createFileRoute } from "@tanstack/react-router";
import { auth } from "~/auth";

export const Route = createFileRoute("/api/me")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const current = await auth.withRequest(request).session();
        if (!current) return Response.json(null, { status: 401 });
        return Response.json(current);
      },
    },
  },
});
