import type { HostCommand } from "~/features/apps/host-protocol";
import { describe, expect, it } from "vitest";
import {
  HOST_COMMAND_SECRET_PATHS,
  hostCommandSchema,
} from "~/features/apps/host-protocol";

import type { HostCall } from "./host-test-context";
import { exportAppData, importAppData, removeAppData } from "./app-move";
import { hostLaneOf } from "./host-commands";
import { createHostTestContext } from "./host-test-context";

const MOVE = "22222222-2222-4222-8222-222222222222";
const TOKEN = "omv_transfer-token-0123456789abcdefghijklmnop";
const PASSPHRASE = "MovePassphrase-0123456789abcdef";
const MOUNT = "/var/lib/docker/volumes/dokkr-data-shop/_data";

function parse<T extends HostCommand["type"]>(
  command: { type: T } & Record<string, unknown>,
) {
  return hostCommandSchema.parse(command) as Extract<HostCommand, { type: T }>;
}

const EXPORT = parse({
  type: "exportAppData",
  moveId: MOVE,
  appSlug: "shop",
  database: "shop",
  volume: true,
  transferToken: TOKEN,
  passphrase: PASSPHRASE,
});

const IMPORT = parse({
  type: "importAppData",
  moveId: MOVE,
  appSlug: "shop",
  database: { name: "shop", owner: "shop" },
  volume: true,
  transferToken: TOKEN,
  passphrase: PASSPHRASE,
});

function scene(
  options: {
    volume?: boolean;
    fail?: (call: HostCall) => { code: number; stderr: string } | undefined;
    moveStatus?: { send?: number | null; fetch?: number | null };
  } = {},
) {
  return createHostTestContext({
    moveStatus: options.moveStatus,
    respond: (call) => {
      const failed = options.fail?.(call);
      if (failed) return failed;
      if (call.line.startsWith("docker volume inspect")) {
        return options.volume === false
          ? { code: 1, stderr: "no such volume" }
          : { stdout: `${MOUNT}\n` };
      }
      if (call.input?.includes("pg_database_size")) return { stdout: "9000\n" };
      return undefined;
    },
  });
}

function noSecretsIn(host: ReturnType<typeof scene>) {
  for (const call of host.calls) {
    expect(call.line).not.toContain(PASSPHRASE);
    expect(call.line).not.toContain(TOKEN);
  }
}

describe("app move commands", () => {
  it("keeps the token and passphrase sealed in the queue", () => {
    expect(HOST_COMMAND_SECRET_PATHS).toEqual(
      expect.arrayContaining(["passphrase", "transferToken"]),
    );
  });

  it("runs the copies in their own lane and the volume removal with the other control commands", () => {
    expect(hostLaneOf(EXPORT)).toBe("transfer");
    expect(hostLaneOf(IMPORT)).toBe("transfer");
    expect(hostLaneOf({ type: "removeAppData" })).toBe("control");
    expect(hostLaneOf({ type: "removeApp" })).toBe("control");
  });

  it("dumps the database and packs the folder, encrypts both and sends only the gpg files", async () => {
    const host = scene();
    const output = await exportAppData(host.ctx, EXPORT);

    expect(output).toEqual({
      kind: "appData",
      databaseBytes: 4321,
      volumeBytes: 4321,
    });
    const lines = host.lines();
    expect(lines).toContain(
      `docker exec --user postgres dokkr-postgres pg_dump --format=custom --no-owner --no-privileges --file /tmp/dokkr-move-${MOVE}.dump --dbname shop`,
    );
    expect(lines).toContain(
      `tar --create --file /var/lib/dokkr-agent/builds/b-1/volume.tar --numeric-owner --directory ${MOUNT} .`,
    );
    const gpg = host.calls.filter((call) => call.command === "gpg");
    expect(gpg).toHaveLength(2);
    for (const call of gpg) {
      expect(call.args).toContain("--symmetric");
      expect(call.input).toBe(`${PASSPHRASE}\n`);
    }
    expect(host.moved).toEqual([
      {
        direction: "send",
        request: {
          moveId: MOVE,
          kind: "database",
          path: "/var/lib/dokkr-agent/builds/b-1/database.dump.gpg",
          transferToken: TOKEN,
        },
      },
      {
        direction: "send",
        request: {
          moveId: MOVE,
          kind: "volume",
          path: "/var/lib/dokkr-agent/builds/b-1/volume.tar.gpg",
          transferToken: TOKEN,
        },
      },
    ]);
    expect(lines).toContain(
      `docker exec dokkr-postgres rm -f /tmp/dokkr-move-${MOVE}.dump`,
    );
    expect(host.removed).toContain("/var/lib/dokkr-agent/builds/b-1");
    noSecretsIn(host);
  });

  it("sends an empty folder when the app's volume was never made", async () => {
    const host = scene({ volume: false });
    await exportAppData(host.ctx, { ...EXPORT, database: null });
    expect(host.lines()).toContain(
      "tar --create --file /var/lib/dokkr-agent/builds/b-1/volume.tar --files-from /dev/null",
    );
    expect(host.moved.map((entry) => entry.request.kind)).toEqual(["volume"]);
  });

  it("fails when Soroi Deploy refuses the file and keeps the secrets out of the error", async () => {
    const host = scene({ moveStatus: { send: 507 } });
    const error = await exportAppData(host.ctx, EXPORT).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(Error);
    const text = error instanceof Error ? error.message : "";
    expect(text).toMatch(/Soroi Deploy answered 507/);
    expect(text).not.toContain(TOKEN);
    expect(host.removed).toContain("/var/lib/dokkr-agent/builds/b-1");
  });

  it("restores into an empty database owned by the app's role and unpacks into an empty volume", async () => {
    const host = scene();
    const output = await importAppData(host.ctx, IMPORT);

    expect(output).toMatchObject({ kind: "appData", volumeBytes: 4321 });
    expect(
      host.moved.map((entry) => [entry.direction, entry.request.kind]),
    ).toEqual([
      ["fetch", "database"],
      ["fetch", "volume"],
    ]);
    const sql = host.calls.map((call) => call.input?.trim() ?? "");
    const drop = sql.indexOf('DROP DATABASE IF EXISTS "shop" WITH (FORCE);');
    const create = sql.indexOf('CREATE DATABASE "shop" OWNER "shop";');
    expect(drop).toBeGreaterThanOrEqual(0);
    expect(create).toBeGreaterThan(drop);
    const lines = host.lines();
    const dump = `/var/lib/dokkr/postgres/transfer/move-${MOVE}.dump`;
    expect(lines).toContain(
      `gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 0 --decrypt --output ${dump} /var/lib/dokkr-agent/builds/b-1/database.dump.gpg`,
    );
    expect(lines).toContain(`chown 999:999 ${dump}`);
    expect(lines).toContain(
      `docker exec --user postgres dokkr-postgres pg_restore --no-owner --no-privileges --exit-on-error --role=shop --dbname=shop /var/lib/dokkr-transfer/move-${MOVE}.dump`,
    );
    expect(lines).toContain("docker volume create dokkr-data-shop");
    const clear = lines.indexOf(`find ${MOUNT} -mindepth 1 -delete`);
    const unpack = lines.indexOf(
      `tar --extract --file /var/lib/dokkr-agent/builds/b-1/volume.tar --numeric-owner --same-permissions --directory ${MOUNT}`,
    );
    expect(clear).toBeGreaterThan(0);
    expect(unpack).toBeGreaterThan(clear);
    expect(host.removed).toEqual(
      expect.arrayContaining([dump, "/var/lib/dokkr-agent/builds/b-1"]),
    );
    noSecretsIn(host);
  });

  it("stops before touching the database when the file cannot be fetched", async () => {
    const host = scene({ moveStatus: { fetch: 404 } });
    await expect(importAppData(host.ctx, IMPORT)).rejects.toThrow(
      /Soroi Deploy answered 404/,
    );
    expect(
      host.calls.some((call) => call.input?.includes("DROP DATABASE")),
    ).toBe(false);
  });

  it("removes the app's volume and accepts one that is already gone", async () => {
    const host = scene();
    await removeAppData(host.ctx, "shop");
    expect(host.lines()).toEqual(["docker volume rm dokkr-data-shop"]);

    const gone = scene({
      fail: (call) =>
        call.line.startsWith("docker volume rm")
          ? { code: 1, stderr: "Error: No such volume: dokkr-data-shop" }
          : undefined,
    });
    await expect(removeAppData(gone.ctx, "shop")).resolves.toBeUndefined();

    const busy = scene({
      fail: (call) =>
        call.line.startsWith("docker volume rm")
          ? { code: 1, stderr: "volume is in use" }
          : undefined,
    });
    await expect(removeAppData(busy.ctx, "shop")).rejects.toThrow(/in use/);
  });
});
