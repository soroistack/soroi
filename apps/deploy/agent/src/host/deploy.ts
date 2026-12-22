import type {
  AppRuntime,
  BuildKind,
  HostCommand,
  HostCommandOutput,
} from "~/features/apps/host-protocol";
import { containerName, imageTag } from "~/features/apps/engine/host-runtime";

import type { DeploymentLog } from "./deployment-log";
import type { HostRuntime } from "./host-context";
import type { Scrub } from "./scrub";
import { tail } from "../run-process";
import { freeDiskForBuild } from "./app-lifecycle";
import { ensureAppNetwork } from "./app-network";
import { buildImage } from "./build";
import { applyCaddyConfig } from "./caddy";
import {
  appContainers,
  containerAddress,
  runRelease,
  startContainer,
  stopAndRemove,
} from "./containers";
import { createDeploymentLog } from "./deployment-log";
import { cloneAtCommit } from "./git-source";
import { waitHealthy } from "./health-check";
import { readHostState, writeHostState } from "./host-state";
import { pullImage } from "./image-source";
import { linkPostgres } from "./postgres/postgres-network";
import { detectRuntimes } from "./runtime-versions";
import { createScrubber, secretValues } from "./scrub";

// In-flight requests on the old container finish within this time after Caddy switches.
export const DRAIN_MS = 10_000;

type Deploy = Extract<HostCommand, { type: "deployApp" }>;
type Rollback = Extract<HostCommand, { type: "rollbackApp" }>;

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

async function imageId(runtime: HostRuntime, image: string) {
  const result = await runtime.ctx.run("docker", [
    "image",
    "inspect",
    "--format",
    "{{.Id}}",
    image,
  ]);
  return result.code === 0 && result.stdout.trim()
    ? result.stdout.trim()
    : null;
}

// The app's own network, with the shared Postgres on it only when the app has a database.
// A command without the flag predates it, so Postgres stays reachable as before.
async function prepareNetwork(runtime: HostRuntime, app: AppRuntime) {
  const { ctx } = runtime;
  const network = await ensureAppNetwork(ctx, app.slug);
  if (network.created) ctx.log(`Created ${network.name}`);
  await linkPostgres(ctx, {
    network: network.name,
    wanted: app.sharedDatabase ?? true,
  });
  return network.name;
}

// Starts the image as the app's new container, checks its health, moves Caddy to it and
// retires the old container. On any failure before the switch the old container keeps
// serving. A failed check right after the switch moves Caddy back.
export async function startAndSwitch(
  runtime: HostRuntime,
  input: {
    deploymentId: string;
    app: AppRuntime;
    image: string;
    env: Record<string, string>;
    log: DeploymentLog;
    scrub: Scrub;
    network: string;
  },
) {
  const { ctx, lock } = runtime;
  const { app, log } = input;
  const name = containerName(app.slug, input.deploymentId);
  const say = (text: string) => log.line("deploy", text);

  const before = await readHostState(ctx);
  if (before.apps[app.slug]?.container === name) {
    say(`${name} is already live.`);
    return;
  }
  const startCommand = before.startCommands[input.image];
  // Docker publishes a port once per server, so the old version must stop before the new one
  // starts. Such an app is down until the new version is healthy.
  if (app.publicPorts.length > 0) {
    for (const other of await appContainers(ctx, app.slug)) {
      say(`Stopping ${other}: it holds the app's public ports.`);
      runtime.logs?.expectStop(other, "Stopped: a new version took over.");
      await stopAndRemove(ctx, other, () =>
        runtime.logs ? runtime.logs.drain(other) : Promise.resolve(),
      );
    }
  }
  say(`Starting ${name} (${app.memoryMb} MB, ${app.cpus} CPU)`);
  await startContainer(ctx, {
    name,
    image: input.image,
    app,
    deploymentId: input.deploymentId,
    env: input.env,
    command: startCommand ? ["sh", "-c", startCommand] : [],
    network: input.network,
  });

  const fail = async (reason: string): Promise<never> => {
    const logs = await ctx.run("docker", ["logs", "--tail", "50", name]);
    for (const line of tail(`${logs.stdout}\n${logs.stderr}`, 50).split("\n")) {
      if (line) say(line);
    }
    await ctx.run("docker", ["rm", "--force", name]);
    throw new Error(reason);
  };

  const address = await containerAddress(ctx, name);
  if (address === null)
    return fail(`${name} has no address on the app network.`);
  const url = `http://${address}:${app.port}${app.healthCheckPath}`;
  say(`Checking ${app.healthCheckPath} on port ${app.port}`);
  const healthy = await waitHealthy(ctx, {
    url,
    onAttempt: (status, attempt) => {
      if (attempt % 5 === 0) say(`Not healthy yet (${status ?? "no answer"})`);
    },
  });
  if (!healthy) {
    return fail(
      `The health check on ${app.healthCheckPath} failed. The previous version stays live.`,
    );
  }

  const previous = await lock(async () => {
    const state = await readHostState(ctx);
    const old = state.apps[app.slug] ?? null;
    const next = {
      ...state,
      apps: {
        ...state.apps,
        [app.slug]: { container: name, image: input.image, address },
      },
    };
    try {
      await applyCaddyConfig(ctx, next);
    } catch (error) {
      await ctx.run("docker", ["rm", "--force", name]);
      throw error;
    }
    await writeHostState(ctx, next);
    return old;
  });
  say("Traffic moved to the new version.");

  // Catches an app that answers once and then crashes.
  if (!(await waitHealthy(ctx, { url, attempts: 3 }))) {
    await lock(async () => {
      const state = await readHostState(ctx);
      const apps = { ...state.apps };
      if (previous) apps[app.slug] = previous;
      else delete apps[app.slug];
      const reverted = { ...state, apps };
      await applyCaddyConfig(ctx, reverted);
      await writeHostState(ctx, reverted);
    });
    say("The new version failed after the switch. Traffic moved back.");
    return fail("The new version failed its health check after the switch.");
  }

  await ctx.sleep(DRAIN_MS);
  if (previous && previous.container !== name) {
    say(`Stopping ${previous.container}`);
    runtime.logs?.expectStop(
      previous.container,
      "Stopped: a new version took over.",
    );
    await stopAndRemove(ctx, previous.container, () =>
      runtime.logs ? runtime.logs.drain(previous.container) : Promise.resolve(),
    );
  }
  for (const other of await appContainers(ctx, app.slug)) {
    if (other !== name) await ctx.run("docker", ["rm", "--force", other]);
  }
}

async function rememberStartCommand(
  runtime: HostRuntime,
  image: string,
  command: string | undefined,
) {
  await runtime.lock(async () => {
    const state = await readHostState(runtime.ctx);
    const startCommands = { ...state.startCommands };
    if (command) startCommands[image] = command;
    else delete startCommands[image];
    await writeHostState(runtime.ctx, { ...state, startCommands });
  });
}

// A failed deploy's image never went live, so nothing rolls back to it. Left behind, it
// would count as one of the newest images a prune keeps. Docker refuses to remove an image
// a container still uses, so a retried deploy that is already live keeps its image.
async function discardImage(runtime: HostRuntime, image: string) {
  const removed = await runtime.ctx.run("docker", ["image", "rm", image]);
  if (removed.code === 0) await rememberStartCommand(runtime, image, undefined);
}

// Wraps a deploy in its log stream. Every error message is scrubbed before it leaves.
async function withDeploymentLog<T>(
  runtime: HostRuntime,
  input: { deploymentId: string; scrub: Scrub },
  fn: (log: DeploymentLog) => Promise<T>,
) {
  const log = createDeploymentLog(runtime.ctx, input);
  try {
    return await fn(log);
  } catch (error) {
    const text = input.scrub(message(error)).slice(0, 2_000);
    log.line("deploy", `Failed: ${text}`);
    throw new Error(text);
  } finally {
    await log.flush();
  }
}

export async function deployApp(
  runtime: HostRuntime,
  command: Deploy,
): Promise<HostCommandOutput> {
  const { ctx } = runtime;
  const started = ctx.now().getTime();
  const { source, app } = command;
  const scrub = createScrubber(
    secretValues({
      env: command.env,
      tokens: [
        source.kind === "git" ? source.cloneToken : source.registryPassword,
      ],
    }),
  );
  const tag = imageTag(app.slug, command.deploymentId);
  let workDir: string | null = null;
  let tagMayExist = false;
  return withDeploymentLog(
    runtime,
    { deploymentId: command.deploymentId, scrub },
    async (log) => {
      try {
        let digest: string | null;
        let startCommand = command.build.startCommand;
        let buildKind: BuildKind = "image";
        let railpackInfoPath: string | null = null;
        if (source.kind === "git") {
          workDir = await ctx.makeTempDir();
          const dir = `${workDir}/src`;
          log.line("build", `Fetching commit ${source.commitSha.slice(0, 12)}`);
          await cloneAtCommit(ctx, {
            repoUrl: source.repoUrl,
            commitSha: source.commitSha,
            token: source.cloneToken,
            dir,
            onLine: log.stream("build"),
          });
          await freeDiskForBuild(runtime, log.stream("build"));
          tagMayExist = true;
          const kind = await buildImage(ctx, {
            dir,
            workDir,
            build: command.build,
            tag,
            env: command.env,
            onLine: log.stream("build"),
          });
          buildKind = kind;
          // Railpack bakes the start command into the image. buildImage writes its info file here.
          if (kind === "railpack") {
            startCommand = undefined;
            railpackInfoPath = `${workDir}/railpack-info.json`;
          }
          log.line("build", `Built ${tag} with ${kind}`);
          digest = await imageId(runtime, tag);
        } else {
          await freeDiskForBuild(runtime, log.stream("build"));
          tagMayExist = true;
          digest = await pullImage(ctx, {
            source,
            tag,
            onLine: log.stream("build"),
          });
        }
        await rememberStartCommand(runtime, tag, startCommand);
        // Dokkr compares these with the newest patch releases. A failed read only loses that check.
        const runtimes = await detectRuntimes(ctx, {
          image: tag,
          railpackInfoPath,
        }).catch(() => []);

        const network = await prepareNetwork(runtime, app);
        if (command.releaseCommand) {
          log.line("release", "Running the release command");
          await runRelease(ctx, {
            name: containerName(app.slug, command.deploymentId),
            image: tag,
            app,
            deploymentId: command.deploymentId,
            env: command.env,
            command: command.releaseCommand,
            network,
            onLine: log.stream("release"),
          }).catch((error: unknown) => {
            throw new Error(
              `${message(error)} The deploy stopped. The previous version stays live.`,
            );
          });
        }

        await startAndSwitch(runtime, {
          deploymentId: command.deploymentId,
          app,
          image: tag,
          env: command.env,
          log,
          scrub,
          network,
        });
        const durationMs = Math.max(0, ctx.now().getTime() - started);
        log.line("deploy", `Live in ${Math.round(durationMs / 1000)} s`);
        return {
          kind: "deploy" as const,
          image: tag,
          ...(digest ? { imageDigest: digest } : {}),
          durationMs,
          buildKind,
          runtimes,
        };
      } catch (error) {
        if (tagMayExist) {
          await discardImage(runtime, tag).catch(() => undefined);
        }
        throw error;
      } finally {
        if (workDir) await ctx.files.remove(workDir);
      }
    },
  );
}

export async function rollbackApp(
  runtime: HostRuntime,
  command: Rollback,
): Promise<HostCommandOutput> {
  const { ctx } = runtime;
  const started = ctx.now().getTime();
  const scrub = createScrubber(secretValues({ env: command.env }));
  return withDeploymentLog(
    runtime,
    { deploymentId: command.deploymentId, scrub },
    async (log) => {
      const digest = await imageId(runtime, command.image);
      if (digest === null) {
        throw new Error(`${command.image} is no longer on this server.`);
      }
      log.line("deploy", `Rolling back to ${command.image}`);
      await startAndSwitch(runtime, {
        deploymentId: command.deploymentId,
        app: command.app,
        image: command.image,
        env: command.env,
        log,
        scrub,
        network: await prepareNetwork(runtime, command.app),
      });
      return {
        kind: "deploy" as const,
        image: command.image,
        imageDigest: digest,
        durationMs: Math.max(0, ctx.now().getTime() - started),
      };
    },
  );
}
