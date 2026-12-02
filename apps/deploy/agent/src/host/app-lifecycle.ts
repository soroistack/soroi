import type { Route } from "~/features/apps/host-protocol";
import {
  BUILDER_NAME,
  imageRepository,
} from "~/features/apps/engine/host-runtime";

import type { HostRuntime } from "./host-context";
import type { HostState } from "./host-state";
import { runChecked } from "../run-process";
import { removeAppNetwork } from "./app-network";
import { applyCaddyConfig, checkRoutes } from "./caddy";
import { appContainers, containerAddress } from "./containers";
import { readHostState, writeHostState } from "./host-state";

// The age filter never removes cache younger than 72 h, so a day of big builds could fill
// the disk. The size cap then drops the least recently used cache.
export const BUILD_CACHE_MAX_SPACE = "3gb";

// Changes the state under the lock and loads Caddy before saving, so the saved state always
// matches the config Caddy runs.
async function changeState(
  runtime: HostRuntime,
  change: (state: HostState) => Promise<HostState> | HostState,
) {
  return runtime.lock(async () => {
    const state = await readHostState(runtime.ctx);
    const next = await change(state);
    await applyCaddyConfig(runtime.ctx, next);
    await writeHostState(runtime.ctx, next);
    return next;
  });
}

function liveContainer(state: HostState, slug: string) {
  const live = state.apps[slug];
  if (!live) throw new Error(`${slug} is not deployed on this server.`);
  return live;
}

// The agent runs this at start, so a local site is served before any app deploys.
export async function reloadCaddy(runtime: HostRuntime) {
  await changeState(runtime, (state) => state);
}

export async function applyRoutes(runtime: HostRuntime, routes: Route[]) {
  checkRoutes(routes);
  await changeState(runtime, (state) => ({ ...state, routes }));
}

export async function restartApp(runtime: HostRuntime, slug: string) {
  const { ctx } = runtime;
  const live = liveContainer(await readHostState(ctx), slug);
  runtime.logs?.expectStop(live.container, "Restarted from Soroi Deploy.");
  await runChecked(
    ctx.run,
    "docker",
    ["restart", "--time", "30", live.container],
    {
      timeoutMs: 120_000,
    },
  );
  // A restarted container can come back with another address.
  const address = await containerAddress(ctx, live.container);
  await changeState(runtime, (state) => {
    const current = state.apps[slug];
    if (!current || current.container !== live.container) return state;
    return {
      ...state,
      apps: { ...state.apps, [slug]: { ...current, address } },
    };
  });
}

export async function stopApp(runtime: HostRuntime, slug: string) {
  const { ctx } = runtime;
  const live = liveContainer(await readHostState(ctx), slug);
  // Caddy answers 503 first, so no request reaches a container that is going away.
  await changeState(runtime, (state) => {
    const current = state.apps[slug];
    if (!current) return state;
    return {
      ...state,
      apps: { ...state.apps, [slug]: { ...current, address: null } },
    };
  });
  // A stopped container stays down: the restart policy is unless-stopped.
  runtime.logs?.expectStop(live.container, "Stopped from Soroi Deploy.");
  await runChecked(
    ctx.run,
    "docker",
    ["stop", "--time", "30", live.container],
    {
      timeoutMs: 120_000,
    },
  );
  await runtime.logs?.drain(live.container);
}

async function appImages(runtime: HostRuntime, slug: string) {
  const result = await runChecked(runtime.ctx.run, "docker", [
    "image",
    "ls",
    "--filter",
    `reference=${imageRepository(slug)}`,
    "--format",
    "{{.Repository}}:{{.Tag}}",
  ]);
  return result.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.endsWith(":<none>"));
}

// Removes the app's routes first, then its containers, network and images.
export async function removeApp(runtime: HostRuntime, slug: string) {
  const { ctx } = runtime;
  await changeState(runtime, (state) => {
    const apps = { ...state.apps };
    delete apps[slug];
    const prefix = `${imageRepository(slug)}:`;
    const startCommands = Object.fromEntries(
      Object.entries(state.startCommands).filter(
        ([image]) => !image.startsWith(prefix),
      ),
    );
    return {
      routes: state.routes.filter((route) => route.appSlug !== slug),
      apps,
      startCommands,
    };
  });
  for (const name of await appContainers(ctx, slug)) {
    await runChecked(ctx.run, "docker", ["rm", "--force", name]);
  }
  await removeAppNetwork(ctx, slug);
  const images = await appImages(runtime, slug);
  if (images.length > 0) {
    await runChecked(ctx.run, "docker", ["image", "rm", "--force", ...images]);
  }
}

// "2026-10-29 12:00:00 +0000 UTC" from `docker image ls`.
export function parseDockerTime(text: string) {
  const match =
    /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})/.exec(
      text.trim(),
    );
  if (!match) return 0;
  const [, date, time, hours, minutes] = match;
  return Date.parse(`${date}T${time}${hours}:${minutes}`) || 0;
}

// Keeps the newest `keep` images of every app, and every image a container still uses.
export async function pruneImages(runtime: HostRuntime, keep: number) {
  const { ctx } = runtime;
  const listed = await runChecked(ctx.run, "docker", [
    "image",
    "ls",
    "--filter",
    "reference=dokkr/*",
    "--format",
    "{{.Repository}}\t{{.Tag}}\t{{.CreatedAt}}",
  ]);
  const used = new Set(
    (
      await runChecked(ctx.run, "docker", [
        "ps",
        "--all",
        "--format",
        "{{.Image}}",
      ])
    ).stdout
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
  );
  const byRepository = new Map<string, { image: string; created: number }[]>();
  for (const line of listed.stdout.split("\n")) {
    const [repository, tag, created] = line.split("\t");
    if (!repository || !tag || tag === "<none>" || created === undefined)
      continue;
    const images = byRepository.get(repository) ?? [];
    images.push({
      image: `${repository}:${tag}`,
      created: parseDockerTime(created),
    });
    byRepository.set(repository, images);
  }
  const remove: string[] = [];
  for (const images of byRepository.values()) {
    images.sort((a, b) => b.created - a.created);
    for (const { image } of images.slice(keep)) {
      if (!used.has(image)) remove.push(image);
    }
  }
  if (remove.length > 0) {
    await runChecked(ctx.run, "docker", ["image", "rm", ...remove]);
    await runtime.lock(async () => {
      const state = await readHostState(ctx);
      const startCommands = Object.fromEntries(
        Object.entries(state.startCommands).filter(
          ([image]) => !remove.includes(image),
        ),
      );
      await writeHostState(ctx, { ...state, startCommands });
    });
  }
  await ctx.run("docker", ["image", "prune", "--force"]);
  await ctx.run("docker", [
    "buildx",
    "prune",
    "--builder",
    BUILDER_NAME,
    "--force",
    "--filter",
    "until=72h",
  ]);
  await ctx.run("docker", [
    "buildx",
    "prune",
    "--builder",
    BUILDER_NAME,
    "--force",
    "--max-used-space",
    BUILD_CACHE_MAX_SPACE,
  ]);
  return remove;
}

// Docker can give a container a new address when it restarts after a crash. The heartbeat
// compares the addresses and points Caddy at the new ones.
export async function syncAddresses(
  runtime: HostRuntime,
  current: Record<string, string | null>,
) {
  const state = await readHostState(runtime.ctx);
  const changed = Object.entries(state.apps).some(
    ([slug, live]) =>
      live.address !== null &&
      current[slug] !== undefined &&
      current[slug] !== null &&
      current[slug] !== live.address,
  );
  if (!changed) return false;
  await changeState(runtime, (latest) => {
    const apps = { ...latest.apps };
    for (const [slug, live] of Object.entries(apps)) {
      const address = current[slug];
      if (live.address !== null && address) apps[slug] = { ...live, address };
    }
    return { ...latest, apps };
  });
  return true;
}
