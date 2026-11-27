import { describe, expect, it } from "vitest";

import { runCommand } from "./commands";
import { createTestContext } from "./test-context";
import { TEST_SOURCE_CONFIG_PATH, workerPostgresConf } from "./test-restore";

function worker(
  options: {
    amcheckCode?: number;
    sentinel?: string;
    restoreFails?: boolean;
  } = {},
) {
  return createTestContext({
    config: {
      mode: "test-restore",
      volumeDevice: null,
      privateNetworkCidr: null,
    },
    respond: (call) => {
      const input = call.input ?? "";
      if (
        call.args.includes("restore") &&
        call.args.some((arg) => arg.startsWith("--stanza"))
      ) {
        return options.restoreFails
          ? { code: 1, stderr: "ERROR: [028]: unable to find backup set" }
          : {
              stdout:
                "INFO: restore backup set 20261028-010000F_20261029-010000D",
            };
      }
      if (call.args.some((arg) => arg.endsWith("pg_amcheck")))
        return { code: options.amcheckCode ?? 0 };
      if (input.includes("pg_is_in_recovery")) return { stdout: "f\n" };
      if (input.includes("restore_sentinel"))
        return {
          stdout:
            options.sentinel ?? "12\t12\t2026-10-28T09:58:00.000Z\tt\tt\n",
        };
      if (input.includes("FROM pg_database"))
        return { stdout: "app\npostgres\ntemplate1\n" };
      if (input.includes("pg_stat_user_tables"))
        return { stdout: "public\torders\n" };
      if (input.includes('FROM "public"."orders"')) return { stdout: "42\n" };
      return undefined;
    },
  });
}

const command = {
  type: "testRestore" as const,
  sourceRepoConfig: "[global]\nrepo1-cipher-pass=source-cipher\n",
  sourceStanza: "main",
  targets: [
    { name: "latest", target: { type: "latest" as const } },
    {
      name: "point-in-time",
      target: { type: "time" as const, time: "2026-10-28T10:00:00.000Z" },
    },
  ],
};

describe("testRestore handler", () => {
  it("restores each target into a scratch cluster, checks it and cleans up", async () => {
    const { ctx, lines, files, calls } = worker();
    const output = await runCommand(ctx, command);
    if (output.kind !== "testRestore") throw new Error("Wrong output kind.");
    expect(output.checks).toHaveLength(2);
    const [latest, pitr] = output.checks;
    expect(latest).toMatchObject({
      name: "latest",
      ok: true,
      amcheckOk: true,
      restoredBackup: "20261028-010000F_20261029-010000D",
      sentinel: {
        rows: 12,
        maxSeq: 12,
        gapless: true,
        checksumsOk: true,
        maxWrittenAt: "2026-10-28T09:58:00.000Z",
      },
    });
    expect(latest?.tableCounts).toEqual([
      { database: "app", table: "public.orders", rows: 42 },
      { database: "postgres", table: "public.orders", rows: 42 },
    ]);
    expect(pitr?.ok).toBe(true);
    const all = lines();
    expect(
      all.some(
        (line) =>
          line.includes("--pg1-path=/var/lib/dokkr-restore/1") &&
          line.includes("--type=time"),
      ),
    ).toBe(true);
    expect(all).toContain(
      "runuser -u postgres -- /usr/lib/postgresql/17/bin/pg_amcheck -h /var/lib/dokkr-restore/0-socket -p 5433 --all --install-missing",
    );
    expect(
      all.filter((line) => line.includes("-m immediate stop")),
    ).toHaveLength(2);
    // Each scratch cluster gets a config with archiving off and no network.
    expect(workerPostgresConf({ port: 5433, socketDir: "/s" })).toContain(
      "archive_mode = off",
    );
    expect(workerPostgresConf({ port: 5433, socketDir: "/s" })).toContain(
      "listen_addresses = ''",
    );
    expect(files.has(TEST_SOURCE_CONFIG_PATH)).toBe(false);
    expect(files.has("/var/lib/dokkr-restore/0")).toBe(false);
    for (const call of calls)
      expect(call.args.join(" ")).not.toContain("source-cipher");
  });

  it("reports corruption, broken sentinels and failed restores", async () => {
    const corrupt = await runCommand(worker({ amcheckCode: 2 }).ctx, command);
    expect(corrupt.kind === "testRestore" && corrupt.checks[0]).toMatchObject({
      ok: false,
      amcheckOk: false,
      error: "pg_amcheck found corruption.",
    });

    const gaps = await runCommand(
      worker({ sentinel: "11\t12\t2026-10-28T09:58:00.000Z\tf\tt\n" }).ctx,
      command,
    );
    expect(gaps.kind === "testRestore" && gaps.checks[0]?.ok).toBe(false);

    const failed = await runCommand(
      worker({ restoreFails: true }).ctx,
      command,
    );
    expect(failed.kind === "testRestore" && failed.checks[0]).toMatchObject({
      ok: false,
    });
    expect(failed.kind === "testRestore" && failed.checks[0]?.error).toContain(
      "unable to find backup set",
    );
  });
});
