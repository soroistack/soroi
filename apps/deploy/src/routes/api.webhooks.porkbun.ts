import { createFileRoute } from "@tanstack/react-router";
import { defaultDomainDeps } from "~/features/domains/server/domain-deps";
import { handlePorkbunWebhook } from "~/features/domains/server/porkbun-webhook";
import { db } from "~/platform/db";

// Porkbun signs "{timestamp}.{raw body}", so the body is read as text before any parsing.
export const Route = createFileRoute("/api/webhooks/porkbun")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const answer = await handlePorkbunWebhook(
          db,
          {
            rawBody: await request.text(),
            signature: request.headers.get("x-porkbun-signature"),
            timestamp: request.headers.get("x-porkbun-webhook-timestamp"),
          },
          defaultDomainDeps,
        );
        return Response.json(answer.body, { status: answer.status });
      },
    },
  },
});
