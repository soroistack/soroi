import type { AppDeps } from "~/features/apps/server/service";
import type { OperationContext } from "~/features/operations/server/define-operation";
import { TRPCError } from "@trpc/server";
import {
  listPostgresForPatching,
  queuePostgresPatch,
} from "~/features/app-databases/server/service";
import {
  listAppServersForPatching,
  listAppsForPatching,
  loadAppDeps,
} from "~/features/apps/server/service";
import {
  defaultCloudDeps,
  getResource,
  getResourceProvider,
} from "~/features/cloud-resources/server/service";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import {
  AUTOMATIC_REBOOT_TIME,
  compareVersions,
  parseVersion,
  POSTGRES_PRODUCT,
  POSTGRES_RESTART_SECONDS,
  postgresPatchInput,
  rebootPatchInput,
  rebootUpdates,
  releaseLineOf,
} from "~/features/patching/patching";
import { PatchEvent } from "~/features/patching/server/schema";
import { releaseLinesOf } from "~/features/patching/server/service";

function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

function notFound(what: string) {
  return new TRPCError({ code: "NOT_FOUND", message: `${what} not found.` });
}

function appList(names: string[]) {
  if (names.length === 0) return "no apps";
  const shown = names.slice(0, 5).join(", ");
  return names.length > 5 ? `${shown} and ${names.length - 5} more` : shown;
}

// The app server and its apps. Its agent must report host facts: only agents that do know the image refresh.
async function requireServer(
  ctx: OperationContext,
  serverResourceId: string | null,
) {
  const servers = await listAppServersForPatching(ctx.db, ctx.workspace.id);
  const server = servers.find((s) => s.serverResourceId === serverResourceId);
  if (!server) throw notFound("Server");
  const apps = (await listAppsForPatching(ctx.db, ctx.workspace.id)).filter(
    (app) => app.appServerId === server.id,
  );
  return { server, apps, appNames: apps.map((app) => app.name) };
}

async function resolvePostgres(ctx: OperationContext, instanceId: string) {
  const pg = (await listPostgresForPatching(ctx.db, ctx.workspace.id)).find(
    (row) => row.id === instanceId,
  );
  if (!pg) throw notFound("Shared Postgres");
  const { server, apps } = await requireServer(ctx, pg.serverResourceId);
  const appNames = apps
    .filter((app) => pg.appIds.includes(app.id))
    .map((app) => app.name);
  if (!server.host) {
    throw refuse(
      `The Soroi Deploy agent on ${server.name} updates itself first. Try again in a few minutes.`,
    );
  }
  const version = parseVersion(pg.serverVersion ?? "");
  const latest = version
    ? releaseLineOf(await releaseLinesOf(ctx.db, POSTGRES_PRODUCT), version)
        ?.latest
    : null;
  if (!version || !latest) {
    throw refuse(
      `Soroi Deploy does not know the newest Postgres ${pg.version} yet.`,
    );
  }
  if (compareVersions(version, latest) >= 0) {
    throw refuse(
      `Postgres on ${server.name} already runs ${version}, the newest ${pg.version} release.`,
    );
  }
  return { pg, server, appNames, version, latest };
}

export function createPatchOperations(deps: AppDeps = defaultCloudDeps) {
  const postgres = defineOperation({
    name: "patch.postgres",
    toolName: "apply_postgres_patch",
    description:
      "Updates a server's shared Postgres to the newest minor release of its major version (e.g. 17.6 to 17.7) and restarts it. The data stays; the apps on the server lose their database for about 10 seconds. Needs approval. Free.",
    input: postgresPatchInput,
    plan: async (ctx, input) => {
      const { pg, server, appNames, version, latest } = await resolvePostgres(
        ctx,
        input.instanceId,
      );
      return {
        summary: `Update Postgres on ${server.name} to ${latest}`,
        effects: [
          `Build the Postgres image again on the newest ${pg.version} release: ${version} → ${latest}`,
          `Restart Postgres on ${server.name}. About ${POSTGRES_RESTART_SECONDS} s without a database for ${pg.appCount === 1 ? "1 app" : `${pg.appCount} apps`}: ${appList(appNames)}`,
          "The data stays as it is. No dump or restore",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: {
          type: "server",
          id: server.serverResourceId,
          label: server.name,
        },
      };
    },
    execute: async (ctx, input) => {
      const { pg, server, version, latest } = await resolvePostgres(
        ctx,
        input.instanceId,
      );
      const loaded = await loadAppDeps(deps);
      const queued = await queuePostgresPatch(
        ctx.db,
        {
          workspaceId: ctx.workspace.id,
          instanceId: pg.id,
          planId: ctx.planId,
        },
        loaded.box,
      );
      if (!queued) throw refuse(`Postgres on ${server.name} is not ready.`);
      await ctx.db
        .insert(PatchEvent)
        .values({
          workspaceId: ctx.workspace.id,
          key: `postgres:${ctx.planId}`,
          kind: "postgres",
          mode: "confirmed",
          status: "running",
          appServerId: server.id,
          serverResourceId: server.serverResourceId,
          target: latest,
          summary: `Postgres on ${server.name}: ${version} → ${latest}`,
          at: loaded.now(),
        })
        .onConflictDoNothing({ target: PatchEvent.key });
      return { instanceId: pg.id, from: version, to: latest };
    },
  });

  const reboot = defineOperation({
    name: "patch.reboot",
    toolName: "restart_server_for_updates",
    description: `Restarts an app server through its operating system to load installed updates, e.g. a new kernel. Only for servers that report a needed restart. The apps are down for about a minute. Without it the server restarts by itself at ${AUTOMATIC_REBOOT_TIME}. Needs approval. Free.`,
    input: rebootPatchInput,
    plan: async (ctx, input) => {
      const { server, appNames } = await requireServer(ctx, input.serverId);
      if (!server.host?.rebootRequired) {
        throw refuse(`${server.name} does not need a restart.`);
      }
      const what = rebootUpdates(server.host);
      return {
        summary: `Restart ${server.name} to load installed updates`,
        effects: [
          `Restart ${server.name} through its operating system${what ? ` to load ${what}` : ""}`,
          `About 1 min of downtime for ${appList(appNames)}. Apps and Postgres start again by themselves`,
          `Without this, ${server.name} restarts by itself at ${AUTOMATIC_REBOOT_TIME} UTC`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: {
          type: "server",
          id: server.serverResourceId,
          label: server.name,
        },
      };
    },
    execute: async (ctx, input) => {
      const { server } = await requireServer(ctx, input.serverId);
      const row = await getResource(
        ctx.db,
        ctx.workspace.id,
        "server",
        input.serverId,
      );
      if (!row) throw notFound("Server");
      const provider = await getResourceProvider(ctx.db, row, deps);
      const action = await provider.runPowerCommand(
        Number(row.hetznerId),
        "reboot",
      );
      await ctx.trackActions(row.hetznerProjectId, [
        { id: action.id, command: action.command },
      ]);
      const loaded = await loadAppDeps(deps);
      await ctx.db
        .insert(PatchEvent)
        .values({
          workspaceId: ctx.workspace.id,
          key: `reboot:${ctx.planId}`,
          kind: "reboot",
          mode: "confirmed",
          status: "applied",
          appServerId: server.id,
          serverResourceId: server.serverResourceId,
          summary: `Restarted ${server.name} to load installed updates`,
          packages: (server.host?.rebootPackages ?? []).map((name) => ({
            name,
            from: null,
            to: "",
          })),
          at: loaded.now(),
        })
        .onConflictDoNothing({ target: PatchEvent.key });
      return { serverId: input.serverId, name: server.name };
    },
  });

  return { postgres, reboot };
}

export const patchOperations = createPatchOperations();
