import { createFileRoute } from "@tanstack/react-router";
import { internalJson } from "~/features/git-access/server/internal-request";
import {
  authorize,
  authorizeInput,
} from "~/features/git-access/server/service";

export const Route = createFileRoute("/internal/git/authorize")({
  server: {
    handlers: {
      POST: ({ request }) =>
        internalJson(request, (body) => authorize(authorizeInput.parse(body))),
    },
  },
});
