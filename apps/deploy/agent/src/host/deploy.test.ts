import type { HostCommand } from "~/features/apps/host-protocol";
import { describe, expect, it } from "vitest";
import { renderSharedPgHba } from "~/features/app-databases/engine/shared-postgres";
import {
  CADDY_LAST_GOOD_PATH,
  HOST_STATE_PATH,
} from "~/features/apps/engine/host-runtime";
import { hostCommandSchema } from "~/features/apps/host-protocol";

import type { HostState } from "./host-state";
import type { HostCall } from "./host-test-context";
import { deployApp, rollbackApp } from "./deploy";
import { askpassAnswer } from "./git-source";
import { createHostTestContext } from "./host-test-context";

const DEPLOYMENT_ID = "6f2b7a3e-1111-4222-8333-444455556666";
const NEW = "web-6f2b7a3e";
const OLD = "web-0ld00000";
const TAG = `dokkr/web:${DEPLOYMENT_ID}`;
const SHA = "3f9a1c2b3f9a1c2b3f9a1c2b3f9a1c2b3f9a1c2b";
const TOKEN = "ghs_CloneToken0123456789abcdefABCDEF";
const REGISTRY_PASSWORD = "registry-password-0123456789";
const ENV = {
  DATABASE_URL: "postgres://app:Sup3rS3cretPw@db:5432/app",
  SESSION_SECRET: "s3ss10n-s3cret-value",
  NODE_ENV: "production",
};
const SRC = "/var/lib/dokkr-agent/builds/b-1/src";
const ENV_FILE = `/var/lib/dokkr-agent/env/${NEW}.env`;
const DF = "df -B1 --output=size,used,avail /";

const APP = {
  id: "0b6c8f4e-2222-4333-8444-555566667777",
  slug: "web",
  port: 3000,
  memoryMb: 512,
  cpus: 0.5,
  healthCheckPath: "/health",
};

const OLD_STATE: HostState = {
  routes: [{ domain: "web.example.com", appSlug: "web", port: 3000 }],
  apps: {
    web: { container: OLD, image: "dokkr/web:old", address: "172.18.0.3" },
  },
  startCommands: {},
};

function deployCommand(
  overrides: Record<string, unknown> = {},
): Extract<HostCommand, { type: "deployApp" }> {
  const command = hostCommandSchema.parse({
    type: "deployApp",
    deploymentId: DEPLOYMENT_ID,
    app: APP,
    source: {
      kind: "git",
      repoUrl: "https://github.com/acme/web.git",
      ref: "main",
      commitSha: SHA,
      cloneToken: TOKEN,
    },
    build: {},
    env: ENV,
    domains: ["web.example.com"],
    ...overrides,
  });
  if (command.type !== "deployApp") throw new Error("Not a deploy.");
  return command;
}

// A Docker host where every program succeeds. `fail` picks calls that exit 1.
function dockerHost(
  options: {
    fail?: (call: HostCall) => boolean;
    health?: (number | null)[];
    files?: Record<string, string>;
    // `docker inspect dokkr-postgres` output. Missing: the server has no shared Postgres.
    postgres?: string;
    // False: the app's network does not exist yet.
    network?: boolean;
    // `ip -json -4 route show` output. Null: the command fails.
    routes?: string | null;
    // Percent full that df reports, one per call. The last one repeats. Missing: df prints nothing.
    disk?: number[];
  } = {},
) {
  const disk = [...(options.disk ?? [])];
  return createHostTestContext({
    health: options.health,
    files: {
      [HOST_STATE_PATH]: JSON.stringify(OLD_STATE),
      [`${SRC}/Dockerfile`]: "FROM node:22\n",
      [CADDY_LAST_GOOD_PATH]: "{}",
      ...options.files,
    },
    respond: (call, emit) => {
      if (options.fail?.(call)) {
        return { code: 1, stderr: `failed near ${ENV.SESSION_SECRET}` };
      }
      const [first, second] = call.args;
      if (call.command === "df" && disk.length > 0) {
        const percent = (disk.length > 1 ? disk.shift() : disk[0]) ?? 0;
        const total = 100 * 10 ** 9;
        const used = percent * 10 ** 9;
        return {
          stdout: `1B-blocks Used Avail\n${total} ${used} ${total - used}\n`,
        };
      }
      if (call.command === "git" && call.args.includes("fetch")) {
        emit("remote: Enumerating objects: 42, done.");
      }
      if (
        call.command === "docker" &&
        first === "buildx" &&
        second === "build"
      ) {
        emit("#1 [internal] load build definition from Dockerfile");
        emit(`#7 RUN echo ${ENV.SESSION_SECRET}`);
        emit("#9 naming to docker.io/dokkr/web done");
      }
      if (call.command === "docker" && first === "inspect") {
        if (call.args.includes("dokkr-postgres")) {
          return options.postgres === undefined
            ? { code: 1, stderr: "No such container" }
            : { stdout: `${options.postgres}\n` };
        }
        return { stdout: '{"dokkr-app-web":{"IPAddress":"172.18.0.7"}}\n' };
      }
      if (call.command === "docker" && first === "network") {
        if (second === "inspect" && call.args[2] === "dokkr-app-web") {
          return options.network === false ? { code: 1 } : undefined;
        }
        if (second === "ls") return { stdout: "aaa111\nbbb222\n" };
        if (second === "inspect") {
          return {
            stdout:
              '[{"Subnet":"172.17.0.0/16","Gateway":"172.17.0.1"}]\n[{"Subnet":"172.20.1.0/24"}]\n',
          };
        }
      }
      if (call.command === "ip") {
        return options.routes === null
          ? { code: 1 }
          : {
              stdout:
                options.routes ??
                '[{"dst":"default","gateway":"172.31.1.1"},{"dst":"10.0.0.0/16"},{"dst":"172.20.0.0/24"}]',
            };
      }
      if (
        call.command === "docker" &&
        first === "image" &&
        second === "inspect"
      ) {
        return call.args.includes("{{json .RepoDigests}}")
          ? { stdout: '["ghcr.io/acme/web@sha256:abc123"]\n' }
          : { stdout: "sha256:feedface\n" };
      }
      if (call.command === "docker" && first === "ps") {
        return { stdout: `${NEW}\n${OLD}\nweb-stale000\n` };
      }
      return undefined;
    },
  });
}

function state(files: Map<string, string>) {
  return JSON.parse(files.get(HOST_STATE_PATH) ?? "{}") as HostState;
}

describe("deployApp from git", () => {
  it("mounts the app's data volume in the release and app containers", async () => {
    const host = dockerHost();
    await deployApp(
      host.runtime,
      deployCommand({
        app: { ...APP, dataPath: "/app/data" },
        releaseCommand: "npm run migrate",
      }),
    );
    const mount = "--mount type=volume,source=dokkr-data-web,target=/app/data";
    const runs = host.lines().filter((line) => line.startsWith("docker run "));
    expect(runs).toHaveLength(2);
    for (const line of runs) expect(line).toContain(mount);
  });

  it("runs the release command through sh, past the image's own entrypoint", async () => {
    const host = dockerHost();
    await deployApp(
      host.runtime,
      deployCommand({ releaseCommand: "pnpm db:migrate" }),
    );
    const release = host.calls.find(
      (call) => call.args[0] === "run" && call.args.includes(`${NEW}-release`),
    );
    if (!release) throw new Error("No release container ran.");
    const image = release.args.indexOf(TAG);
    expect(release.args.slice(image - 2)).toEqual([
      "--entrypoint",
      "sh",
      TAG,
      "-c",
      "pnpm db:migrate",
    ]);
  });

  it("runs an auto app without a CPU cap, up to the server's memory minus the system's", async () => {
    const host = dockerHost();
    await deployApp(
      host.runtime,
      deployCommand({ app: { ...APP, resourceMode: "auto" } }),
    );
    const run = host.lines().find((line) => line.startsWith("docker run"));
    expect(run).toContain(
      "--memory 3584m --memory-swap 3584m --cpu-shares 256 --oom-score-adj 500 --pids-limit 1024",
    );
    expect(run).not.toContain("--cpus");
    expect(run).not.toContain("--memory-reservation");
  });

  it("mounts nothing without a data path", async () => {
    const host = dockerHost();
    await deployApp(host.runtime, deployCommand());
    expect(host.lines().join("\n")).not.toContain("--mount");
  });

  it("stops the old version first and publishes the public ports of an app that has them", async () => {
    const host = dockerHost();
    await deployApp(
      host.runtime,
      deployCommand({
        app: {
          ...APP,
          publicPorts: [
            { port: 7881, protocol: "tcp" },
            { port: 7882, protocol: "udp" },
          ],
        },
      }),
    );
    const lines = host.lines();
    const start = lines.findIndex((line) =>
      line.startsWith("docker run --detach"),
    );
    expect(lines[start]).toContain(
      "--publish 7881:7881/tcp --publish 7882:7882/udp",
    );
    expect(lines.indexOf(`docker stop --time 30 ${OLD}`)).toBeLessThan(start);
    expect(lines.indexOf("docker rm --force web-stale000")).toBeLessThan(start);
  });

  it("publishes nothing and keeps the old version live while the new one starts without public ports", async () => {
    const host = dockerHost();
    await deployApp(host.runtime, deployCommand());
    const lines = host.lines();
    expect(lines.join("\n")).not.toContain("--publish");
    expect(lines.indexOf(`docker stop --time 30 ${OLD}`)).toBeGreaterThan(
      lines.findIndex((line) => line.startsWith("docker run --detach")),
    );
  });

  it("clones, builds, releases, starts, checks health, switches Caddy and retires the old container", async () => {
    const host = dockerHost();
    const output = await deployApp(
      host.runtime,
      deployCommand({ releaseCommand: "npm run migrate" }),
    );
    expect(output).toMatchObject({
      kind: "deploy",
      image: TAG,
      imageDigest: "sha256:feedface",
    });
    expect(output.kind === "deploy" && output.durationMs >= 0).toBe(true);
    const limits =
      "--memory 512m --memory-swap 512m --memory-reservation 512m --cpus 0.5 --cpu-shares 512 --pids-limit 1024 --security-opt no-new-privileges --cap-drop NET_RAW";
    const labels = `--label dokkr.app=web --label dokkr.deployment=${DEPLOYMENT_ID}`;
    expect(host.lines()).toEqual([
      `git init --quiet ${SRC}`,
      `git -C ${SRC} remote add origin https://github.com/acme/web.git`,
      `git -C ${SRC} -c credential.helper= fetch --depth 1 --no-tags origin ${SHA}`,
      `git -C ${SRC} checkout --quiet --detach FETCH_HEAD`,
      DF,
      "docker buildx inspect dokkr-builder",
      `docker buildx build --builder dokkr-builder --load --progress plain --tag ${TAG} --secret id=DATABASE_URL,env=DOKKR_BUILD_SECRET_0 --secret id=NODE_ENV,env=DOKKR_BUILD_SECRET_1 --secret id=SESSION_SECRET,env=DOKKR_BUILD_SECRET_2 --file ${SRC}/Dockerfile ${SRC}`,
      `docker image inspect --format {{.Id}} ${TAG}`,
      `docker image inspect --format {{json .Config.Env}} ${TAG}`,
      "docker network inspect dokkr-app-web",
      "docker inspect --type container --format {{.State.Running}}|{{json .NetworkSettings.Networks}} dokkr-postgres",
      `docker run --rm --name ${NEW}-release --network dokkr-app-web ${limits} --env-file /var/lib/dokkr-agent/env/${NEW}-release.env ${labels} --entrypoint sh ${TAG} -c npm run migrate`,
      `docker rm --force ${NEW}-release`,
      `docker rm --force ${NEW}`,
      `docker run --detach --name ${NEW} --network dokkr-app-web --restart unless-stopped ${limits} --env-file ${ENV_FILE} ${labels} ${TAG}`,
      `docker inspect --type container --format {{json .NetworkSettings.Networks}} ${NEW}`,
      "caddy validate --config /var/lib/dokkr-agent/caddy/next.json",
      "caddy reload --config /var/lib/dokkr-agent/caddy/next.json --address localhost:2019 --force",
      `docker stop --time 30 ${OLD}`,
      `docker rm --force ${OLD}`,
      "docker ps --all --filter label=dokkr.app=web --format {{.Names}}",
      `docker rm --force ${OLD}`,
      "docker rm --force web-stale000",
    ]);
    expect(host.healthUrls[0]).toBe("http://172.18.0.7:3000/health");
    expect(state(host.files).apps.web).toEqual({
      container: NEW,
      image: TAG,
      address: "172.18.0.7",
    });
    const caddy = host.files.get(CADDY_LAST_GOOD_PATH) ?? "";
    expect(caddy).toContain('"dial": "172.18.0.7:3000"');
    // The build directory and the env files are gone.
    expect(host.removed).toEqual(
      expect.arrayContaining([
        `${SRC}/.git`,
        ENV_FILE,
        "/var/lib/dokkr-agent/builds/b-1",
      ]),
    );
    expect(host.files.has(ENV_FILE)).toBe(false);
    expect(host.modes.get(ENV_FILE)).toBe(0o600);
  });

  it("streams build, release and deploy lines in order with increasing seq", async () => {
    const host = dockerHost();
    await deployApp(host.runtime, deployCommand({ releaseCommand: "true" }));
    expect(host.posted.map((batch) => batch.seq)).toEqual(
      host.posted.map((_, index) => index),
    );
    expect(host.posted.map((batch) => batch.stream)).toEqual([
      "build",
      "release",
      "deploy",
    ]);
    const lines = host.posted.flatMap((batch) => batch.lines);
    expect(lines).toContain("remote: Enumerating objects: 42, done.");
    expect(lines).toContain("#7 RUN echo [redacted]");
    expect(lines.at(-1)).toMatch(/^Live in \d+ s$/);
  });

  it("never puts the clone token or env values in argv, logs or files", async () => {
    const host = dockerHost();
    await deployApp(host.runtime, deployCommand({ releaseCommand: "true" }));
    const secrets = [TOKEN, ...Object.values(ENV).filter((v) => v.length > 10)];
    for (const call of host.calls) {
      for (const secret of secrets) expect(call.line).not.toContain(secret);
      expect(call.command).not.toMatch(/^(sh|bash)$/);
    }
    const published = [
      ...host.posted.flatMap((batch) => batch.lines),
      ...host.logs,
    ].join("\n");
    for (const secret of secrets) expect(published).not.toContain(secret);
    // Only the env files hold env values, and never the token.
    for (const file of host.written) {
      expect(file.content).not.toContain(TOKEN);
      if (!file.path.endsWith(".env")) {
        expect(file.content).not.toContain(ENV.SESSION_SECRET);
      }
    }
    // git gets the token from the environment, through the agent as askpass.
    const fetch = host.calls.find((call) => call.args.includes("fetch"));
    expect(fetch?.env).toMatchObject({
      GIT_ASKPASS: "/usr/local/bin/dokkr-agent",
      DOKKR_GIT_TOKEN: TOKEN,
      GIT_TERMINAL_PROMPT: "0",
      GIT_ALLOW_PROTOCOL: "https",
    });
    expect(
      askpassAnswer("Password for 'https://x-access-token@github.com': ", {
        ...fetch?.env,
      }),
    ).toBe(TOKEN);
    expect(askpassAnswer("Password for x", { DOKKR_GIT_TOKEN: TOKEN })).toBe(
      null,
    );
    // Build secrets reach docker under fixed names, never under the user's own names.
    const build = host.calls.find((call) => call.args[1] === "build");
    expect(Object.keys(build?.env ?? {})).toEqual([
      "DOKKR_BUILD_SECRET_0",
      "DOKKR_BUILD_SECRET_1",
      "DOKKR_BUILD_SECRET_2",
    ]);
  });

  it("keeps the old container live when the build fails", async () => {
    const host = dockerHost({
      fail: (call) => call.args[0] === "buildx" && call.args[1] === "build",
    });
    await expect(deployApp(host.runtime, deployCommand())).rejects.toThrow(
      /docker buildx exited with 1/,
    );
    expect(host.lines().some((line) => line.startsWith("docker run"))).toBe(
      false,
    );
    expect(host.lines().some((line) => line.startsWith("caddy"))).toBe(false);
    expect(host.lines().some((line) => line.includes(OLD))).toBe(false);
    expect(state(host.files)).toEqual(OLD_STATE);
    const lines = host.posted.flatMap((batch) => batch.lines);
    expect(lines.at(-1)).toMatch(/^Failed: /);
    expect(lines.join("\n")).not.toContain(ENV.SESSION_SECRET);
    expect(host.removed).toContain("/var/lib/dokkr-agent/builds/b-1");
    expect(host.lines().at(-1)).toBe(`docker image rm ${TAG}`);
  });

  it("keeps the image and its start command when a container still uses it", async () => {
    const host = dockerHost({
      fail: (call) =>
        (call.args[0] === "buildx" && call.args[1] === "build") ||
        (call.args[0] === "image" && call.args[1] === "rm"),
      files: {
        [HOST_STATE_PATH]: JSON.stringify({
          ...OLD_STATE,
          startCommands: { [TAG]: "node server.js" },
        }),
      },
    });
    await expect(deployApp(host.runtime, deployCommand())).rejects.toThrow(
      /docker buildx exited with 1/,
    );
    expect(host.lines().at(-1)).toBe(`docker image rm ${TAG}`);
    expect(state(host.files).startCommands).toEqual({
      [TAG]: "node server.js",
    });
  });

  it("stops the deploy when the release command fails", async () => {
    const host = dockerHost({
      fail: (call) =>
        call.args.includes(`${NEW}-release`) && call.args[0] === "run",
    });
    await expect(
      deployApp(
        host.runtime,
        deployCommand({ releaseCommand: "npm run migrate" }),
      ),
    ).rejects.toThrow(
      /release command exited with 1.*previous version stays live/,
    );
    expect(host.lines()).toContain(`docker rm --force ${NEW}-release`);
    expect(host.lines().at(-1)).toBe(`docker image rm ${TAG}`);
    expect(
      host.lines().some((line) => line.startsWith("docker run --detach")),
    ).toBe(false);
    expect(host.lines().some((line) => line.startsWith("caddy"))).toBe(false);
    expect(state(host.files)).toEqual(OLD_STATE);
  });

  it("removes the new container and never switches when the health check fails", async () => {
    const host = dockerHost({ health: [503] });
    await expect(deployApp(host.runtime, deployCommand())).rejects.toThrow(
      /health check on \/health failed/,
    );
    expect(host.healthUrls).toHaveLength(30);
    expect(host.lines().some((line) => line.startsWith("caddy"))).toBe(false);
    expect(host.lines()).toContain(`docker logs --tail 50 ${NEW}`);
    expect(host.lines().slice(-2)).toEqual([
      `docker rm --force ${NEW}`,
      `docker image rm ${TAG}`,
    ]);
    expect(host.lines()).not.toContain(`docker stop --time 30 ${OLD}`);
    expect(state(host.files)).toEqual(OLD_STATE);
  });

  it("moves traffic back when the new version fails right after the switch", async () => {
    const host = dockerHost({ health: [200, 500, 500, 500] });
    await expect(deployApp(host.runtime, deployCommand())).rejects.toThrow(
      /failed its health check after the switch/,
    );
    const reloads = host
      .lines()
      .filter((line) => line.startsWith("caddy reload"));
    expect(reloads).toHaveLength(2);
    expect(state(host.files).apps.web).toEqual(OLD_STATE.apps.web);
    expect(host.files.get(CADDY_LAST_GOOD_PATH)).toContain(
      '"dial": "172.18.0.3:3000"',
    );
    expect(host.lines().slice(-2)).toEqual([
      `docker rm --force ${NEW}`,
      `docker image rm ${TAG}`,
    ]);
    expect(host.lines()).not.toContain(`docker stop --time 30 ${OLD}`);
  });

  it("builds with Railpack when the repo has no Dockerfile, with secret names only", async () => {
    const plan = "/var/lib/dokkr-agent/builds/b-1/railpack-plan.json";
    const host = dockerHost({
      files: {
        [`${SRC}/Dockerfile`]: "",
        [plan]: JSON.stringify({ steps: [], secrets: ["RAILPACK_X"] }),
      },
    });
    host.files.delete(`${SRC}/Dockerfile`);
    await deployApp(
      host.runtime,
      deployCommand({ build: { startCommand: "node server.js" } }),
    );
    expect(host.lines()).toContain(
      `railpack prepare ${SRC} --plan-out ${plan} --info-out /var/lib/dokkr-agent/builds/b-1/railpack-info.json --env RAILPACK_START_CMD=node server.js`,
    );
    const build = host
      .lines()
      .find((line) => line.startsWith("docker buildx build"));
    expect(build).toContain(
      "--build-arg BUILDKIT_SYNTAX=ghcr.io/railwayapp/railpack-frontend:v0.43.0@sha256:355ef61fae6f2551103cd8b10c710cb07167dd353d561f15c69b8d7ac1c676cc",
    );
    expect(build).toMatch(/--build-arg secrets-hash=[0-9a-f]{64}/);
    expect(build).toContain(`--file ${plan}`);
    const written = host.written.filter((file) => file.path === plan).at(-1);
    expect(JSON.parse(written?.content ?? "{}")).toMatchObject({
      secrets: ["DATABASE_URL", "NODE_ENV", "RAILPACK_X", "SESSION_SECRET"],
    });
    expect(written?.content).not.toContain(ENV.SESSION_SECRET);
    // Railpack bakes the start command into the image, so the container runs the image default.
    expect(
      host
        .lines()
        .find((line) => line.startsWith("docker run --detach"))
        ?.endsWith(TAG),
    ).toBe(true);
  });

  it("gives Railpack the app's RAILPACK_* settings and offers every name its plan lists", async () => {
    const plan = "/var/lib/dokkr-agent/builds/b-1/railpack-plan.json";
    const env = { ...ENV, RAILPACK_INSTALL_CMD: "bun install" };
    const host = dockerHost({
      files: {
        [`${SRC}/Dockerfile`]: "",
        [plan]: JSON.stringify({
          steps: [],
          secrets: ["RAILPACK_INSTALL_CMD", "RAILPACK_START_CMD"],
        }),
      },
    });
    host.files.delete(`${SRC}/Dockerfile`);
    await deployApp(
      host.runtime,
      deployCommand({ env, build: { startCommand: "bun run start" } }),
    );
    const prepare = host
      .lines()
      .find((line) => line.startsWith("railpack prepare"));
    expect(prepare).toContain("--env RAILPACK_INSTALL_CMD=bun install");
    expect(prepare).toContain("--env RAILPACK_START_CMD=bun run start");
    expect(prepare).not.toContain(ENV.SESSION_SECRET);
    const build = host
      .lines()
      .find((line) => line.startsWith("docker buildx build"));
    for (const name of [
      "RAILPACK_INSTALL_CMD",
      "RAILPACK_START_CMD",
      "SESSION_SECRET",
    ]) {
      expect(build).toMatch(new RegExp(`--secret id=${name},env=`));
    }
  });

  it("refuses paths that leave the repository and non-HTTPS repos", async () => {
    const host = dockerHost();
    await expect(
      deployApp(
        host.runtime,
        deployCommand({ build: { rootDirectory: "../../etc" } }),
      ),
    ).rejects.toThrow(/leaves the repository/);
    const other = dockerHost();
    await expect(
      deployApp(
        other.runtime,
        deployCommand({
          source: {
            kind: "git",
            repoUrl: "http://github.com/acme/web.git",
            ref: "main",
            commitSha: SHA,
            cloneToken: TOKEN,
          },
        }),
      ),
    ).rejects.toThrow(/must use HTTPS/);
    expect(other.calls).toHaveLength(0);
  });
});

describe("deployApp from an image", () => {
  it("logs in through stdin with a throwaway config, pulls and tags the image", async () => {
    const host = dockerHost();
    const output = await deployApp(
      host.runtime,
      deployCommand({
        source: {
          kind: "image",
          image: "ghcr.io/acme/web:3f9a1c2",
          registryUser: "acme-bot",
          registryPassword: REGISTRY_PASSWORD,
        },
      }),
    );
    expect(output).toMatchObject({ image: TAG, imageDigest: "sha256:abc123" });
    const login = host.calls.find((call) => call.args[0] === "login");
    expect(login?.args).toEqual([
      "login",
      "--username",
      "acme-bot",
      "--password-stdin",
      "ghcr.io",
    ]);
    expect(login?.input).toBe(REGISTRY_PASSWORD);
    expect(login?.env).toEqual({
      DOCKER_CONFIG: "/var/lib/dokkr-agent/builds/b-1",
    });
    const pull = host.calls.find((call) => call.args[0] === "pull");
    expect(pull?.env).toEqual(login?.env);
    expect(host.lines().slice(0, 6)).toEqual([
      DF,
      "docker login --username acme-bot --password-stdin ghcr.io",
      "docker pull ghcr.io/acme/web:3f9a1c2",
      `docker tag ghcr.io/acme/web:3f9a1c2 ${TAG}`,
      `docker image inspect --format {{json .RepoDigests}} ${TAG}`,
      "docker image rm ghcr.io/acme/web:3f9a1c2",
    ]);
    expect(host.removed).toContain("/var/lib/dokkr-agent/builds/b-1");
    for (const call of host.calls) {
      expect(call.line).not.toContain(REGISTRY_PASSWORD);
    }
    expect(host.lines()).toContain(`docker stop --time 30 ${OLD}`);
  });
});

describe("disk cleanup before a build", () => {
  const CLEAR_CACHE =
    "docker buildx prune --builder dokkr-builder --all --force";

  it("removes old images and the whole build cache when the disk is 80% full", async () => {
    const host = dockerHost({ disk: [84, 61] });
    await deployApp(host.runtime, deployCommand());
    const lines = host.lines();
    const build = lines.findIndex((line) =>
      line.startsWith("docker buildx build"),
    );
    expect(lines.slice(build - 7, build)).toEqual([
      DF,
      "docker image ls --filter reference=dokkr/* --format {{.Repository}}\t{{.Tag}}\t{{.CreatedAt}}",
      "docker ps --all --format {{.Image}}",
      "docker image prune --force",
      CLEAR_CACHE,
      DF,
      "docker buildx inspect dokkr-builder",
    ]);
    const logged = host.posted.flatMap((batch) => batch.lines);
    expect(logged).toContain(
      "The disk is 84% full. Removing old images and the build cache first.",
    );
    expect(logged).toContain("Removed 0 old images. The disk is 61% full now.");
  });

  it("frees space before it pulls a CI image", async () => {
    const host = dockerHost({ disk: [90, 70] });
    await deployApp(
      host.runtime,
      deployCommand({
        source: { kind: "image", image: "ghcr.io/acme/web:3f9a1c2" },
      }),
    );
    const lines = host.lines();
    expect(lines.indexOf(CLEAR_CACHE)).toBeGreaterThan(-1);
    expect(lines.indexOf(CLEAR_CACHE)).toBeLessThan(
      lines.indexOf("docker pull ghcr.io/acme/web:3f9a1c2"),
    );
  });

  it("leaves images and the build cache alone below 80%", async () => {
    const host = dockerHost({ disk: [79] });
    await deployApp(host.runtime, deployCommand());
    const lines = host.lines();
    expect(lines.filter((line) => line === DF)).toHaveLength(1);
    expect(lines.some((line) => line.includes("buildx prune"))).toBe(false);
    expect(lines.some((line) => line.startsWith("docker image ls"))).toBe(
      false,
    );
  });
});

describe("rollbackApp", () => {
  it("starts the earlier image with env, checks health and switches", async () => {
    const host = dockerHost();
    const command = hostCommandSchema.parse({
      type: "rollbackApp",
      deploymentId: DEPLOYMENT_ID,
      app: APP,
      image: "dokkr/web:11111111-2222-4333-8444-555555555555",
      env: ENV,
    });
    if (command.type !== "rollbackApp") throw new Error("Not a rollback.");
    const output = await rollbackApp(host.runtime, command);
    expect(output).toMatchObject({
      kind: "deploy",
      image: command.image,
      imageDigest: "sha256:feedface",
    });
    expect(host.lines()).toContain(
      `docker run --detach --name ${NEW} --network dokkr-app-web --restart unless-stopped --memory 512m --memory-swap 512m --memory-reservation 512m --cpus 0.5 --cpu-shares 512 --pids-limit 1024 --security-opt no-new-privileges --cap-drop NET_RAW --env-file ${ENV_FILE} --label dokkr.app=web --label dokkr.deployment=${DEPLOYMENT_ID} ${command.image}`,
    );
    expect(state(host.files).apps.web?.image).toBe(command.image);
    expect(host.lines()).toContain(`docker stop --time 30 ${OLD}`);
  });

  it("fails without touching anything when the image was pruned", async () => {
    const host = dockerHost({ fail: (call) => call.args[1] === "inspect" });
    const command = hostCommandSchema.parse({
      type: "rollbackApp",
      deploymentId: DEPLOYMENT_ID,
      app: APP,
      image: "dokkr/web:gone",
      env: {},
    });
    if (command.type !== "rollbackApp") throw new Error("Not a rollback.");
    await expect(rollbackApp(host.runtime, command)).rejects.toThrow(
      /no longer on this server/,
    );
    expect(state(host.files)).toEqual(OLD_STATE);
  });
});

describe("app networks", () => {
  const PG_HBA = "/var/lib/dokkr/postgres/conf/pg_hba.conf";
  const runs = (host: ReturnType<typeof dockerHost>) =>
    host.lines().filter((line) => line.startsWith("docker run "));

  it("creates the app's own network on its first deploy, in a /24 no network or route uses", async () => {
    const host = dockerHost({ network: false });
    await deployApp(host.runtime, deployCommand({ releaseCommand: "true" }));
    expect(host.lines()).toContain(
      "docker network create --driver bridge --subnet 172.20.2.0/24 --label dokkr.app-network=web dokkr-app-web",
    );
    const lines = host.lines();
    const created = lines.findIndex((line) =>
      line.startsWith("docker network create"),
    );
    const release = lines.findIndex((line) => line.includes("-release"));
    expect(created).toBeLessThan(release);
    for (const line of runs(host)) {
      expect(line).toContain("--network dokkr-app-web ");
      expect(line).not.toContain("--network dokkr ");
    }
  });

  it("lets Docker pick the subnet when the host routes cannot be read", async () => {
    const host = dockerHost({ network: false, routes: null });
    await deployApp(host.runtime, deployCommand());
    expect(host.lines()).toContain(
      "docker network create --driver bridge --label dokkr.app-network=web dokkr-app-web",
    );
  });

  it("puts Postgres on the network of an app with a database before the release, and moves an old pg_hba to samenet", async () => {
    const host = dockerHost({
      postgres: 'true|{"dokkr":{"IPAddress":"172.18.0.2"}}',
      files: {
        [PG_HBA]: "host    all       all       172.18.0.0/16  scram-sha-256\n",
      },
    });
    await deployApp(
      host.runtime,
      deployCommand({
        app: { ...APP, sharedDatabase: true },
        releaseCommand: "npm run migrate",
      }),
    );
    expect(host.files.get(PG_HBA)).toMatch(
      /host\s+all\s+all\s+samenet\s+scram-sha-256/,
    );
    const lines = host.lines();
    const reload = lines.findIndex((line) =>
      line.startsWith(
        "docker exec --interactive --user postgres dokkr-postgres psql",
      ),
    );
    const connect = lines.indexOf(
      "docker network connect dokkr-app-web dokkr-postgres",
    );
    const release = lines.findIndex((line) => line.includes("-release"));
    expect(reload).toBeGreaterThan(-1);
    expect(connect).toBeGreaterThan(reload);
    expect(release).toBeGreaterThan(connect);
    expect(
      host.calls.find((call) => call.line === lines[reload])?.input,
    ).toContain("pg_reload_conf()");
  });

  it("leaves pg_hba and Postgres alone when both are already right", async () => {
    const host = dockerHost({
      postgres: 'true|{"dokkr":{},"dokkr-app-web":{}}',
      files: { [PG_HBA]: renderSharedPgHba() },
    });
    await deployApp(
      host.runtime,
      deployCommand({ app: { ...APP, sharedDatabase: true } }),
    );
    expect(host.lines().some((line) => line.includes("network connect"))).toBe(
      false,
    );
    expect(
      host.lines().some((line) => line.includes("dokkr-postgres psql")),
    ).toBe(false);
    expect(host.written.some((file) => file.path === PG_HBA)).toBe(false);
  });

  it("keeps Postgres off the network of an app without a database, and takes it off when the database went", async () => {
    const without = dockerHost({ postgres: 'true|{"dokkr":{}}' });
    await deployApp(
      without.runtime,
      deployCommand({ app: { ...APP, sharedDatabase: false } }),
    );
    expect(
      without
        .lines()
        .some(
          (line) => line.includes("dokkr-postgres") && line.includes("network"),
        ),
    ).toBe(false);
    expect(without.written.some((file) => file.path === PG_HBA)).toBe(false);

    const dropped = dockerHost({
      postgres: 'true|{"dokkr":{},"dokkr-app-web":{}}',
    });
    await deployApp(
      dropped.runtime,
      deployCommand({ app: { ...APP, sharedDatabase: false } }),
    );
    expect(dropped.lines()).toContain(
      "docker network disconnect dokkr-app-web dokkr-postgres",
    );
  });

  it("connects Postgres for a command queued before the database flag existed", async () => {
    const host = dockerHost({ postgres: 'true|{"dokkr":{}}' });
    await deployApp(host.runtime, deployCommand());
    expect(host.lines()).toContain(
      "docker network connect dokkr-app-web dokkr-postgres",
    );
  });

  it("moves a rolled back app onto its own network too", async () => {
    const host = dockerHost({ network: false });
    const command = hostCommandSchema.parse({
      type: "rollbackApp",
      deploymentId: DEPLOYMENT_ID,
      app: { ...APP, sharedDatabase: false },
      image: "dokkr/web:11111111-2222-4333-8444-555555555555",
      env: ENV,
    });
    if (command.type !== "rollbackApp") throw new Error("Not a rollback.");
    await rollbackApp(host.runtime, command);
    expect(host.lines()).toContain(
      "docker network create --driver bridge --subnet 172.20.2.0/24 --label dokkr.app-network=web dokkr-app-web",
    );
    expect(runs(host)[0]).toContain("--network dokkr-app-web ");
  });
});
