import { agentBinaryFromEnv } from "~/features/databases/server/agent-binary";
import { pool } from "~/platform/db";
import { checkHealth } from "~/platform/health";

// The /api/health answer of this process. The superadmin overview shows the same answer.
export function liveHealth() {
  return checkHealth({
    pingDatabase: () => pool.query("select 1"),
    agentBuilt: async () => (await agentBinaryFromEnv()) !== null,
  });
}
