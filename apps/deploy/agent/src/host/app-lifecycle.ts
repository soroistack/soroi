import type { Route } from "~/features/apps/host-protocol";
import {
  BUILDER_NAME,
  imageRepository,
  KEEP_IMAGES_PER_APP,
} from "~/features/apps/engine/host-runtime";

import type { HostRuntime } from "./host-context";
import type { HostState } from "./host-state";
import { runChecked } from "../run-process";
import { removeAppNetwork } from "./app-network";
import { applyCaddyConfig, checkRoutes } from "./caddy";
import { appContainers, containerAddress } from "./containers";
import { readDiskPercent } from "./disk-space";
import { readHostState, writeHostState } from "./host-state";

// The age filter never removes cache younger than 72 h, so a day of big builds could fill
// the disk. The size cap then drops the least recently used cache.
export const BUILD_CACHE_MAX_SPACE = "2gb";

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

interface ListedImage {
  repository: string;
  image: string;
  created: number;
}

// Per app: every image a container uses (the live one, a stopped app's), then the newest other
// images until `keep` are left. With keep 2 that is the live image and one earlier version for
// a rollback. A rollback to the earlier version makes it live, and the newer one stays.
export function imagesToRemove(
  images: ListedImage[],
  used: Set<string>,
  keep: number,
) {
  const byRepository = new Map<string, ListedImage[]>();
  for (const image of images) {
    const list = byRepository.get(image.repository) ?? [];
    list.push(image);
    byRepository.set(image.repository, list);
  }
  const remove: string[] = [];
  for (const list of byRepository.values()) {
    const kept = list.filter(({ image }) => used.has(image)).length;
    const others = list
      .filter(({ image }) => !used.has(image))
      .sort((a, b) => b.created - a.created);
    for (const { image } of others.slice(Math.max(0, keep - kept))) {
      remove.push(image);
    }
  }
  return remove;
}

// `trim` keeps the build cache under BUILD_CACHE_MAX_SPACE. `all` empties it, for a disk that
// is too full to build: the next build is slower but fits.
export async function pruneImages(
  runtime: HostRuntime,
  keep: number,
  options: { cache?: "trim" | "all" } = {},
) {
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
  const images: ListedImage[] = [];
  for (const line of listed.stdout.split("\n")) {
    const [repository, tag, created] = line.split("\t");
    if (!repository || !tag || tag === "<none>" || created === undefined)
      continue;
    images.push({
      repository,
      image: `${repository}:${tag}`,
      created: parseDockerTime(created),
    });
  }
  // One image at a time: an image Docker refuses must not stop the rest or the cache prune.
  const remove: string[] = [];
  for (const image of imagesToRemove(images, used, keep)) {
    const result = await ctx.run("docker", ["image", "rm", image]);
    if (result.code === 0) remove.push(image);
    else
      ctx.log(
        `Could not remove ${image}: ${result.stderr.trim().slice(0, 200)}`,
      );
  }
  if (remove.length > 0) {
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
  // --all includes the frontend and source records, so the cap holds for every kind of cache.
  const prune = [
    "buildx",
    "prune",
    "--builder",
    BUILDER_NAME,
    "--all",
    "--force",
  ];
  if (options.cache === "all") {
    await ctx.run("docker", prune);
  } else {
    await ctx.run("docker", [...prune, "--filter", "until=72h"]);
    await ctx.run("docker", [
      ...prune,
      "--max-used-space",
      BUILD_CACHE_MAX_SPACE,
    ]);
  }
  return remove;
}

// Builds need room for the new image, its export and new cache: about 9 GB for a big app.
// Above this percent a deploy frees space before it builds or pulls.
export const BUILD_CLEANUP_DISK_PERCENT = 80;

// Runs in the build lane before a build or pull, so no other deploy or rollback runs meanwhile.
// It keeps what pruneImages keeps: the live image and one earlier version of every app.
export async function freeDiskForBuild(
  runtime: HostRuntime,
  say: (text: string) => void,
) {
  const { ctx } = runtime;
  const before = await readDiskPercent(ctx).catch(() => null);
  if (before === null || before < BUILD_CLEANUP_DISK_PERCENT) return;
  say(
    `The disk is ${Math.round(before)}% full. Removing old images and the build cache first.`,
  );
  const removed = await pruneImages(runtime, KEEP_IMAGES_PER_APP, {
    cache: "all",
  });
  const after = await readDiskPercent(ctx).catch(() => null);
  say(
    `Removed ${removed.length} old ${removed.length === 1 ? "image" : "images"}.` +
      (after === null ? "" : ` The disk is ${Math.round(after)}% full now.`),
  );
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
