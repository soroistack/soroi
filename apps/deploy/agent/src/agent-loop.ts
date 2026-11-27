import type {
  HostCommand,
  HostCommandOutput,
  HostMetrics,
} from "~/features/apps/host-protocol";
import type {
  AgentCommand,
  AgentMetrics,
  AgentMode,
  CommandOutput,
  PollRequest,
  PollResponse,
} from "~/features/databases/agent-protocol";
import { HOST_PROTOCOL_VERSION } from "~/features/apps/host-protocol";
import { SETUP_STATE_PATH } from "~/features/databases/engines/postgres/cloud-init";

import type { AgentContext } from "./agent-context";
import type { DokkrClient } from "./dokkr-client";
import { postgresSecrets } from "./host/postgres/postgres-agent";
import { redactText } from "./run-process";
import { AGENT_VERSION } from "./version";

type Envelope = PollResponse["commands"][number];
type AnyCommand = AgentCommand | HostCommand;

// The part of the agent context the loop needs. Database and host agents both provide it.
export type LoopContext = Pick<AgentContext, "files" | "sleep" | "log"> & {
  config: { bootstrapToken: string | null; mode: AgentMode };
};

export interface AgentLoopDeps {
  ctx: LoopContext;
  client: DokkrClient;
  tokenPath: string;
  configPath: string;
  binarySha256: string | null;
  collect: (() => Promise<AgentMetrics>) | null;
  // Host agents only. Sent as `hostMetrics`.
  collectHost?: () => Promise<HostMetrics>;
  // Host agents only. Lower than HOST_PROTOCOL_VERSION while a host migration is unfinished.
  hostProtocol?: () => number;
  execute: (command: AnyCommand) => Promise<CommandOutput | HostCommandOutput>;
  // Commands in different lanes run side by side. Each lane runs one command at a time.
  laneOf?: (command: AnyCommand) => string;
  selfUpdate: (update: { sha256: string; path: string }) => Promise<void>;
  exit: () => void;
}

// The setup script writes "running <step>", "failed <step>" or "done setup".
export function parseSetupState(text: string | null): PollRequest["setup"] {
  const [state, step = ""] = (text ?? "").trim().split(/\s+/);
  if (state === "done") return { state: "done", step: "done" };
  if (state === "failed") return { state: "failed", step: step.slice(0, 40) };
  return { state: "running", step: (step || "boot").slice(0, 40) };
}

// Swaps the one-time bootstrap token for a long-lived token, stored 0600. The bootstrap token is then deleted from the config.
export async function ensureToken(
  deps: Pick<AgentLoopDeps, "ctx" | "client" | "tokenPath" | "configPath">,
) {
  const { ctx } = deps;
  const stored = (await ctx.files.read(deps.tokenPath))?.trim();
  if (stored) return stored;
  const bootstrapToken = ctx.config.bootstrapToken;
  if (!bootstrapToken)
    throw new Error("No agent token and no bootstrap token.");
  const response = await deps.client.bootstrap({
    bootstrapToken,
    agentVersion: AGENT_VERSION,
    mode: ctx.config.mode,
  });
  await ctx.files.write(deps.tokenPath, `${response.agentToken}\n`, 0o600);
  await ctx.files.write(
    deps.configPath,
    `${JSON.stringify({ ...ctx.config, bootstrapToken: null }, null, 2)}\n`,
    0o600,
  );
  return response.agentToken;
}

function secretsOf(command: AnyCommand): string[] {
  switch (command.type) {
    case "deployApp":
      return [
        ...Object.values(command.env),
        command.source.kind === "git"
          ? command.source.cloneToken
          : (command.source.registryPassword ?? ""),
      ];
    case "rollbackApp":
      return Object.values(command.env);
    case "createUser":
    case "rotatePassword":
      return [command.password];
    case "restore":
    case "testRestore":
      return [command.sourceRepoConfig];
    case "ensurePostgres":
    case "createAppDatabase":
    case "rotateAppDatabasePassword":
      return postgresSecrets(command);
    case "exportAppData":
    case "importAppData":
      return [command.passphrase, command.transferToken];
    default:
      return [];
  }
}

// Runs commands one at a time per lane in arrival order, beside the poll loop, so long backups,
// restores and builds never stop the heartbeat. Database agents have one lane.
export function createCommandQueue(
  deps: Pick<AgentLoopDeps, "ctx" | "client" | "execute" | "laneOf">,
  token: () => string,
) {
  const lanes = new Map<string, { queue: Envelope[]; busy: boolean }>();
  const running = new Set<string>();

  async function report(
    id: string,
    body: Omit<Parameters<DokkrClient["result"]>[1], "commandId">,
  ) {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      try {
        await deps.client.result(token(), { commandId: id, ...body });
        return;
      } catch (error) {
        deps.ctx.log(
          `Could not report command ${id}: ${error instanceof Error ? error.message : "error"}`,
        );
        await deps.ctx.sleep(Math.min(60_000, 2000 * 2 ** attempt));
      }
    }
  }

  async function drain(lane: { queue: Envelope[]; busy: boolean }) {
    if (lane.busy) return;
    lane.busy = true;
    try {
      for (let next = lane.queue.shift(); next; next = lane.queue.shift()) {
        const { id, command } = next;
        deps.ctx.log(`Running ${command.type} ${id}`);
        try {
          const output = await deps.execute(command);
          await report(id, { ok: true, error: null, output });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          deps.ctx.log(`Command ${command.type} ${id} failed`);
          await report(id, {
            ok: false,
            error: redactText(message, secretsOf(command)).slice(0, 4000),
            output: { kind: "none" },
          });
        } finally {
          running.delete(id);
        }
      }
    } finally {
      lane.busy = false;
    }
  }

  return {
    running: () => [...running],
    idle: () => running.size === 0,
    enqueue(envelopes: Envelope[]) {
      for (const envelope of envelopes) {
        if (running.has(envelope.id)) continue;
        running.add(envelope.id);
        const name = deps.laneOf?.(envelope.command) ?? "main";
        const lane = lanes.get(name) ?? { queue: [], busy: false };
        lanes.set(name, lane);
        lane.queue.push(envelope);
      }
      return Promise.all([...lanes.values()].map(drain)).then(() => undefined);
    },
  };
}

// One heartbeat: metrics in, commands out. Commands run in the background; tests await `drained`.
export async function pollOnce(
  deps: AgentLoopDeps,
  state: { token: string; queue: ReturnType<typeof createCommandQueue> },
) {
  const setup = parseSetupState(await deps.ctx.files.read(SETUP_STATE_PATH));
  const done = setup.state === "done";
  const metrics = done && deps.collect ? await deps.collect() : null;
  const response = await deps.client.poll(state.token, {
    agentVersion: AGENT_VERSION,
    binarySha256: deps.binarySha256,
    metrics,
    ...(deps.collectHost
      ? {
          hostMetrics: done ? await deps.collectHost().catch(() => null) : null,
          hostProtocol: deps.hostProtocol?.() ?? HOST_PROTOCOL_VERSION,
        }
      : {}),
    running: state.queue.running(),
    setup,
  });
  if (response.update && state.queue.idle() && response.commands.length === 0) {
    deps.ctx.log(
      `Updating the agent to ${response.update.sha256.slice(0, 12)}`,
    );
    await deps.selfUpdate(response.update);
    deps.exit();
    return null;
  }
  return { drained: state.queue.enqueue(response.commands) };
}

export async function runAgentLoop(deps: AgentLoopDeps) {
  let token = "";
  for (let attempt = 0; token === ""; attempt += 1) {
    try {
      token = await ensureToken(deps);
    } catch (error) {
      deps.ctx.log(
        `Bootstrap failed: ${error instanceof Error ? error.message : "error"}`,
      );
      await deps.ctx.sleep(Math.min(300_000, 5000 * 2 ** Math.min(attempt, 6)));
    }
  }
  const queue = createCommandQueue(deps, () => token);
  let failures = 0;
  for (;;) {
    try {
      const polled = await pollOnce(deps, { token, queue });
      if (polled === null) return;
      failures = 0;
    } catch (error) {
      failures += 1;
      deps.ctx.log(
        `Poll failed: ${error instanceof Error ? error.message : "error"}`,
      );
      await deps.ctx.sleep(
        Math.min(120_000, 2000 * 2 ** Math.min(failures, 6)),
      );
    }
  }
}
