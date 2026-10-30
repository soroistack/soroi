import { createFileRoute } from "@tanstack/react-router";
import { loadAppDeps } from "~/features/apps/server/app-deps";
import { handleGithubWebhook } from "~/features/apps/server/webhooks";
import { defaultCloudDeps } from "~/features/cloud-resources/server/service";
import { db } from "~/platform/db";

// GitHub signs the raw body, so it is read as text before any parsing. The answer comes
// before commit statuses are posted, so GitHub never waits on them.
export const Route = createFileRoute("/api/webhooks/github")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const result = await handleGithubWebhook(
          db,
          {
            rawBody: await request.text(),
            signature: request.headers.get("x-hub-signature-256"),
            event: request.headers.get("x-github-event"),
            deliveryId: request.headers.get("x-github-delivery"),
          },
          await loadAppDeps(defaultCloudDeps),
        );
        void result.after();
        return Response.json(result.body, { status: result.status });
      },
    },
  },
});
