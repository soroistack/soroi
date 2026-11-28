import { createFileRoute } from "@tanstack/react-router";
import { internalJson } from "~/features/git-access/server/internal-request";
import { pushed, pushedInput } from "~/features/git-access/server/service";

export const Route = createFileRoute("/internal/git/pushed")({
  server: {
    handlers: {
      POST: ({ request }) =>
        internalJson(request, (body) => pushed(pushedInput.parse(body))),
    },
  },
});
