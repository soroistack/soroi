import { readFile } from "node:fs/promises";
import { createFileRoute } from "@tanstack/react-router";
import { agentBinaryFromEnv } from "~/features/databases/server/agent-binary";

// The compiled database agent. It holds no secrets; servers check the sha256 that Orbit gave them.
export const Route = createFileRoute("/api/agent/binary")({
  server: {
    handlers: {
      GET: async () => {
        const binary = await agentBinaryFromEnv();
        if (!binary)
          return new Response("The agent is not built.", { status: 404 });
        return new Response(await readFile(binary.path), {
          headers: {
            "content-type": "application/octet-stream",
            "content-length": String(binary.size),
            "x-orbit-agent-sha256": binary.sha256,
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
