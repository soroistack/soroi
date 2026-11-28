import { createFileRoute } from "@tanstack/react-router";
import { loadAppDeps } from "~/features/apps/server/app-deps";
import { handleCiDeploy } from "~/features/apps/server/ci-deploy";
import { defaultCloudDeps } from "~/features/cloud-resources/server/service";
import { createRateLimiter } from "~/features/databases/server/agent-rate-limit";
import { db } from "~/platform/db";

const limit = createRateLimiter({ limit: 30, windowMs: 60_000 });

// CI mode: the user's CI calls this with the app's deploy token after it pushed an image.
export const Route = createFileRoute("/api/deploy")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown = null;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "invalid_json" }, { status: 400 });
        }
        const deps = await loadAppDeps(defaultCloudDeps);
        const result = await handleCiDeploy(
          db,
          { authorization: request.headers.get("authorization"), body, limit },
          { box: deps.box, now: deps.now(), baseUrl: deps.baseUrl },
        );
        return Response.json(result.body, { status: result.status });
      },
    },
  },
});
