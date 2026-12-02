import type {
  HostCommand,
  HostCommandOutput,
} from "~/features/apps/host-protocol";
import { hostCommandSchema } from "~/features/apps/host-protocol";

import type { HostContext, HostRuntime } from "./host-context";
import { uploadAppData } from "./app-data-copies";
import {
  applyRoutes,
  pruneImages,
  reloadCaddy,
  removeApp,
  restartApp,
  stopApp,
} from "./app-lifecycle";
import { exportAppData, importAppData, removeAppData } from "./app-move";
import { deployApp, rollbackApp } from "./deploy";
import { createHostMetricsCollector } from "./host-metrics";
import { createLock } from "./host-state";
import {
  createPostgresAgent,
  isPostgresCommand,
  isPostgresCommandType,
  postgresLaneOf,
} from "./postgres/postgres-agent";

const HOST_COMMAND_TYPES: readonly string[] = hostCommandSchema.options.map(
  (option) => option.shape.type.value,
);

export function isHostCommand(command: {
  type: string;
}): command is HostCommand {
  return HOST_COMMAND_TYPES.includes(command.type);
}

// Builds and container swaps share one lane, so a small server runs one build at a time.
// Route changes, restarts and stops use the other lane and never wait for a build.
// The data copies of an app move take long and get a lane of their own.
// Locked copies of persistent folders pause the app for their SQLite snapshot. They share the
// build lane, so no deploy starts an unpaused second container during the pause.
// Shared Postgres commands: see postgresLaneOf.
export function hostLaneOf(command: { type: string }) {
  if (isPostgresCommandType(command.type)) return postgresLaneOf(command);
  if (command.type === "exportAppData" || command.type === "importAppData") {
    return "transfer";
  }
  return command.type === "deployApp" ||
    command.type === "rollbackApp" ||
    command.type === "pruneImages" ||
    command.type === "uploadAppData"
    ? "build"
    : "control";
}

const NONE: HostCommandOutput = { kind: "none" };

// The protocol leaves these slugs free-form. They end up in docker arguments, so check them here.
function slugOf(value: string) {
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(value)) {
    throw new Error("Invalid app slug.");
  }
  return value;
}

export function createHostAgent(ctx: HostContext, logs?: HostRuntime["logs"]) {
  const runtime: HostRuntime = { ctx, lock: createLock(), logs };
  const collectHost = createHostMetricsCollector(runtime);
  const postgres = createPostgresAgent(ctx);
  return {
    async collect() {
      const metrics = await collectHost();
      const block = await postgres.collect().catch((error: unknown) => {
        ctx.log(
          `Could not read Postgres metrics: ${error instanceof Error ? error.message : "error"}`,
        );
        return undefined;
      });
      return block ? { ...metrics, postgres: block } : metrics;
    },
    runtime,
    reloadCaddy: () => reloadCaddy(runtime),
    async execute(command: HostCommand): Promise<HostCommandOutput> {
      if (isPostgresCommand(command)) return postgres.execute(command);
      switch (command.type) {
        case "deployApp":
          return deployApp(runtime, command);
        case "rollbackApp":
          return rollbackApp(runtime, command);
        case "restartApp":
          await restartApp(runtime, slugOf(command.appSlug));
          return NONE;
        case "stopApp":
          await stopApp(runtime, slugOf(command.appSlug));
          return NONE;
        case "removeApp":
          await removeApp(runtime, slugOf(command.appSlug));
          return NONE;
        case "applyRoutes":
          for (const route of command.routes) slugOf(route.appSlug);
          await applyRoutes(runtime, command.routes);
          return NONE;
        case "pruneImages":
          await pruneImages(runtime, command.keepPerApp);
          return NONE;
        case "exportAppData":
          slugOf(command.appSlug);
          return exportAppData(ctx, command);
        case "importAppData":
          slugOf(command.appSlug);
          return importAppData(ctx, command);
        case "removeAppData":
          await removeAppData(ctx, slugOf(command.appSlug));
          return NONE;
        case "uploadAppData":
          for (const copy of command.copies) slugOf(copy.appSlug);
          return uploadAppData(ctx, command);
      }
    },
  };
}
