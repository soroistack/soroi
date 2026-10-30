import type {
  HostCommand,
  HostCommandOutput,
} from "~/features/apps/host-protocol";
import { hostCommandSchema } from "~/features/apps/host-protocol";

import type { HostContext, HostRuntime } from "./host-context";
import {
  applyRoutes,
  pruneImages,
  removeApp,
  restartApp,
  stopApp,
} from "./app-lifecycle";
import { deployApp, rollbackApp } from "./deploy";
import { createHostMetricsCollector } from "./host-metrics";
import { createLock } from "./host-state";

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
export function hostLaneOf(command: { type: string }) {
  return command.type === "deployApp" ||
    command.type === "rollbackApp" ||
    command.type === "pruneImages"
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

export function createHostAgent(ctx: HostContext) {
  const runtime: HostRuntime = { ctx, lock: createLock() };
  return {
    collect: createHostMetricsCollector(runtime),
    async execute(command: HostCommand): Promise<HostCommandOutput> {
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
      }
    },
  };
}
