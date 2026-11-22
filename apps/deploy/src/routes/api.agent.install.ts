import { createFileRoute } from "@tanstack/react-router";
import { attachInstallScript } from "~/features/apps/server/service";
import { bearerToken, clientIp } from "~/features/databases/server/agent-api";
import { createRateLimiter } from "~/features/databases/server/agent-rate-limit";
import { db } from "~/platform/db";

const takeAttempt = createRateLimiter({ limit: 20, windowMs: 3_600_000 });

// The install script for a server Dokkr did not create. The owner runs
// `curl -H "Authorization: Bearer <token>" … | bash` on that server. The token stays out of the
// URL, so no access log keeps it.
export const Route = createFileRoute("/api/agent/install")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!takeAttempt(clientIp(request))) {
          return new Response("Too many attempts. Try again later.\n", {
            status: 429,
            headers: { "retry-after": "3600" },
          });
        }
        const token = bearerToken(request.headers.get("authorization"));
        const script = token
          ? await attachInstallScript(db, {
              bootstrapToken: token,
              now: new Date(),
            })
          : null;
        if (!script) {
          return new Response(
            'echo "Dokkr: this install command is used or expired. Get a new one in Dokkr." >&2; exit 1\n',
            { status: 404, headers: { "content-type": "text/plain" } },
          );
        }
        return new Response(script, {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
