// Dokkr was called Orbit. Servers set up before the rename carry the old names on disk, in
// systemd and in Docker. This file moves them to the new names once, and it is the only agent
// code that may name the old ones. Every step checks what is there first, so a step that
// stopped half way runs again at the next start.
import type { AppRuntime } from "~/features/apps/host-protocol";
import {
  CONTAINER_PATHS,
  HOST_PATHS,
  parseNetworkSubnets,
  POSTGRES_CONTAINER,
  postgresImage,
  renderSharedPgHba,
} from "~/features/app-databases/engine/shared-postgres";
import { hostSystemFiles } from "~/features/apps/engine/host-cloud-init";
import { DOCKER_NETWORK } from "~/features/apps/engine/host-runtime";
import {
  AGENT_BINARY_PATH,
  AGENT_CONFIG_PATH,
} from "~/features/databases/engines/postgres/cloud-init";

import type { HostContext, HostRuntime } from "./host-context";
import { runChecked } from "../run-process";
import { syncAddresses } from "./app-lifecycle";
import { containerAddress, dataVolumeName } from "./containers";
import { readHostState, writeHostState } from "./host-state";
import { waitUntilReady, writeOwned } from "./postgres/postgres-exec";
import { recipeHash, specifiedRunArgs } from "./postgres/postgres-instance";

export const RENAME_MIGRATION = "rename-to-dokkr";

const OLD = {
  configDir: "/etc/orbit",
  dataDir: "/var/lib/orbit-agent",
  binary: "/usr/local/bin/orbit-agent",
  agentUnit: "orbit-agent.service",
  guardUnit: "orbit-metadata-guard.service",
  network: "orbit",
  postgres: "orbit-postgres",
  postgresRestore: "orbit-postgres-restore",
  postgresRoot: "/var/lib/orbit/postgres",
  postgresParent: "/var/lib/orbit",
  containerConf: "/etc/orbit-postgres",
  containerTransfer: "/var/lib/orbit-transfer",
  imageRepository: "orbit/",
  volumePrefix: "orbit-data-",
  builders: ["orbit-builder", "orbit-builder-v2", "orbit-builder-v3"],
  swapSysctl: "/etc/sysctl.d/90-orbit-swap.conf",
  setupLog: "/var/log/orbit-setup.log",
};

// hostSystemFiles() holds the new version of each.
const OLD_SYSTEM_FILES = [
  "/etc/ssh/sshd_config.d/10-orbit.conf",
  "/etc/fail2ban/jail.d/orbit.local",
  "/etc/systemd/journald.conf.d/orbit.conf",
  "/etc/systemd/system/caddy.service.d/orbit.conf",
  "/etc/systemd/system/orbit-agent.service",
  "/etc/systemd/system/orbit-metadata-guard.service",
  "/etc/apt/apt.conf.d/52orbit-unattended-upgrades",
  "/etc/needrestart/conf.d/90-orbit.conf",
  "/usr/local/sbin/orbit-setup",
];

const NEW = {
  configDir: AGENT_CONFIG_PATH.slice(0, AGENT_CONFIG_PATH.lastIndexOf("/")),
  dataDir: "/var/lib/dokkr-agent",
  agentUnit: "dokkr-agent.service",
  guardUnit: "dokkr-metadata-guard.service",
  swapSysctl: "/etc/sysctl.d/90-dokkr-swap.conf",
  setupLog: "/var/log/dokkr-setup.log",
};

const POSTGRES_STOP_SECONDS = 60;
const POSTGRES_READY_MS = 5 * 60 * 1000;

type FilesCtx = Pick<HostContext, "run" | "files" | "log">;

async function exists(ctx: Pick<HostContext, "run">, path: string) {
  return (await ctx.run("test", ["-e", path])).code === 0;
}

// Moves a directory. When both exist, files already at the new path win.
async function moveDirectory(ctx: FilesCtx, from: string, to: string) {
  if (!(await exists(ctx, from))) return;
  if (await exists(ctx, to)) {
    await runChecked(ctx.run, "cp", ["-a", "-n", `${from}/.`, `${to}/`]);
    await runChecked(ctx.run, "rm", ["-rf", from]);
  } else {
    await runChecked(ctx.run, "mv", [from, to]);
  }
  ctx.log(`Moved ${from} to ${to}`);
}

export async function hasOldHostFiles(ctx: Pick<HostContext, "run">) {
  for (const path of [
    OLD.configDir,
    OLD.dataDir,
    OLD.binary,
    OLD.swapSysctl,
    ...OLD_SYSTEM_FILES,
  ]) {
    if (await exists(ctx, path)) return true;
  }
  return false;
}

// Runs before the agent reads its config. The old unit starts the new one and stops itself,
// so for a moment both processes live, but the old one only waits to be stopped.
export async function migrateHostFiles(
  ctx: FilesCtx,
  execPath: string,
): Promise<"continue" | "handed-over"> {
  const runningOld = execPath === OLD.binary;
  if (!(await hasOldHostFiles(ctx))) return "continue";
  ctx.log("Moving the host from the old Orbit names to Dokkr");
  await moveDirectory(ctx, OLD.configDir, NEW.configDir);
  await moveDirectory(ctx, OLD.dataDir, NEW.dataDir);
  if (runningOld && !(await exists(ctx, AGENT_BINARY_PATH))) {
    await runChecked(ctx.run, "install", [
      "-m",
      "0755",
      OLD.binary,
      AGENT_BINARY_PATH,
    ]);
  }
  for (const file of hostSystemFiles()) {
    if (await exists(ctx, file.path)) continue;
    await runChecked(ctx.run, "install", [
      "-d",
      file.path.slice(0, file.path.lastIndexOf("/")),
    ]);
    await ctx.files.write(
      file.path,
      file.content,
      Number.parseInt(file.permissions, 8),
    );
  }
  if (
    (await exists(ctx, OLD.swapSysctl)) &&
    !(await exists(ctx, NEW.swapSysctl))
  ) {
    await runChecked(ctx.run, "mv", [OLD.swapSysctl, NEW.swapSysctl]);
  }
  if ((await exists(ctx, OLD.setupLog)) && !(await exists(ctx, NEW.setupLog))) {
    await runChecked(ctx.run, "mv", [OLD.setupLog, NEW.setupLog]);
  }
  await runChecked(ctx.run, "systemctl", ["daemon-reload"]);
  // The guard's iptables rules stay in place. The new unit only has to come up after a reboot.
  await runChecked(ctx.run, "systemctl", [
    "enable",
    NEW.agentUnit,
    NEW.guardUnit,
  ]);
  await ctx.run("systemctl", ["disable", OLD.agentUnit, OLD.guardUnit]);
  for (const path of [...OLD_SYSTEM_FILES, OLD.swapSysctl]) {
    await runChecked(ctx.run, "rm", ["-f", path]);
  }
  await runChecked(ctx.run, "systemctl", ["daemon-reload"]);
  if (runningOld) {
    ctx.log(`Handing over from ${OLD.agentUnit} to ${NEW.agentUnit}`);
    await runChecked(ctx.run, "systemctl", ["start", NEW.agentUnit]);
    await ctx.run("systemctl", ["stop", "--no-block", OLD.agentUnit]);
    return "handed-over";
  }
  await runChecked(ctx.run, "rm", ["-f", OLD.binary]);
  ctx.log("The host files use the Dokkr names");
  return "continue";
}

async function dockerExists(
  ctx: Pick<HostContext, "run">,
  kind: "network" | "volume" | "container",
  name: string,
) {
  const result = await ctx.run("docker", [
    kind,
    "inspect",
    name,
    "--format",
    "{{.Name}}",
  ]);
  return result.code === 0;
}

async function containersOn(ctx: Pick<HostContext, "run">, network: string) {
  const result = await ctx.run("docker", [
    "network",
    "inspect",
    network,
    "--format",
    "{{range .Containers}}{{.Name}}\n{{end}}",
  ]);
  if (result.code !== 0) return [];
  return result.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

async function networksOf(ctx: Pick<HostContext, "run">, container: string) {
  const result = await ctx.run("docker", [
    "inspect",
    "--format",
    "{{range $name, $net := .NetworkSettings.Networks}}{{$name}}\n{{end}}",
    container,
  ]);
  return result.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

// Gives the images their new names. Containers run images by ID, so the old tag can go.
async function renameImages(runtime: HostRuntime) {
  const { ctx } = runtime;
  const listed = await runChecked(ctx.run, "docker", [
    "image",
    "ls",
    "--filter",
    `reference=${OLD.imageRepository}*`,
    "--format",
    "{{.Repository}}:{{.Tag}}",
  ]);
  const renamed = new Map<string, string>();
  for (const image of listed.stdout.split("\n").map((line) => line.trim())) {
    if (!image || image.endsWith(":<none>")) continue;
    const target = `dokkr/${image.slice(OLD.imageRepository.length)}`;
    const postgres = /^orbit\/postgres:(\d{2})$/.exec(image);
    if (postgres?.[1]) {
      // A label cannot change on an image, so a one-line build adds the new recipe label.
      // The recipe is the same, so the next ensure finds the image current and builds nothing.
      await runChecked(
        ctx.run,
        "docker",
        [
          "build",
          "--tag",
          postgresImage(postgres[1]),
          "--label",
          `dokkr.recipe=${recipeHash(postgres[1])}`,
          "-",
        ],
        { input: `FROM ${image}\n` },
      );
    } else {
      await runChecked(ctx.run, "docker", ["tag", image, target]);
    }
    renamed.set(image, target);
  }
  if (renamed.size === 0) return;
  await runtime.lock(async () => {
    const state = await readHostState(ctx);
    const apps = Object.fromEntries(
      Object.entries(state.apps).map(([slug, live]) => [
        slug,
        { ...live, image: renamed.get(live.image) ?? live.image },
      ]),
    );
    const startCommands = Object.fromEntries(
      Object.entries(state.startCommands).map(([image, command]) => [
        renamed.get(image) ?? image,
        command,
      ]),
    );
    await writeHostState(ctx, { ...state, apps, startCommands });
  });
  for (const image of renamed.keys()) {
    await ctx.run("docker", ["image", "rm", image]);
  }
  ctx.log(`Renamed ${renamed.size} images to dokkr/`);
}

function replaceOldPaths(text: string) {
  return text
    .replaceAll(OLD.containerConf, CONTAINER_PATHS.conf)
    .replaceAll(OLD.containerTransfer, CONTAINER_PATHS.transfer);
}

// Postgres stops for the move, a few seconds. On any failure the data goes back and the old
// container starts again. Apps whose env still says the old host reach it by an alias until
// their next deploy gives them the new env.
async function movePostgres(
  runtime: HostRuntime,
): Promise<"moved" | "absent" | "blocked" | "failed"> {
  const { ctx } = runtime;
  if (!(await dockerExists(ctx, "container", OLD.postgres))) {
    if (
      (await exists(ctx, OLD.postgresRoot)) &&
      !(await exists(ctx, HOST_PATHS.root))
    ) {
      await runChecked(ctx.run, "install", [
        "-d",
        "-m",
        "0700",
        HOST_PATHS.root.slice(0, HOST_PATHS.root.lastIndexOf("/")),
      ]);
      await runChecked(ctx.run, "mv", [OLD.postgresRoot, HOST_PATHS.root]);
    }
    await ctx.run("rmdir", [OLD.postgresParent]);
    return "absent";
  }
  if (await dockerExists(ctx, "container", OLD.postgresRestore)) {
    ctx.log(
      `${OLD.postgresRestore} holds a restored copy. Drop it (docker rm -f ${OLD.postgresRestore}), then restart ${NEW.agentUnit} to finish the move.`,
    );
    return "blocked";
  }
  const inspected = await runChecked(ctx.run, "docker", [
    "inspect",
    "--format",
    "{{.HostConfig.Memory}}|{{.Config.Image}}",
    OLD.postgres,
  ]);
  const [memoryBytes = "0", image = ""] = inspected.stdout.trim().split("|");
  const version = /:(\d{2})$/.exec(image)?.[1];
  const memoryMb = Math.round(Number(memoryBytes) / 2 ** 20);
  if (!version || memoryMb <= 0) {
    ctx.log(
      `Cannot read the version or memory of ${OLD.postgres}. It keeps running.`,
    );
    return "failed";
  }
  const network = await runChecked(ctx.run, "docker", [
    "network",
    "inspect",
    DOCKER_NETWORK,
    "--format",
    "{{json .IPAM.Config}}",
  ]);
  const subnets = parseNetworkSubnets(network.stdout);
  const confFiles = ["postgresql.conf", "pg_hba.conf"];
  const pgbackrestFile = "pgbackrest.conf";
  const original = new Map<string, string>();
  for (const name of confFiles) {
    original.set(
      `conf/${name}`,
      (await ctx.files.read(`${OLD.postgresRoot}/conf/${name}`)) ?? "",
    );
  }
  const pgbackrest = await ctx.files.read(
    `${OLD.postgresRoot}/pgbackrest/${pgbackrestFile}`,
  );

  ctx.log(
    `Stopping ${OLD.postgres} to move its data to ${HOST_PATHS.root}. Apps lose the database for a few seconds.`,
  );
  await ctx.run(
    "docker",
    ["stop", "--time", String(POSTGRES_STOP_SECONDS), OLD.postgres],
    {
      timeoutMs: (POSTGRES_STOP_SECONDS + 60) * 1000,
    },
  );
  try {
    await runChecked(ctx.run, "install", [
      "-d",
      "-m",
      "0700",
      HOST_PATHS.root.slice(0, HOST_PATHS.root.lastIndexOf("/")),
    ]);
    await runChecked(ctx.run, "mv", [OLD.postgresRoot, HOST_PATHS.root]);
    await writeOwned(
      ctx,
      `${HOST_PATHS.conf}/postgresql.conf`,
      replaceOldPaths(original.get("conf/postgresql.conf") ?? ""),
    );
    await writeOwned(
      ctx,
      `${HOST_PATHS.conf}/pg_hba.conf`,
      renderSharedPgHba(subnets),
    );
    if (pgbackrest !== null) {
      await writeOwned(
        ctx,
        `${HOST_PATHS.pgbackrest}/${pgbackrestFile}`,
        replaceOldPaths(pgbackrest),
      );
    }
    const { args } = specifiedRunArgs({
      version,
      image: postgresImage(version),
      memoryMb,
    });
    // The alias is not part of the spec, so the next ensure keeps this container.
    const at = args.indexOf("--network") + 2;
    const withAlias = [
      ...args.slice(0, at),
      "--network-alias",
      OLD.postgres,
      ...args.slice(at),
    ];
    await runChecked(ctx.run, "docker", withAlias, {
      timeoutMs: POSTGRES_READY_MS,
    });
    await waitUntilReady(ctx, POSTGRES_CONTAINER, POSTGRES_READY_MS);
  } catch (error) {
    ctx.log(
      `Moving Postgres failed: ${error instanceof Error ? error.message : "error"}. Moving it back.`,
    );
    await ctx.run("docker", ["rm", "--force", POSTGRES_CONTAINER]);
    if (
      (await exists(ctx, HOST_PATHS.root)) &&
      !(await exists(ctx, OLD.postgresRoot))
    ) {
      await ctx.run("mv", [HOST_PATHS.root, OLD.postgresRoot]);
    }
    for (const name of confFiles) {
      await writeOwned(
        ctx,
        `${OLD.postgresRoot}/conf/${name}`,
        original.get(`conf/${name}`) ?? "",
      );
    }
    if (pgbackrest !== null) {
      await writeOwned(
        ctx,
        `${OLD.postgresRoot}/pgbackrest/${pgbackrestFile}`,
        pgbackrest,
      );
    }
    await ctx.run("docker", ["start", OLD.postgres]);
    await waitUntilReady(ctx, OLD.postgres, POSTGRES_READY_MS).catch(
      () => undefined,
    );
    return "failed";
  }
  await ctx.run("docker", ["rm", OLD.postgres]);
  await ctx.run("rmdir", [OLD.postgresParent]);
  ctx.log(`${POSTGRES_CONTAINER} runs from ${HOST_PATHS.root}`);
  return "moved";
}

async function removeOldNetworkIfEmpty(ctx: Pick<HostContext, "run" | "log">) {
  if (!(await dockerExists(ctx, "network", OLD.network))) return;
  if ((await containersOn(ctx, OLD.network)).length > 0) return;
  const removed = await ctx.run("docker", ["network", "rm", OLD.network]);
  if (removed.code === 0) ctx.log(`Removed the ${OLD.network} network`);
}

// Runs at every start before the poll loop. True once the host has nothing left that the new
// code would miss. Until then the agent reports the old host protocol, and Dokkr holds back
// its commands.
export async function migrateHostDocker(runtime: HostRuntime) {
  const { ctx } = runtime;
  const state = await readHostState(ctx);
  if (state.migrations?.includes(RENAME_MIGRATION)) {
    await removeOldNetworkIfEmpty(ctx);
    return true;
  }
  if (!(await dockerExists(ctx, "network", DOCKER_NETWORK))) {
    await runChecked(ctx.run, "docker", [
      "network",
      "create",
      "--driver",
      "bridge",
      DOCKER_NETWORK,
    ]);
    ctx.log(`Created the ${DOCKER_NETWORK} network`);
  }
  // App containers join the new network live. Caddy follows their new addresses with the
  // next heartbeat. Their next deploy starts them on the new network only.
  for (const name of await containersOn(ctx, OLD.network)) {
    if (name === OLD.postgres) continue;
    if ((await networksOf(ctx, name)).includes(DOCKER_NETWORK)) continue;
    await runChecked(ctx.run, "docker", [
      "network",
      "connect",
      DOCKER_NETWORK,
      name,
    ]);
    ctx.log(`Connected ${name} to the ${DOCKER_NETWORK} network`);
  }
  await renameImages(runtime);
  const postgres = await movePostgres(runtime);
  if (postgres === "blocked" || postgres === "failed") return false;
  for (const builder of OLD.builders) {
    await ctx.run("docker", ["buildx", "rm", "--force", builder]);
  }
  await runtime.lock(async () => {
    const latest = await readHostState(ctx);
    await writeHostState(ctx, {
      ...latest,
      migrations: [...(latest.migrations ?? []), RENAME_MIGRATION],
    });
  });
  await removeOldNetworkIfEmpty(ctx);
  ctx.log("The host uses the Dokkr names");
  return true;
}

// Called after each deploy: the old network goes once its last app moved off it.
export async function finishOldNetwork(ctx: Pick<HostContext, "run" | "log">) {
  await removeOldNetworkIfEmpty(ctx);
}

async function volumeMountpoint(ctx: Pick<HostContext, "run">, volume: string) {
  const result = await runChecked(ctx.run, "docker", [
    "volume",
    "inspect",
    "--format",
    "{{.Mountpoint}}",
    volume,
  ]);
  return result.stdout.trim();
}

export async function hasOldDataVolume(
  ctx: Pick<HostContext, "run">,
  slug: string,
) {
  return (
    (await dockerExists(ctx, "volume", `${OLD.volumePrefix}${slug}`)) &&
    !(await dockerExists(ctx, "volume", dataVolumeName(slug)))
  );
}

// The deploy that first runs an app on this host after the rename copies its data volume.
// The app stops for the copy. On failure the old container starts again on the old volume,
// which stays until the app is healthy on the new one.
export async function withDataVolumeMove<T>(
  runtime: HostRuntime,
  input: { app: AppRuntime; say: (text: string) => void },
  deploy: () => Promise<T>,
): Promise<T> {
  const { ctx } = runtime;
  const { app, say } = input;
  if (!app.dataPath || !(await hasOldDataVolume(ctx, app.slug)))
    return deploy();
  const from = `${OLD.volumePrefix}${app.slug}`;
  const to = dataVolumeName(app.slug);
  const previous = (await readHostState(ctx)).apps[app.slug]?.container ?? null;
  const report = (text: string) => {
    say(text);
    ctx.log(`${app.slug}: ${text}`);
  };
  const restart = async () => {
    await ctx.run("docker", ["volume", "rm", "--force", to]);
    if (!previous) return;
    report(`Starting ${previous} again on ${from}`);
    await ctx.run("docker", ["start", previous]);
    // The heartbeat repairs the address too. This only makes it sooner, and must not hide
    // the error that stopped the deploy.
    try {
      const address = await containerAddress(ctx, previous);
      if (address) await syncAddresses(runtime, { [app.slug]: address });
    } catch (error) {
      ctx.log(
        `${app.slug}: could not read the address of ${previous}: ${error instanceof Error ? error.message : "error"}`,
      );
    }
  };
  report(
    `Moving the app's files from volume ${from} to ${to}. The app stops for the copy.`,
  );
  if (previous) await ctx.run("docker", ["stop", "--time", "30", previous]);
  try {
    await runChecked(ctx.run, "docker", ["volume", "create", to]);
    await runChecked(ctx.run, "cp", [
      "-a",
      `${await volumeMountpoint(ctx, from)}/.`,
      `${await volumeMountpoint(ctx, to)}/`,
    ]);
  } catch (error) {
    await restart();
    throw error;
  }
  let result: T;
  try {
    result = await deploy();
  } catch (error) {
    await restart();
    throw error;
  }
  report(`The app runs on ${to}. Removing ${from}.`);
  const removed = await ctx.run("docker", ["volume", "rm", from]);
  if (removed.code !== 0)
    report(`Could not remove ${from}: ${removed.stderr.trim()}`);
  return result;
}
