import { describe, expect, it } from "vitest";
import { z } from "zod/v4";
import { HOST_COMMAND_TYPES } from "~/features/apps/apps";
import {
  HOST_PROTOCOL_VERSION,
  hostCommandOutputSchema,
  hostCommandSchema,
  hostMetricsSchema,
} from "~/features/apps/host-protocol";
import { heldBackTypes } from "~/features/apps/server/host-agent";
import {
  openHostCommand,
  sealHostCommand,
} from "~/features/apps/server/host-commands";
import { createEncryption } from "~/platform/encryption";

const box = createEncryption([`v1:${Buffer.alloc(32, 5).toString("base64")}`]);
const ID = "11111111-1111-4111-8111-111111111111";
const PASSWORD = "Pw0rd-that-is-long-enough-1234";
const BACKUP = {
  type: "sftp" as const,
  host: "u123456-sub3.your-storagebox.de",
  port: 23,
  user: "u123456-sub3",
  password: "SubAccount-Passw0rd-abcdefgh",
  hostKeys: [
    "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDokkrTestHostKey0123456789abcdefghijk",
  ],
  credentialVersion: 1,
  path: "/postgres",
  cipherPass: "cipher-pass-0123456789abcdefghijkl",
  retentionDays: 14,
};

describe("shared Postgres host commands", () => {
  it("accepts the new commands and refuses unsafe names", () => {
    for (const command of [
      {
        type: "ensurePostgres",
        instanceId: ID,
        version: "17",
        memoryMb: 512,
        backup: BACKUP,
      },
      {
        type: "ensurePostgres",
        instanceId: ID,
        version: "16",
        memoryMb: 256,
        backup: null,
      },
      {
        type: "createAppDatabase",
        databaseId: ID,
        database: "shop",
        role: "shop",
        password: PASSWORD,
      },
      { type: "dropAppDatabase", databaseId: ID, database: "shop", role: null },
      { type: "backupPostgres", instanceId: ID, backupType: "diff" },
      {
        type: "restorePostgresCopy",
        restoreId: ID,
        version: "17",
        memoryMb: 256,
        target: { type: "time", time: "2026-10-30T10:00:00Z" },
      },
      {
        type: "copyDatabaseFromRestore",
        databaseId: ID,
        restoreId: ID,
        source: "shop",
        database: "shop_restored_20261030",
        owner: "shop",
      },
      { type: "dropPostgresRestore", restoreId: ID },
    ]) {
      expect(hostCommandSchema.safeParse(command).success, command.type).toBe(
        true,
      );
    }
    expect(
      hostCommandSchema.safeParse({
        type: "createAppDatabase",
        databaseId: ID,
        database: 'shop"; DROP DATABASE x; --',
        role: "shop",
        password: PASSWORD,
      }).success,
    ).toBe(false);
    expect(
      hostCommandSchema.safeParse({
        type: "ensurePostgres",
        instanceId: ID,
        version: "15",
        memoryMb: 512,
        backup: null,
      }).success,
    ).toBe(false);
    expect(
      hostCommandSchema.safeParse({
        type: "restorePostgresCopy",
        restoreId: ID,
        version: "17",
        memoryMb: 256,
        target: { type: "backup", label: "--delete" },
      }).success,
    ).toBe(false);
  });

  it("keeps the old shapes: outputs and metrics without a postgres block still parse", () => {
    expect(hostCommandOutputSchema.safeParse({ kind: "none" }).success).toBe(
      true,
    );
    expect(
      hostMetricsSchema.safeParse({
        cpuPercent: 1,
        memoryUsedBytes: 1,
        memoryTotalBytes: 2,
        diskUsedBytes: 1,
        diskTotalBytes: 2,
        apps: [],
      }).success,
    ).toBe(true);
  });

  it("seals the password and the backup keys, and opens them again", () => {
    const create = {
      type: "createAppDatabase" as const,
      databaseId: ID,
      database: "shop",
      role: "shop",
      password: PASSWORD,
    };
    const sealedCreate = sealHostCommand(create, box);
    expect(JSON.stringify(sealedCreate)).not.toContain(PASSWORD);
    expect(sealedCreate).toHaveProperty("encrypted:password");
    expect(openHostCommand(sealedCreate, box, null)).toEqual(create);

    const grant = {
      type: "grantDatabaseAccess" as const,
      accessId: ID,
      database: "account",
      role: "soroi_posts",
      password: PASSWORD,
      allowCreate: false,
    };
    const sealedGrant = sealHostCommand(grant, box);
    expect(JSON.stringify(sealedGrant)).not.toContain(PASSWORD);
    expect(openHostCommand(sealedGrant, box, null)).toEqual(grant);

    const ensure = {
      type: "ensurePostgres" as const,
      instanceId: ID,
      version: "17" as const,
      memoryMb: 512,
      backup: BACKUP,
    };
    const sealedEnsure = sealHostCommand(ensure, box);
    const stored = JSON.stringify(sealedEnsure);
    for (const secret of [BACKUP.password, BACKUP.cipherPass]) {
      expect(stored).not.toContain(secret);
    }
    expect(openHostCommand(sealedEnsure, box, null)).toEqual(ensure);
  });

  it("has no place for Object Storage credentials in any host command", () => {
    const names = new Set<string>();
    const walk = (node: unknown) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      for (const [key, value] of Object.entries(
        node as Record<string, unknown>,
      )) {
        if (key === "properties" && value && typeof value === "object") {
          for (const name of Object.keys(value)) names.add(name);
        }
        walk(value);
      }
    };
    walk(z.toJSONSchema(hostCommandSchema, { io: "input" }));
    expect(names).toContain("password");
    for (const name of names) {
      expect(name).not.toMatch(/s3|access_?key|secret_?key|bucket|endpoint/i);
    }
    // A stray S3 field in the backup target fails instead of passing through.
    const withS3 = {
      type: "ensurePostgres",
      instanceId: ID,
      version: "17",
      memoryMb: 512,
      backup: { ...BACKUP, accessKey: "AKIA", secretKey: "s3-secret" },
    };
    expect(hostCommandSchema.safeParse(withS3).success).toBe(false);
  });

  it("holds every command back from agents on an older host protocol", () => {
    expect(new Set(heldBackTypes(undefined))).toEqual(
      new Set(HOST_COMMAND_TYPES),
    );
    expect(heldBackTypes(6)).toContain("deployApp");
    expect(heldBackTypes(6)).toContain("uploadAppData");
    expect(heldBackTypes(HOST_PROTOCOL_VERSION - 1)).toContain(
      "ensurePostgres",
    );
    expect(heldBackTypes(HOST_PROTOCOL_VERSION)).toEqual([]);
  });
});
