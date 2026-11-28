import { createFileRoute } from "@tanstack/react-router";
import { internalJson } from "~/features/git-access/server/internal-request";
import { forwardInput, forwardPush } from "~/features/linked/server/push";

// gitd's pre-receive hook for linked repos: push to the original before PlainGit takes the push.
export const Route = createFileRoute("/internal/git/forward")({
  server: {
    handlers: {
      POST: ({ request }) =>
        internalJson(request, (body) => forwardPush(forwardInput.parse(body))),
    },
  },
});
