import type {
  AgentCommand,
  CommandOutput,
} from "~/features/databases/agent-protocol";
import { COMMANDS_BY_MODE } from "~/features/databases/agent-protocol";
import { POSTGRES_PORT } from "~/features/databases/databases";
import { pgDataPath } from "~/features/databases/engines/postgres/cloud-init";
import { parsePgbackrestInfo } from "~/features/databases/engines/postgres/pgbackrest";
import {
  listenAddresses,
  renderListenConf,
  renderPgHba,
  ufwRuleArgs,
} from "~/features/databases/engines/postgres/postgres-config";
import { scramSha256Verifier } from "~/features/databases/engines/postgres/scram";
import {
  alterRolePasswordStatement,
  createDatabaseStatement,
  createRoleStatement,
  databaseExistsQuery,
  grantDatabaseStatements,
  grantSchemaStatements,
  minorUpgradeSteps,
  revokePublicConnectStatement,
  roleExistsQuery,
} from "~/features/databases/engines/postgres/sql";

import type { AgentContext } from "./agent-context";
import { clusterUnit, confDir } from "./cluster";
import { psql, psqlValue } from "./psql";
import { restoreFromSource } from "./restore";
import { runChecked } from "./run-process";
import { runTestRestore } from "./test-restore";

const NONE: CommandOutput = { kind: "none" };

async function createDatabase(
  ctx: AgentContext,
  command: Extract<AgentCommand, { type: "createDatabase" }>,
): Promise<CommandOutput> {
  const exists = await psqlValue(ctx, databaseExistsQuery(command.database));
  if (exists === "0") {
    await psql(ctx, createDatabaseStatement(command.database, command.owner));
  }
  await psql(ctx, revokePublicConnectStatement(command.database));
  await psql(
    ctx,
    grantDatabaseStatements(command.database, command.owner).join(";\n"),
  );
  return NONE;
}

async function setPassword(
  ctx: AgentContext,
  input: {
    role: string;
    password: string;
    create: { createDb: boolean; createRole: boolean } | null;
  },
) {
  const verifier = scramSha256Verifier(input.password);
  const redact = [input.password, verifier];
  const exists = await psqlValue(ctx, roleExistsQuery(input.role));
  if (exists !== "0") {
    await psql(ctx, alterRolePasswordStatement(input.role, verifier), {
      redact,
    });
    return;
  }
  if (!input.create) throw new Error(`Role "${input.role}" does not exist.`);
  await psql(
    ctx,
    createRoleStatement({ role: input.role, verifier, ...input.create }),
    { redact },
  );
}

async function createUser(
  ctx: AgentContext,
  command: Extract<AgentCommand, { type: "createUser" }>,
): Promise<CommandOutput> {
  await setPassword(ctx, {
    role: command.role,
    password: command.password,
    create: { createDb: command.createDb, createRole: command.createRole },
  });
  if (command.database) {
    await psql(
      ctx,
      grantDatabaseStatements(command.database, command.role).join(";\n"),
    );
    await psql(ctx, grantSchemaStatements(command.role).join(";\n"), {
      database: command.database,
    });
  }
  return NONE;
}

async function backupNow(
  ctx: AgentContext,
  backupType: "full" | "diff" | "incr",
): Promise<CommandOutput> {
  const stanza = ctx.config.stanza;
  await runChecked(
    ctx.run,
    "runuser",
    [
      "-u",
      "postgres",
      "--",
      "pgbackrest",
      `--stanza=${stanza}`,
      `--type=${backupType}`,
      "backup",
    ],
    { timeoutMs: 24 * 60 * 60 * 1000 },
  );
  const info = await runChecked(ctx.run, "runuser", [
    "-u",
    "postgres",
    "--",
    "pgbackrest",
    `--stanza=${stanza}`,
    "--output=json",
    "info",
  ]);
  const timeline = parsePgbackrestInfo(JSON.parse(info.stdout), stanza);
  return { kind: "backup", label: timeline?.backups.at(-1)?.label ?? null };
}

export async function applyAccessConfig(
  ctx: AgentContext,
  command: Extract<AgentCommand, { type: "applyAccessConfig" }>,
): Promise<CommandOutput> {
  const addresses = listenAddresses({
    addresses: ctx.addresses(),
    privateNetworkCidr: command.privateNetworkCidr,
    publicAccess: command.publicAccess,
  });
  const dir = confDir(ctx);
  const listenPath = `${dir}/conf.d/95-listen.conf`;
  const previous = await ctx.files.read(listenPath);
  const listenConf = renderListenConf(addresses);
  await ctx.files.write(listenPath, listenConf, 0o644);
  await ctx.files.write(
    `${dir}/pg_hba.conf`,
    renderPgHba({
      privateNetworkCidr: command.privateNetworkCidr,
      publicAccess: command.publicAccess,
      allowedCidrs: command.allowedCidrs,
    }),
    0o640,
  );
  await runChecked(ctx.run, "chown", [
    "postgres:postgres",
    listenPath,
    `${dir}/pg_hba.conf`,
  ]);

  await runChecked(ctx.run, "ufw", ["--force", "reset"]);
  await runChecked(ctx.run, "ufw", ["default", "deny", "incoming"]);
  await runChecked(ctx.run, "ufw", ["default", "allow", "outgoing"]);
  for (const args of ufwRuleArgs({
    privateNetworkCidr: command.privateNetworkCidr,
    publicAccess: command.publicAccess,
    allowedCidrs: command.allowedCidrs,
    port: POSTGRES_PORT,
  })) {
    await runChecked(ctx.run, "ufw", args);
  }
  await runChecked(ctx.run, "ufw", ["--force", "enable"]);

  // listen_addresses needs a restart. pg_hba.conf needs only a reload.
  const restart = command.restart || previous !== listenConf;
  await runChecked(ctx.run, "systemctl", [
    restart ? "restart" : "reload",
    clusterUnit(ctx),
  ]);
  return { kind: "access", listenAddresses: addresses };
}

// Runs one allowlisted command. Anything else was refused by the protocol schema already;
// this checks the mode again, so a database server never runs a test restore and the reverse.
export async function runCommand(
  ctx: AgentContext,
  command: AgentCommand,
): Promise<CommandOutput> {
  const allowed: readonly string[] = COMMANDS_BY_MODE[ctx.config.mode];
  if (!allowed.includes(command.type)) {
    throw new Error(
      `Command ${command.type} is not allowed in ${ctx.config.mode} mode.`,
    );
  }
  switch (command.type) {
    case "createDatabase":
      return createDatabase(ctx, command);
    case "createUser":
      return createUser(ctx, command);
    case "rotatePassword":
      await setPassword(ctx, {
        role: command.role,
        password: command.password,
        create: null,
      });
      return NONE;
    case "restart":
      await runChecked(ctx.run, "systemctl", ["restart", clusterUnit(ctx)]);
      return NONE;
    case "backupNow":
      return backupNow(ctx, command.backupType);
    case "minorUpgrade":
      for (const [program, ...args] of minorUpgradeSteps(
        ctx.config.pgVersion,
      )) {
        if (!program) continue;
        await runChecked(ctx.run, program, args, {
          timeoutMs: 30 * 60 * 1000,
          env: { DEBIAN_FRONTEND: "noninteractive" },
        });
      }
      return NONE;
    case "applyAccessConfig":
      return applyAccessConfig(ctx, command);
    case "resizeFilesystem": {
      const device = ctx.config.volumeDevice;
      if (!device) throw new Error("This server has no data volume.");
      await runChecked(ctx.run, "resize2fs", [device]);
      return NONE;
    }
    case "restore":
      return restoreFromSource(ctx, command, pgDataPath(ctx.config.pgVersion));
    case "testRestore":
      return runTestRestore(ctx, command);
  }
}
