import { createFileRoute } from "@tanstack/react-router";
import { loadAppDeps } from "~/features/apps/server/app-deps";
import { handleGitlabWebhook } from "~/features/apps/server/webhooks";
import { defaultCloudDeps } from "~/features/cloud-resources/server/service";
import { db } from "~/platform/db";

// GitLab project webhooks. X-Gitlab-Token is the app's own secret. Commit statuses go out after the answer.
export const Route = createFileRoute("/api/webhooks/gitlab")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const result = await handleGitlabWebhook(
          db,
          {
            rawBody: await request.text(),
            token: request.headers.get("x-gitlab-token"),
            event: request.headers.get("x-gitlab-event"),
            deliveryId:
              request.headers.get("x-gitlab-event-uuid") ??
              request.headers.get("idempotency-key"),
          },
          await loadAppDeps(defaultCloudDeps),
        );
        void result.after();
        return Response.json(result.body, { status: result.status });
      },
    },
  },
});
