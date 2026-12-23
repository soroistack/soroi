import { createFileRoute } from "@tanstack/react-router";
import { handleWidgetRequest } from "~/features/widget/server/widget-api";

export const Route = createFileRoute("/api/widget/$key/$action")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        handleWidgetRequest(request, params.key, params.action),
      POST: ({ request, params }) =>
        handleWidgetRequest(request, params.key, params.action),
      OPTIONS: ({ request, params }) =>
        handleWidgetRequest(request, params.key, params.action),
    },
  },
});
