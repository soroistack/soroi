import { describe, expect, it } from "vitest";
import { HOST_STATE_PATH } from "~/features/apps/engine/host-runtime";

import type { HostCall } from "./host-test-context";
import { createHostTestContext } from "./host-test-context";
import {
  migrateHostDocker,
  migrateHostFiles,
  RENAME_MIGRATION,
  withDataVolumeMove,
} from "./rename-migration";

// A server set up before the rename: paths on disk, Docker objects, and what fails.
function oldHost(options: { failRun?: boolean; failDeploy?: boolean } = {}) {
  const paths = new Set([
    "/etc/orbit",
    "/var/lib/orbit-agent",
    "/usr/local/bin/orbit-agent",
    "/etc/ssh/sshd_config.d/10-orbit.conf",
    "/etc/sysctl.d/90-orbit-swap.conf",
    "/var/lib/orbit/postgres",
  ]);
  const networks = new Map([["orbit", ["web-1", "orbit-postgres"]]]);
  const containers = new Map([
    ["web-1", ["orbit"]],
    ["orbit-postgres", ["orbit"]],
  ]);
  const volumes = new Set(["orbit-data-web"]);
  const images = new Set(["orbit/web:1", "orbit/postgres:17"]);
  const respond = (call: HostCall) => {
    const [first, second, third] = call.args;
    if (call.command === "test") {
      return { code: paths.has(second ?? "") ? 0 : 1 };
    }
    if (call.command === "mv" && first && second) {
      paths.delete(first);
      paths.add(second);
      return undefined;
    }
    if (call.command !== "docker") return undefined;
    // The object name, wherever it sits between the flags.
    const target =
      call.args
        .slice(2)
        .find((arg) => !arg.startsWith("-") && !arg.startsWith("{{")) ?? "";
    if (first === "network" && second === "inspect") {
      const members = networks.get(third ?? "");
      if (!members) return { code: 1 };
      if (call.args.includes("{{json .IPAM.Config}}")) {
        return { stdout: '[{"Subnet":"172.30.0.0/16"}]' };
      }
      return {
        stdout: call.args.at(-1)?.includes("range")
          ? `${members.join("\n")}\n`
          : third,
      };
    }
    if (first === "network" && second === "create") {
      networks.set(call.args.at(-1) ?? "", []);
      return undefined;
    }
    if (first === "network" && second === "connect") {
      const [, , network = "", name = ""] = call.args;
      networks.get(network)?.push(name);
      containers.get(name)?.push(network);
      return undefined;
    }
    if (first === "network" && second === "rm") {
      networks.delete(third ?? "");
      return undefined;
    }
    if (first === "volume" && second === "inspect") {
      const name = target;
      if (!volumes.has(name)) return { code: 1 };
      return {
        stdout: call.args.includes("{{.Mountpoint}}")
          ? `/var/lib/docker/volumes/${name}/_data`
          : name,
      };
    }
    if (first === "volume" && second === "create") volumes.add(third ?? "");
    if (first === "volume" && second === "rm")
      volumes.delete(call.args.at(-1) ?? "");
    if (first === "image" && second === "ls") {
      return {
        stdout: [...images]
          .filter((image) => image.startsWith("orbit/"))
          .join("\n"),
      };
    }
    if (first === "tag" && third) images.add(third);
    if (first === "image" && second === "rm") images.delete(third ?? "");
    if (
      first === "inspect" &&
      call.args.includes("{{.HostConfig.Memory}}|{{.Config.Image}}")
    ) {
      return { stdout: `${1024 * 2 ** 20}|orbit/postgres:17` };
    }
    if (first === "inspect" && call.args.includes("container")) {
      const name = call.args.at(-1) ?? "";
      return containers.has(name)
        ? { stdout: '{"Status":"running"}|{}' }
        : { code: 1 };
    }
    if (first === "container" || (first === "inspect" && call.args.at(-1))) {
      const name = first === "container" ? target : (call.args.at(-1) ?? "");
      if (first === "container" && !containers.has(name)) return { code: 1 };
      if (
        call.args.includes(
          "{{range $name, $net := .NetworkSettings.Networks}}{{$name}}\n{{end}}",
        )
      ) {
        return { stdout: (containers.get(name) ?? []).join("\n") };
      }
    }
    if (first === "run" && call.args.includes("dokkr-postgres")) {
      if (options.failRun) return { code: 1, stderr: "port is taken" };
      containers.set("dokkr-postgres", ["dokkr"]);
      return undefined;
    }
    if (first === "rm") {
      containers.delete(call.args.at(-1) ?? "");
      return undefined;
    }
    return undefined;
  };
  const host = createHostTestContext({
    respond,
    files: {
      [HOST_STATE_PATH]: JSON.stringify({
        routes: [],
        apps: {
          web: {
            container: "web-1",
            image: "orbit/web:1",
            address: "172.18.0.3",
          },
        },
        startCommands: { "orbit/web:1": "node server.js" },
      }),
      "/var/lib/orbit/postgres/conf/postgresql.conf":
        "hba_file = '/etc/orbit-postgres/pg_hba.conf'\n",
      "/var/lib/orbit/postgres/conf/pg_hba.conf":
        "host all all 172.18.0.0/16 scram-sha-256\n",
    },
  });
  return {
    host,
    paths,
    networks,
    containers,
    volumes,
    images,
    failDeploy: options.failDeploy,
  };
}

describe("migrateHostFiles", () => {
  it("moves config and data, writes the new units and hands over from the old unit", async () => {
    const { host, paths } = oldHost();
    const result = await migrateHostFiles(
      host.ctx,
      "/usr/local/bin/orbit-agent",
    );
    expect(result).toBe("handed-over");
    const lines = host.lines();
    expect(lines).toContain("mv /etc/orbit /etc/dokkr");
    expect(lines).toContain("mv /var/lib/orbit-agent /var/lib/dokkr-agent");
    expect(lines).toContain(
      "install -m 0755 /usr/local/bin/orbit-agent /usr/local/bin/dokkr-agent",
    );
    expect(lines).toContain(
      "mv /etc/sysctl.d/90-orbit-swap.conf /etc/sysctl.d/90-dokkr-swap.conf",
    );
    expect(lines).toContain(
      "systemctl enable dokkr-agent.service dokkr-metadata-guard.service",
    );
    expect(lines).toContain("rm -f /etc/ssh/sshd_config.d/10-orbit.conf");
    // The new unit runs before the old one is asked to stop.
    expect(lines.indexOf("systemctl start dokkr-agent.service")).toBeLessThan(
      lines.indexOf("systemctl stop --no-block orbit-agent.service"),
    );
    expect(host.files.get("/etc/systemd/system/dokkr-agent.service")).toContain(
      "ExecStart=/usr/local/bin/dokkr-agent run",
    );
    expect(paths.has("/etc/dokkr")).toBe(true);
  });

  it("removes the old binary under the new unit and does nothing once migrated", async () => {
    const { host, paths } = oldHost();
    paths.delete("/etc/orbit");
    paths.delete("/var/lib/orbit-agent");
    paths.delete("/etc/ssh/sshd_config.d/10-orbit.conf");
    paths.delete("/etc/sysctl.d/90-orbit-swap.conf");
    expect(await migrateHostFiles(host.ctx, "/usr/local/bin/dokkr-agent")).toBe(
      "continue",
    );
    expect(host.lines()).toContain("rm -f /usr/local/bin/orbit-agent");

    const { host: done } = oldHost();
    for (const path of [
      "/etc/orbit",
      "/var/lib/orbit-agent",
      "/usr/local/bin/orbit-agent",
      "/etc/ssh/sshd_config.d/10-orbit.conf",
      "/etc/sysctl.d/90-orbit-swap.conf",
    ]) {
      paths.delete(path);
    }
    const again = await migrateHostFiles(
      {
        ...done.ctx,
        run: (command, args, opts) =>
          command === "test"
            ? Promise.resolve({ code: 1, stdout: "", stderr: "" })
            : done.ctx.run(command, args, opts),
      },
      "/usr/local/bin/dokkr-agent",
    );
    expect(again).toBe("continue");
    expect(done.lines().filter((line) => !line.startsWith("test "))).toEqual(
      [],
    );
  });
});

describe("migrateHostDocker", () => {
  it("joins apps to the new network, renames images and moves Postgres with a short stop", async () => {
    const { host, networks, containers, images } = oldHost();
    expect(await migrateHostDocker(host.runtime)).toBe(true);
    const lines = host.lines();
    expect(lines).toContain("docker network create --driver bridge dokkr");
    expect(lines).toContain("docker network connect dokkr web-1");
    expect(lines).toContain("docker tag orbit/web:1 dokkr/web:1");
    expect(
      lines.some((line) =>
        line.startsWith(
          "docker build --tag dokkr/postgres:17 --label dokkr.recipe=",
        ),
      ),
    ).toBe(true);
    // Apps join the new network before Postgres stops, so they find it under its old name.
    expect(lines.indexOf("docker network connect dokkr web-1")).toBeLessThan(
      lines.indexOf("docker stop --time 60 orbit-postgres"),
    );
    expect(lines).toContain(
      "mv /var/lib/orbit/postgres /var/lib/dokkr/postgres",
    );
    const run = lines.find((line) =>
      line.startsWith("docker run --detach --name dokkr-postgres"),
    );
    expect(run).toContain("--network dokkr --network-alias orbit-postgres");
    expect(run).toContain("dokkr/postgres:17");
    expect(
      host.files.get("/var/lib/dokkr/postgres/conf/postgresql.conf"),
    ).toContain("/etc/dokkr-postgres/pg_hba.conf");
    expect(
      host.files.get("/var/lib/dokkr/postgres/conf/pg_hba.conf"),
    ).toContain("172.30.0.0/16");
    expect(lines).toContain("docker buildx rm --force orbit-builder-v3");
    expect(containers.has("orbit-postgres")).toBe(false);
    expect(images.has("orbit/web:1")).toBe(false);
    const state = JSON.parse(host.files.get(HOST_STATE_PATH) ?? "{}") as {
      apps: Record<string, { image: string }>;
      startCommands: Record<string, string>;
      migrations: string[];
    };
    expect(state.apps.web?.image).toBe("dokkr/web:1");
    expect(state.startCommands).toEqual({ "dokkr/web:1": "node server.js" });
    expect(state.migrations).toEqual([RENAME_MIGRATION]);
    // web-1 still sits on the old network until its next deploy.
    expect(networks.has("orbit")).toBe(true);
  });

  it("moves Postgres back and starts the old container when the new one fails", async () => {
    const { host, paths } = oldHost({ failRun: true });
    expect(await migrateHostDocker(host.runtime)).toBe(false);
    const lines = host.lines();
    expect(lines).toContain("docker rm --force dokkr-postgres");
    expect(lines).toContain(
      "mv /var/lib/dokkr/postgres /var/lib/orbit/postgres",
    );
    expect(lines).toContain("docker start orbit-postgres");
    expect(paths.has("/var/lib/orbit/postgres")).toBe(true);
    expect(
      host.files.get("/var/lib/orbit/postgres/conf/postgresql.conf"),
    ).toContain("/etc/orbit-postgres/");
    const state = JSON.parse(host.files.get(HOST_STATE_PATH) ?? "{}") as {
      migrations?: string[];
    };
    expect(state.migrations).toBeUndefined();
  });

  it("waits for a restored copy to be dropped before it moves Postgres", async () => {
    const { host, containers } = oldHost();
    containers.set("orbit-postgres-restore", []);
    expect(await migrateHostDocker(host.runtime)).toBe(false);
    expect(host.lines().some((line) => line.startsWith("docker stop"))).toBe(
      false,
    );
  });
});

describe("withDataVolumeMove", () => {
  const app = {
    id: "a",
    slug: "web",
    port: 3000,
    resourceMode: "auto" as const,
    memoryMb: 512,
    cpus: 1,
    healthCheckPath: "/",
    dataPath: "/app/data",
  };

  it("stops the app, copies its volume, deploys on the new one and removes the old", async () => {
    const { host, volumes } = oldHost();
    let deployed = false;
    await withDataVolumeMove(
      host.runtime,
      { app, say: () => undefined },
      () => {
        deployed = true;
        return Promise.resolve();
      },
    );
    const lines = host.lines();
    expect(deployed).toBe(true);
    expect(lines.indexOf("docker stop --time 30 web-1")).toBeLessThan(
      lines.indexOf("docker volume create dokkr-data-web"),
    );
    expect(lines).toContain(
      "cp -a /var/lib/docker/volumes/orbit-data-web/_data/. /var/lib/docker/volumes/dokkr-data-web/_data/",
    );
    expect(lines.at(-1)).toBe("docker volume rm orbit-data-web");
    expect([...volumes]).toEqual(["dokkr-data-web"]);
  });

  it("starts the old container on the old volume when the deploy fails", async () => {
    const { host, volumes } = oldHost();
    await expect(
      withDataVolumeMove(host.runtime, { app, say: () => undefined }, () =>
        Promise.reject(new Error("health check failed")),
      ),
    ).rejects.toThrow(/health check failed/);
    const lines = host.lines();
    expect(lines).toContain("docker volume rm --force dokkr-data-web");
    expect(lines).toContain("docker start web-1");
    expect([...volumes]).toEqual(["orbit-data-web"]);
  });

  it("deploys without a move when the new volume already exists", async () => {
    const { host, volumes } = oldHost();
    volumes.add("dokkr-data-web");
    await withDataVolumeMove(host.runtime, { app, say: () => undefined }, () =>
      Promise.resolve(),
    );
    expect(host.lines().some((line) => line.startsWith("docker stop"))).toBe(
      false,
    );
  });
});
