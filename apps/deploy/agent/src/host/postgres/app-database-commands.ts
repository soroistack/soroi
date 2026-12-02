import type {
  HostCommand,
  HostCommandOutput,
} from "~/features/apps/host-protocol";
import {
  accessRoleStateQuery,
  createAppRoleStatement,
  createOwnedDatabaseStatement,
  dropDatabaseStatement,
  dropRoleStatement,
  endRoleSessionsStatement,
  grantDatabaseAccessStatement,
  limitAccessRoleStatement,
  lockDatabaseStatement,
  releaseOwnedStatement,
  revokeDatabaseAccessStatement,
} from "~/features/app-databases/engine/shared-postgres";
import { scramSha256Verifier } from "~/features/databases/engines/postgres/scram";
import {
  alterRolePasswordStatement,
  databaseExistsQuery,
  quoteLiteral,
  roleExistsQuery,
} from "~/features/databases/engines/postgres/sql";

import type { PgCtx } from "./postgres-exec";
import { containerPsql, containerPsqlValue } from "./postgres-exec";

type Command<T extends HostCommand["type"]> = Extract<HostCommand, { type: T }>;

const NONE: HostCommandOutput = { kind: "none" };

function ownerQuery(database: string) {
  return `SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = ${quoteLiteral(database)}`;
}

// The role owns its database and nothing else. Safe to repeat: an existing role gets the new password.
export async function createAppDatabase(
  ctx: PgCtx,
  command: Command<"createAppDatabase">,
): Promise<HostCommandOutput> {
  const verifier = scramSha256Verifier(command.password);
  const redact = [command.password, verifier];
  const roleExists = await containerPsqlValue(
    ctx,
    roleExistsQuery(command.role),
  );
  await containerPsql(
    ctx,
    roleExists === "0"
      ? createAppRoleStatement(command.role, verifier)
      : alterRolePasswordStatement(command.role, verifier),
    { redact },
  );
  const exists = await containerPsqlValue(
    ctx,
    databaseExistsQuery(command.database),
  );
  if (exists === "0") {
    await containerPsql(
      ctx,
      createOwnedDatabaseStatement(command.database, command.role),
    );
  } else {
    const owner = await containerPsqlValue(ctx, ownerQuery(command.database));
    if (owner !== command.role) {
      throw new Error(
        `Database "${command.database}" already exists and belongs to another role.`,
      );
    }
  }
  await containerPsql(ctx, lockDatabaseStatement(command.database));
  return NONE;
}

// Drops the database even while the app is connected. The role goes after its last database.
export async function dropAppDatabase(
  ctx: PgCtx,
  command: Command<"dropAppDatabase">,
): Promise<HostCommandOutput> {
  await containerPsql(ctx, dropDatabaseStatement(command.database));
  if (command.role) await containerPsql(ctx, dropRoleStatement(command.role));
  return NONE;
}

export async function rotateAppDatabasePassword(
  ctx: PgCtx,
  command: Command<"rotateAppDatabasePassword">,
): Promise<HostCommandOutput> {
  const verifier = scramSha256Verifier(command.password);
  const exists = await containerPsqlValue(ctx, roleExistsQuery(command.role));
  if (exists === "0") throw new Error(`Role "${command.role}" does not exist.`);
  await containerPsql(ctx, alterRolePasswordStatement(command.role, verifier), {
    redact: [command.password, verifier],
  });
  return NONE;
}

// Dokkr checks the role name too. This check also sees roles that Dokkr does not know.
async function accessRoleState(ctx: PgCtx, role: string) {
  const state = await containerPsqlValue(ctx, accessRoleStateQuery(role));
  if (state === "superuser") throw new Error(`Role "${role}" is a superuser.`);
  if (state === "owner") {
    throw new Error(`Role "${role}" owns a database. Use another role name.`);
  }
  return state;
}

export async function grantDatabaseAccess(
  ctx: PgCtx,
  command: Command<"grantDatabaseAccess">,
): Promise<HostCommandOutput> {
  const exists = await containerPsqlValue(
    ctx,
    databaseExistsQuery(command.database),
  );
  if (exists === "0") {
    throw new Error(`Database "${command.database}" does not exist.`);
  }
  const state = await accessRoleState(ctx, command.role);
  const verifier = scramSha256Verifier(command.password);
  const redact = [command.password, verifier];
  if (state === null) {
    await containerPsql(ctx, createAppRoleStatement(command.role, verifier), {
      redact,
    });
  } else {
    await containerPsql(
      ctx,
      alterRolePasswordStatement(command.role, verifier),
      { redact },
    );
    await containerPsql(ctx, limitAccessRoleStatement(command.role));
  }
  await containerPsql(
    ctx,
    grantDatabaseAccessStatement(
      command.database,
      command.role,
      command.allowCreate,
    ),
  );
  return NONE;
}

// Safe to repeat: a role that is gone already counts as done.
export async function revokeDatabaseAccess(
  ctx: PgCtx,
  command: Command<"revokeDatabaseAccess">,
): Promise<HostCommandOutput> {
  if ((await accessRoleState(ctx, command.role)) === null) return NONE;
  await containerPsql(ctx, endRoleSessionsStatement(command.role));
  const exists = await containerPsqlValue(
    ctx,
    databaseExistsQuery(command.database),
  );
  if (exists !== "0") {
    const owner = await containerPsqlValue(ctx, ownerQuery(command.database));
    if (!owner) throw new Error(`Database "${command.database}" has no owner.`);
    await containerPsql(ctx, releaseOwnedStatement(command.role, owner), {
      database: command.database,
    });
    await containerPsql(
      ctx,
      revokeDatabaseAccessStatement(command.database, command.role),
    );
  }
  await containerPsql(ctx, dropRoleStatement(command.role));
  return NONE;
}
