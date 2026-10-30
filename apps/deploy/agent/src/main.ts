import { readFile } from "node:fs/promises";
// Entry point of the compiled agent: `orbit-agent run`.
import { agentConfigSchema } from "~/features/databases/agent-protocol";
import { AGENT_CONFIG_PATH } from "~/features/databases/engines/postgres/cloud-init";

import { createSystemContext } from "./agent-context";
import { runAgentLoop } from "./agent-loop";
import { runCommand } from "./commands";
import { createMetricsCollector } from "./metrics";
import { createOrbitClient } from "./orbit-client";
import { fileSha256, selfUpdate } from "./self-update";
import { AGENT_VERSION } from "./version";

const TOKEN_PATH = "/var/lib/orbit-agent/token";

async function main() {
  const [command] = process.argv.slice(2);
  if (command === "version") {
    console.log(AGENT_VERSION);
    return;
  }
  if (command !== "run") {
    console.error("Usage: orbit-agent run | version");
    process.exit(2);
  }
  const config = agentConfigSchema.parse(
    JSON.parse(await readFile(AGENT_CONFIG_PATH, "utf8")),
  );
  const ctx = createSystemContext(config);
  const client = createOrbitClient(config.baseUrl);
  await runAgentLoop({
    ctx,
    client,
    tokenPath: TOKEN_PATH,
    configPath: AGENT_CONFIG_PATH,
    binarySha256: await fileSha256(process.execPath),
    collect: config.mode === "database" ? createMetricsCollector(ctx) : null,
    execute: (agentCommand) => runCommand(ctx, agentCommand),
    selfUpdate: (update) => selfUpdate(client, update),
    exit: () => process.exit(0),
  });
}

await main();
