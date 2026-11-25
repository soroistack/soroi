import { createHash } from "node:crypto";
import { posix } from "node:path";
import type { BuildSettings } from "~/features/apps/host-protocol";
import {
  BUILDER_NAME,
  OLD_BUILDER_NAMES,
  RAILPACK_FRONTEND,
} from "~/features/apps/engine/host-runtime";

import type { HostContext } from "./host-context";
import { runChecked } from "../run-process";

export const BUILD_TIMEOUT_MS = 30 * 60_000;

// A repo path from app settings. It must stay inside the checkout.
export function repoPath(dir: string, relative: string) {
  const normalized = posix.normalize(relative);
  if (
    posix.isAbsolute(normalized) ||
    normalized === ".." ||
    normalized.startsWith("../")
  ) {
    throw new Error(`"${relative.slice(0, 80)}" leaves the repository.`);
  }
  return normalized === "." ? dir : posix.join(dir, normalized);
}

// Builds run in a BuildKit container with fixed limits, so a build cannot starve the live apps.
// The builder takes half of the server's memory (at least 1 GB) and all but half a core.
// A build that needs more fails with out of memory, and the apps keep the other half.
// Its CPU shares are a quarter of the Docker default: when apps need the CPU, they win 4 to 1.
// An idle server still gives the build all its cores.
export const BUILDER_CPU_SHARES = 256;
export const BUILDER_MIN_MEMORY_MB = 1024;

// Fixed at creation: buildx keeps the limit in its container, so it cannot follow app limits.
export function builderMemoryMb(memoryBytes: number) {
  return Math.max(BUILDER_MIN_MEMORY_MB, Math.floor(memoryBytes / 2 / 2 ** 20));
}

export async function ensureBuilder(
  ctx: Pick<HostContext, "run" | "resources">,
) {
  const existing = await ctx.run("docker", ["buildx", "inspect", BUILDER_NAME]);
  if (existing.code === 0) return;
  // Best effort: an old builder holds memory and build cache that nothing uses any more.
  for (const name of OLD_BUILDER_NAMES) {
    await ctx.run("docker", ["buildx", "rm", "--force", name]);
  }
  const { memoryBytes, cpus } = ctx.resources();
  const memoryMb = builderMemoryMb(memoryBytes);
  const cpuQuota = Math.max(50_000, Math.floor((cpus - 0.5) * 100_000));
  await runChecked(ctx.run, "docker", [
    "buildx",
    "create",
    "--name",
    BUILDER_NAME,
    "--driver",
    "docker-container",
    "--driver-opt",
    `memory=${memoryMb}m`,
    "--driver-opt",
    `memory-swap=${memoryMb}m`,
    "--driver-opt",
    "cpu-period=100000",
    "--driver-opt",
    `cpu-quota=${cpuQuota}`,
    "--driver-opt",
    `cpu-shares=${BUILDER_CPU_SHARES}`,
  ]);
}

function secretsHash(env: Record<string, string>) {
  const hash = createHash("sha256");
  for (const key of Object.keys(env).sort())
    hash.update(`${key}=${env[key]}\0`);
  return hash.digest("hex");
}

// Every env var is offered to the build as a BuildKit secret: only its name is in argv.
// The docker CLI reads each value from its own environment under a fixed name. User names such
// as LD_PRELOAD or DOCKER_HOST would otherwise change the root docker process itself.
export function buildSecrets(env: Record<string, string>) {
  const keys = Object.keys(env).sort();
  return {
    args: keys.flatMap((key, index) => [
      "--secret",
      `id=${key},env=ORBIT_BUILD_SECRET_${index}`,
    ]),
    env: Object.fromEntries(
      keys.map((key, index) => [`ORBIT_BUILD_SECRET_${index}`, env[key] ?? ""]),
    ),
  };
}

export type BuildKind = "dockerfile" | "railpack";

export async function chooseBuild(
  ctx: Pick<HostContext, "files">,
  context: string,
  build: BuildSettings,
): Promise<BuildKind> {
  if (build.mode !== "auto") return build.mode;
  const dockerfile = await ctx.files.read(
    repoPath(context, build.dockerfilePath),
  );
  return dockerfile === null ? "railpack" : "dockerfile";
}

// Builds the checkout in `dir` into `tag` and loads it into Docker. Returns the build kind.
// Railpack reads its settings (RAILPACK_INSTALL_CMD, RAILPACK_PACKAGES …) from env at prepare.
// The app's own RAILPACK_* vars come first. The build and start command settings win over them.
function railpackConfig(input: {
  build: BuildSettings;
  env: Record<string, string>;
}) {
  const config: Record<string, string> = Object.fromEntries(
    Object.entries(input.env).filter(([key]) => key.startsWith("RAILPACK_")),
  );
  if (input.build.buildCommand)
    config.RAILPACK_BUILD_CMD = input.build.buildCommand;
  if (input.build.startCommand)
    config.RAILPACK_START_CMD = input.build.startCommand;
  return config;
}

export async function buildImage(
  ctx: Pick<HostContext, "run" | "files" | "resources">,
  input: {
    dir: string;
    workDir: string;
    build: BuildSettings;
    tag: string;
    env: Record<string, string>;
    onLine: (line: string) => void;
  },
): Promise<BuildKind> {
  const context = repoPath(input.dir, input.build.rootDirectory);
  const kind = await chooseBuild(ctx, context, input.build);
  await ensureBuilder(ctx);
  const railpackEnv = kind === "railpack" ? railpackConfig(input) : {};
  // Railpack lists every --env name as a build secret, so the build must offer each one.
  const secrets = buildSecrets({ ...railpackEnv, ...input.env });
  const common = [
    "buildx",
    "build",
    "--builder",
    BUILDER_NAME,
    "--load",
    "--progress",
    "plain",
    "--tag",
    input.tag,
    ...secrets.args,
  ];
  const options = {
    env: secrets.env,
    timeoutMs: BUILD_TIMEOUT_MS,
    onLine: input.onLine,
    redact: Object.values(input.env),
  };
  if (kind === "dockerfile") {
    await runChecked(
      ctx.run,
      "docker",
      [
        ...common,
        "--file",
        repoPath(context, input.build.dockerfilePath),
        context,
      ],
      options,
    );
    return kind;
  }

  const planPath = `${input.workDir}/railpack-plan.json`;
  const prepareArgs = [
    "prepare",
    context,
    "--plan-out",
    planPath,
    "--info-out",
    `${input.workDir}/railpack-info.json`,
  ];
  for (const [key, value] of Object.entries(railpackEnv)) {
    prepareArgs.push("--env", `${key}=${value}`);
  }
  await runChecked(ctx.run, "railpack", prepareArgs, {
    timeoutMs: 5 * 60_000,
    onLine: input.onLine,
    redact: Object.values(input.env),
  });
  // Railpack stores secret names, never values, in the plan. The frontend mounts them as env vars.
  const planText = await ctx.files.read(planPath);
  if (planText === null) throw new Error("Railpack wrote no build plan.");
  const plan = JSON.parse(planText) as Record<string, unknown>;
  const named = Array.isArray(plan.secrets) ? (plan.secrets as string[]) : [];
  plan.secrets = [...new Set([...named, ...Object.keys(input.env)])].sort();
  await ctx.files.write(planPath, JSON.stringify(plan), 0o600);
  await runChecked(
    ctx.run,
    "docker",
    [
      ...common,
      "--build-arg",
      `BUILDKIT_SYNTAX=${RAILPACK_FRONTEND}`,
      "--build-arg",
      `secrets-hash=${secretsHash(input.env)}`,
      "--file",
      planPath,
      context,
    ],
    options,
  );
  return kind;
}
