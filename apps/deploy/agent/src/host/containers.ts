import type { AppRuntime } from "~/features/apps/host-protocol";
import {
  APP_LABEL,
  DEPLOYMENT_LABEL,
  ENV_FILES_DIR,
} from "~/features/apps/engine/host-runtime";

import type { RunOptions } from "../run-process";
import type { HostContext } from "./host-context";
import { runChecked } from "../run-process";
import { appAddressOf } from "./app-network";

type Ctx = Pick<HostContext, "run" | "files" | "resources">;

// docker --env-file reads one KEY=VALUE per line, so a value cannot hold a line break.
export function renderEnvFile(env: Record<string, string>, port: number) {
  const all = { PORT: String(port), ...env };
  return `${Object.entries(all)
    .map(([key, value]) => {
      if (/[\r\n]/.test(value)) {
        throw new Error(
          `${key} has a line break. Store it with \\n escapes or base64.`,
        );
      }
      return `${key}=${value}`;
    })
    .join("\n")}\n`;
}

// Writes the env file 0600, runs `fn` with its path and always deletes the file.
// Docker keeps the values in the container config. They never appear in argv.
export async function withEnvFile<T>(
  ctx: Ctx,
  input: { name: string; env: Record<string, string>; port: number },
  fn: (path: string) => Promise<T>,
) {
  const path = `${ENV_FILES_DIR}/${input.name}.env`;
  await ctx.files.write(path, renderEnvFile(input.env, input.port), 0o600);
  try {
    return await fn(path);
  } finally {
    await ctx.files.remove(path);
  }
}

// Same as Dokkr's SYSTEM_RESERVE_MB: the OS, Docker, Caddy and the agent need this much.
export const AUTO_SYSTEM_RESERVE_MB = 512;
// A quarter of Docker's default weight (1024). Under contention reserved apps get CPU first.
export const AUTO_CPU_SHARES = 256;
// The kernel kills an auto app before a reserved one when the server runs out of memory.
export const AUTO_OOM_SCORE_ADJ = 500;

// Reserved apps get their memory protected from reclaim (memory.low) and a CPU weight that
// grows with their cores. Auto apps get no CPU cap and may use all memory but the system's.
export function limitArgs(app: AppRuntime, hostMemoryBytes: number) {
  const resourceArgs =
    app.resourceMode === "auto"
      ? autoLimitArgs(hostMemoryBytes)
      : [
          "--memory",
          `${app.memoryMb}m`,
          "--memory-swap",
          `${app.memoryMb}m`,
          "--memory-reservation",
          `${app.memoryMb}m`,
          "--cpus",
          String(app.cpus),
          "--cpu-shares",
          String(Math.max(2, Math.round(app.cpus * 1024))),
        ];
  return [
    ...resourceArgs,
    "--pids-limit",
    "1024",
    "--security-opt",
    "no-new-privileges",
    // Without raw sockets an app cannot spoof Postgres on its network.
    "--cap-drop",
    "NET_RAW",
  ];
}

function autoLimitArgs(hostMemoryBytes: number) {
  const capMb = Math.max(
    256,
    Math.floor(hostMemoryBytes / 2 ** 20) - AUTO_SYSTEM_RESERVE_MB,
  );
  return [
    "--memory",
    `${capMb}m`,
    "--memory-swap",
    `${capMb}m`,
    "--cpu-shares",
    String(AUTO_CPU_SHARES),
    "--oom-score-adj",
    String(AUTO_OOM_SCORE_ADJ),
  ];
}

// One Docker volume per app, named after its slug. During a deploy the old and new containers share it.
export function dataVolumeName(slug: string) {
  return `dokkr-data-${slug}`;
}

export function dataArgs(app: AppRuntime) {
  if (!app.dataPath) return [];
  return [
    "--mount",
    `type=volume,source=${dataVolumeName(app.slug)},target=${app.dataPath}`,
  ];
}

export function publishArgs(app: AppRuntime) {
  return app.publicPorts.flatMap(({ port, protocol }) => [
    "--publish",
    `${port}:${port}/${protocol}`,
  ]);
}

export function labelArgs(slug: string, deploymentId: string) {
  return [
    "--label",
    `${APP_LABEL}=${slug}`,
    "--label",
    `${DEPLOYMENT_LABEL}=${deploymentId}`,
  ];
}

export async function startContainer(
  ctx: Ctx,
  input: {
    name: string;
    image: string;
    app: AppRuntime;
    deploymentId: string;
    env: Record<string, string>;
    command: string[];
    network: string;
  },
) {
  await ctx.run("docker", ["rm", "--force", input.name]);
  await withEnvFile(
    ctx,
    { name: input.name, env: input.env, port: input.app.port },
    (envFile) =>
      runChecked(
        ctx.run,
        "docker",
        [
          "run",
          "--detach",
          "--name",
          input.name,
          "--network",
          input.network,
          "--restart",
          "unless-stopped",
          ...limitArgs(input.app, ctx.resources().memoryBytes),
          ...dataArgs(input.app),
          ...publishArgs(input.app),
          "--env-file",
          envFile,
          ...labelArgs(input.app.slug, input.deploymentId),
          input.image,
          ...input.command,
        ],
        { timeoutMs: 5 * 60_000 },
      ),
  );
}

// Runs the release command once in the new image, with the app's env, and waits for it.
export async function runRelease(
  ctx: Ctx,
  input: {
    name: string;
    image: string;
    app: AppRuntime;
    deploymentId: string;
    env: Record<string, string>;
    command: string;
    network: string;
    onLine: RunOptions["onLine"];
  },
) {
  const releaseName = `${input.name}-release`;
  try {
    const result = await withEnvFile(
      ctx,
      { name: releaseName, env: input.env, port: input.app.port },
      (envFile) =>
        ctx.run(
          "docker",
          [
            "run",
            "--rm",
            "--name",
            releaseName,
            "--network",
            input.network,
            ...limitArgs(input.app, ctx.resources().memoryBytes),
            ...dataArgs(input.app),
            "--env-file",
            envFile,
            ...labelArgs(input.app.slug, input.deploymentId),
            // Railpack images have the entrypoint `bash -c`. It runs only the first
            // argument, so `sh -c <command>` after the image ran a bare `sh` and exited 0.
            "--entrypoint",
            "sh",
            input.image,
            // The command runs inside the app's own container, not on the server.
            "-c",
            input.command,
          ],
          { timeoutMs: 15 * 60_000, onLine: input.onLine },
        ),
    );
    if (result.code !== 0) {
      throw new Error(`The release command exited with ${result.code}.`);
    }
  } finally {
    // After a timeout the docker client is gone but the container still runs.
    await ctx.run("docker", ["rm", "--force", releaseName]);
  }
}

// The host reaches containers by their address on the app's network. Docker's DNS works
// only inside containers, and Caddy runs on the host.
export async function containerAddress(ctx: Ctx, name: string) {
  const result = await runChecked(ctx.run, "docker", [
    "inspect",
    "--type",
    "container",
    "--format",
    "{{json .NetworkSettings.Networks}}",
    name,
  ]);
  return appAddressOf(
    JSON.parse(result.stdout) as Parameters<typeof appAddressOf>[0],
  );
}

export async function appContainers(ctx: Ctx, slug: string) {
  const result = await runChecked(ctx.run, "docker", [
    "ps",
    "--all",
    "--filter",
    `label=${APP_LABEL}=${slug}`,
    "--format",
    "{{.Names}}",
  ]);
  return result.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export async function stopAndRemove(
  ctx: Ctx,
  name: string,
  // Runs between stop and remove, while the container's log still exists.
  beforeRemove?: () => Promise<void>,
) {
  await ctx.run("docker", ["stop", "--time", "30", name], {
    timeoutMs: 60_000,
  });
  await beforeRemove?.();
  await ctx.run("docker", ["rm", "--force", name]);
}
