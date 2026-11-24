import { createFileRoute } from "@tanstack/react-router";
import { segmentsOf } from "~/features/browse/repo-section";
import { serveRaw } from "~/features/browse/server/raw";

export const Route = createFileRoute("/$ns/$name_/raw/$")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        serveRaw(request, params.ns, params.name, segmentsOf(params._splat)),
    },
  },
});
