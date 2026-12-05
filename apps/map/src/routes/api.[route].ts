import { createFileRoute } from "@tanstack/react-router";
import { routeQuerySchema } from "~/features/routing/route-query";
import { isRoutingUnavailable } from "~/features/routing/server/graph";
import { planRoutes } from "~/features/routing/server/plan";

export const Route = createFileRoute("/api/route")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = routeQuerySchema.safeParse(
          await request.json().catch(() => null),
        );
        if (!parsed.success)
          return Response.json({ error: "Bad route query." }, { status: 400 });
        try {
          return Response.json({ routes: await planRoutes(parsed.data) });
        } catch (error) {
          if (isRoutingUnavailable(error)) {
            return Response.json(
              { error: "Routing is offline. Try again in a minute." },
              { status: 503 },
            );
          }
          const message = error instanceof Error ? error.message : "No route.";
          return Response.json({ error: message }, { status: 400 });
        }
      },
    },
  },
});
