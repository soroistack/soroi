import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { BUILDS_DIR, ENV_FILES_DIR } from "~/features/apps/engine/host-runtime";
// Entry point of the compiled agent: `dokkr-agent run`.
import {
  agentConfigSchema,
  hostAgentConfigSchema,
} from "~/features/databases/agent-protocol";
import { AGENT_CONFIG_PATH } from "~/features/databases/engines/postgres/cloud-init";

import { createSystemContext, nodeFiles } from "./agent-context";
import { runAgentLoop } from "./agent-loop";
import { runCommand } from "./commands";
import { createDokkrClient } from "./dokkr-client";
import { unpauseApps } from "./host/app-data-copies";
import { createAppLogShipper } from "./host/app-log-shipper";
import { askpassAnswer } from "./host/git-source";
import {
  createHostAgent,
  hostLaneOf,
  isHostCommand,
} from "./host/host-commands";
import { createHostContext } from "./host/host-context";
import { ensureHostPatching } from "./host/host-patching";
import { sshAskpassAnswer } from "./host/postgres/repo-login";
import { createMetricsCollector } from "./metrics";
import { followProcess } from "./run-process";
import { fileSha256, selfUpdate } from "./self-update";
import { AGENT_VERSION } from "./version";

const TOKEN_PATH = "/var/lib/dokkr-agent/token";

async function runHost(raw: unknown) {
  const config = hostAgentConfigSchema.parse(raw);
  const client = createDokkrClient(config.baseUrl);
  const readToken = async () =>
    (await nodeFiles.read(TOKEN_PATH))?.trim() ?? "";
  const hostCtx = createHostContext({
    postLog: async (body) => client.deploymentLog(await readToken(), body),
    moveFiles: {
      send: async (input) => client.sendMoveFile(await readToken(), input),
      fetch: async (input) => client.fetchMoveFile(await readToken(), input),
    },
  });
  const logs = createAppLogShipper({
    run: hostCtx.run,
    follow: followProcess,
    files: hostCtx.files,
    post: async (body) => client.appLogs(await readToken(), body),
    newId: randomUUID,
    now: hostCtx.now,
    sleep: hostCtx.sleep,
    log: hostCtx.log,
  });
  const host = createHostAgent(hostCtx, logs);
  await host.reloadCaddy().catch((error: unknown) => {
    hostCtx.log(
      `Could not load Caddy at start: ${error instanceof Error ? error.message : "error"}`,
    );
  });
  // Left over when the agent stopped mid-deploy. Env files hold app secrets.
  await hostCtx.files.remove(ENV_FILES_DIR);
  await hostCtx.files.remove(BUILDS_DIR);
  await ensureHostPatching(hostCtx);
  await unpauseApps(hostCtx).catch((error: unknown) => {
    hostCtx.log(
      `Could not check for paused apps: ${error instanceof Error ? error.message : "error"}`,
    );
  });
  // Runs beside the poll loop for the life of the agent. It catches its own errors.
  void logs.run();
  await runAgentLoop({
    ctx: {
      files: hostCtx.files,
      sleep: hostCtx.sleep,
      log: hostCtx.log,
      config,
    },
    client,
    tokenPath: TOKEN_PATH,
    configPath: AGENT_CONFIG_PATH,
    binarySha256: await fileSha256(process.execPath),
    collect: null,
    collectHost: () => host.collect(),
    execute: (command) => {
      if (!isHostCommand(command)) {
        throw new Error(`Command ${command.type} is not allowed in host mode.`);
      }
      return host.execute(command);
    },
    laneOf: hostLaneOf,
    selfUpdate: (update) => selfUpdate(client, update),
    exit: () => process.exit(0),
  });
}

async function main() {
  // git runs this binary as GIT_ASKPASS during a clone. See host/git-source.ts.
  const answer = askpassAnswer(process.argv[2] ?? "", process.env);
  if (answer !== null) {
    process.stdout.write(`${answer}\n`);
    return;
  }
  // ssh runs this binary as SSH_ASKPASS once, to install the backup key. See host/postgres/repo-login.ts.
  const sshAnswer = await sshAskpassAnswer(
    process.argv[2] ?? "",
    process.env,
    (path) => readFile(path, "utf8"),
  );
  if (sshAnswer !== null) {
    process.stdout.write(`${sshAnswer}\n`);
    return;
  }
  const [command] = process.argv.slice(2);
  if (command === "version") {
    console.log(AGENT_VERSION);
    return;
  }
  if (command !== "run") {
    console.error("Usage: dokkr-agent run | version");
    process.exit(2);
  }
  const raw = JSON.parse(await readFile(AGENT_CONFIG_PATH, "utf8")) as unknown;
  if ((raw as { mode?: unknown } | null)?.mode === "host") {
    await runHost(raw);
    return;
  }
  const config = agentConfigSchema.parse(raw);
  const ctx = createSystemContext(config);
  const client = createDokkrClient(config.baseUrl);
  await runAgentLoop({
    ctx,
    client,
    tokenPath: TOKEN_PATH,
    configPath: AGENT_CONFIG_PATH,
    binarySha256: await fileSha256(process.execPath),
    collect: config.mode === "database" ? createMetricsCollector(ctx) : null,
    execute: (agentCommand) => {
      if (isHostCommand(agentCommand)) {
        throw new Error(
          `Command ${agentCommand.type} is not allowed in ${config.mode} mode.`,
        );
      }
      return runCommand(ctx, agentCommand);
    },
    laneOf: (agentCommand) =>
      agentCommand.type === "backupNow" ? "backup" : "main",
    selfUpdate: (update) => selfUpdate(client, update),
    exit: () => process.exit(0),
  });
}

await main();
