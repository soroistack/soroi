import { createFileRoute } from "@tanstack/react-router";
import { handleApiV1 } from "~/features/api-v1/server/handler";

const handle = ({ request }: { request: Request }) => handleApiV1(request);

export const Route = createFileRoute("/api/v1/$")({
  server: {
    handlers: {
      GET: handle,
      POST: handle,
      PUT: handle,
      PATCH: handle,
      DELETE: handle,
    },
  },
});
