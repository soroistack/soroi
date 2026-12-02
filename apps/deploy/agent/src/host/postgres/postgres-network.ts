import {
  HOST_PATHS,
  POSTGRES_CONTAINER,
  renderSharedPgHba,
} from "~/features/app-databases/engine/shared-postgres";

import type { PgCtx } from "./postgres-exec";
import { runChecked } from "../../run-process";
import { isAppNetwork } from "../app-network";
import { containerPsql, writeOwned } from "./postgres-exec";

const PG_HBA_PATH = `${HOST_PATHS.conf}/pg_hba.conf`;

// True when the file changed. Instances from before app networks allowed only the dokkr subnets.
export async function writeSharedPgHba(ctx: PgCtx) {
  const content = renderSharedPgHba();
  if ((await ctx.files.read(PG_HBA_PATH)) === content) return false;
  await writeOwned(ctx, PG_HBA_PATH, content);
  return true;
}

// Null when the server has no shared Postgres.
async function inspectPostgres(ctx: PgCtx) {
  const result = await ctx.run("docker", [
    "inspect",
    "--type",
    "container",
    "--format",
    "{{.State.Running}}|{{json .NetworkSettings.Networks}}",
    POSTGRES_CONTAINER,
  ]);
  if (result.code !== 0) return null;
  const [running = "", networks = "null"] = result.stdout.trim().split("|");
  const parsed = JSON.parse(networks) as Record<string, unknown> | null;
  return { running: running === "true", networks: Object.keys(parsed ?? {}) };
}

export async function postgresAppNetworks(ctx: PgCtx) {
  return ((await inspectPostgres(ctx))?.networks ?? []).filter(isAppNetwork);
}

// A network removed in the meantime only loses its app's database access.
export async function joinNetwork(ctx: PgCtx, network: string) {
  const result = await ctx.run("docker", [
    "network",
    "connect",
    network,
    POSTGRES_CONTAINER,
  ]);
  if (result.code !== 0) {
    ctx.log(
      `Could not connect ${POSTGRES_CONTAINER} to ${network}: ${result.stderr.trim()}`,
    );
  }
}

// Postgres joins the network of an app with a database and leaves the network of an app without
// one. Other apps never share a network with it, so they cannot reach its port.
export async function linkPostgres(
  ctx: PgCtx,
  input: { network: string; wanted: boolean },
) {
  const postgres = await inspectPostgres(ctx);
  if (!postgres) return;
  const attached = postgres.networks.includes(input.network);
  if (!input.wanted) {
    if (attached) {
      await runChecked(ctx.run, "docker", [
        "network",
        "disconnect",
        input.network,
        POSTGRES_CONTAINER,
      ]);
    }
    return;
  }
  // A stopped Postgres reads the file when it starts.
  if ((await writeSharedPgHba(ctx)) && postgres.running) {
    await containerPsql(ctx, "SELECT pg_reload_conf()");
  }
  if (!attached) {
    await runChecked(ctx.run, "docker", [
      "network",
      "connect",
      input.network,
      POSTGRES_CONTAINER,
    ]);
  }
}
