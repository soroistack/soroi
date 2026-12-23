import { createFileRoute } from "@tanstack/react-router";
import { handleFrameRequest } from "~/features/frames/server/frame-response";

export const Route = createFileRoute("/frame/$optionId")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        handleFrameRequest(request, params.optionId),
    },
  },
});
