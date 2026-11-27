import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { createFileRoute } from "@tanstack/react-router";
import { OLD_AGENT_SHA256_HEADER } from "~/features/apps/server/rename-migration";
import { clientIp } from "~/features/databases/server/agent-api";
import { agentBinaryFromEnv } from "~/features/databases/server/agent-binary";
import { createRateLimiter } from "~/features/databases/server/agent-rate-limit";

// A server downloads the agent at boot and on updates. The limit stops one IP from using up bandwidth.
const takeDownload = createRateLimiter({ limit: 20, windowMs: 3_600_000 });

// The compiled database agent. It holds no secrets; servers check the sha256 that Dokkr gave them.
export const Route = createFileRoute("/api/agent/binary")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!takeDownload(clientIp(request))) {
          return new Response("Too many downloads. Try again later.", {
            status: 429,
            headers: { "retry-after": "3600" },
          });
        }
        const binary = await agentBinaryFromEnv();
        if (!binary)
          return new Response("The agent is not built.", { status: 404 });
        const body = Readable.toWeb(
          createReadStream(binary.path),
        ) as ReadableStream<Uint8Array>;
        return new Response(body, {
          headers: {
            "content-type": "application/octet-stream",
            "content-length": String(binary.size),
            "x-dokkr-agent-sha256": binary.sha256,
            [OLD_AGENT_SHA256_HEADER]: binary.sha256,
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
