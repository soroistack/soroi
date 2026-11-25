import type { LoadedDatabaseDeps } from "~/features/app-databases/server/service";
import type {
  AppMoveStatus,
  MoveDecision,
  MoveFacts,
  MovePhase,
} from "~/features/apps/app-move";
import type { LoadedAppDeps } from "~/features/apps/server/app-deps";
import type { AppRow } from "~/features/apps/server/deployments";
import type { MoveFileStore } from "~/features/apps/server/move-files";
import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { Actor } from "~/features/operations/operations";
import type {
  ExecuteContext,
  OperationContext,
} from "~/features/operations/server/define-operation";
import type { OperationRegistry } from "~/features/operations/server/registry";
import type { DbOrTx } from "~/platform/db";
import type { Clock } from "~/providers/hetzner/clock";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  formatMb,
  postgresHeadroom,
} from "~/features/app-databases/app-databases";
import {
  decideMove,
  isSwitched,
  MOVE_PHASE_LABELS,
  movePhases,
  OPEN_MOVE_STATUSES,
} from "~/features/apps/app-move";
import { ACTIVE_DEPLOYMENT_STATUSES, shortSha } from "~/features/apps/apps";
import { requireAppServer } from "~/features/apps/server/app-servers";
import { queueDeployment } from "~/features/apps/server/deployments";
import { addressesOf } from "~/features/apps/server/domains";
import { sealHostCommand } from "~/features/apps/server/host-commands";
import { openMoveOf } from "~/features/apps/server/move-gate";
import { queueRoutes } from "~/features/apps/server/routes";
import {
  App,
  AppDomain,
  AppMove,
  AppServer,
  Deployment,
} from "~/features/apps/server/schema";
import { getResource } from "~/features/cloud-resources/server/service";
import { generatePassword } from "~/features/databases/engines/postgres/scram";
import { enqueueSealedCommand } from "~/features/databases/server/agent-commands";
import { AgentCommand } from "~/features/databases/server/schema";
import { readZoneRecordSets } from "~/features/dns/server/service";
import { getWorkspaceRow } from "~/features/workspaces/server/service";
import { generateToken, hashToken } from "~/platform/encryption";
import { systemClock } from "~/providers/hetzner/clock";

export type MoveRow = typeof AppMove.$inferSelect;

// The first host protocol with exportAppData, importAppData, removeAppData and removePostgres.
const MOVE_HOST_PROTOCOL = 5;
type ServerRow = CloudResourceRow<"server">;

export interface MoveDeps {
  loaded: LoadedAppDeps;
  // Needed only to start a shared Postgres on the new server (its backup account).
  databases?: LoadedDatabaseDeps;
  files?: MoveFileStore;
}

// Loaded on use: app-databases imports this feature's service.
const appDatabases = () => import("~/features/app-databases/server/service");

function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

async function filesOf(deps: MoveDeps) {
  if (deps.files) return deps.files;
  const { defaultMoveFileStore } =
    await import("~/features/apps/server/move-files");
  return defaultMoveFileStore();
}

async function serverName(db: DbOrTx, workspaceId: string, id: string | null) {
  if (!id) return "a deleted server";
  return (
    (await getResource(db, workspaceId, "server", id))?.name ??
    "a deleted server"
  );
}

function ipsOf(server: ServerRow) {
  const { ipv4, ipv6 } = addressesOf(server);
  return [ipv4, ipv6].filter((ip): ip is string => ip !== null);
}

function ipLine(server: ServerRow) {
  const { ipv4 } = addressesOf(server);
  return ipv4 ? ` (${ipv4})` : "";
}

// The version a move deploys on the new server: the commit or image of the live deployment.
// Rollbacks and env restarts carry their source along, so no chain needs following.
async function liveSourceOf(db: DbOrTx, app: AppRow) {
  if (!app.currentDeploymentId) return null;
  const [live] = await db
    .select()
    .from(Deployment)
    .where(eq(Deployment.id, app.currentDeploymentId));
  if (!live) return null;
  if (live.sourceKind === "git") {
    if (!live.commitSha) return null;
    return {
      kind: "git" as const,
      branch: live.branch,
      commitSha: live.commitSha,
      commitMessage: live.commitMessage,
      commitAuthor: live.commitAuthor,
    };
  }
  if (live.sourceImage) {
    return { kind: "image" as const, image: live.sourceImage };
  }
  if (live.rollbackOfId) {
    const [origin] = await db
      .select({ sourceImage: Deployment.sourceImage })
      .from(Deployment)
      .where(eq(Deployment.id, live.rollbackOfId));
    if (origin?.sourceImage) {
      return { kind: "image" as const, image: origin.sourceImage };
    }
  }
  return null;
}

async function ownedApp(db: DbOrTx, workspaceId: string, appId: string) {
  const [app] = await db
    .select()
    .from(App)
    .where(
      and(
        eq(App.id, appId),
        eq(App.workspaceId, workspaceId),
        isNull(App.deletedAt),
      ),
    );
  if (!app)
    throw new TRPCError({ code: "NOT_FOUND", message: "App not found." });
  return app;
}

async function latestOpenMove(db: DbOrTx, appId: string) {
  const open = await openMoveOf(db, appId);
  if (!open) return null;
  const [row] = await db.select().from(AppMove).where(eq(AppMove.id, open.id));
  return row ?? null;
}

// Everything the plan and the start of a move check. Throws the refusal the person reads.
async function resolveMove(
  ctx: OperationContext,
  input: { appId: string; serverId: string },
) {
  const { db, workspace } = ctx;
  const app = await ownedApp(db, workspace.id, input.appId);
  if (!app.appServerId || !app.serverResourceId) {
    throw refuse(`App "${app.name}" has no server.`);
  }
  const open = await latestOpenMove(db, app.id);
  if (open && open.status !== "failed") {
    throw refuse(`App "${app.name}" is already moving.`);
  }
  if (open) {
    if (open.targetServerResourceId !== input.serverId) {
      throw refuse(
        `App "${app.name}" has a move to server "${await serverName(db, workspace.id, open.targetServerResourceId)}" that did not finish. Retry that move first.`,
      );
    }
    return { kind: "retry" as const, app, move: open };
  }
  const { server: target, appServer } = await requireAppServer(
    db,
    workspace.id,
    input.serverId,
  );
  if (appServer.id === app.appServerId) {
    throw refuse(`App "${app.name}" already runs on server "${target.name}".`);
  }
  if (appServer.status !== "ready") {
    throw refuse(
      `App server "${target.name}" is still setting up. Try again when it is ready.`,
    );
  }
  const source = await getResource(
    db,
    workspace.id,
    "server",
    app.serverResourceId,
  );
  if (!source) throw refuse(`The server of app "${app.name}" is gone.`);
  // An older agent cannot run the copy commands. They would wait while the app is down.
  const agents = await db
    .select({ id: AppServer.id, hostProtocol: AppServer.hostProtocol })
    .from(AppServer)
    .where(inArray(AppServer.id, [app.appServerId, appServer.id]));
  for (const agent of agents) {
    if ((agent.hostProtocol ?? 0) < MOVE_HOST_PROTOCOL) {
      const name = agent.id === appServer.id ? target.name : source.name;
      throw refuse(
        `The Dokkr agent on server "${name}" is too old to move apps. It updates itself after Dokkr's next deploy. Try again then.`,
      );
    }
  }
  const [active] = await db
    .select({ number: Deployment.number })
    .from(Deployment)
    .where(
      and(
        eq(Deployment.appId, app.id),
        inArray(Deployment.status, ["queued", ...ACTIVE_DEPLOYMENT_STATUSES]),
      ),
    )
    .limit(1);
  if (active) {
    throw refuse(
      `Deployment #${active.number} of app "${app.name}" is still running. Move the app when it is done.`,
    );
  }
  const live = await liveSourceOf(db, app);
  if (app.currentDeploymentId && !live) {
    throw refuse(
      `Dokkr cannot tell which version of app "${app.name}" runs now. Deploy it once, then move it.`,
    );
  }

  const databases = await appDatabases();
  const { own, copies } = await databases.movableDatabaseOf(db, app.id);
  if (copies.length > 0) {
    throw refuse(
      `App "${app.name}" has restored copies (${copies.map((row) => row.name).join(", ")}). Remove them first: a move takes only the app's own database.`,
    );
  }
  if (own && own.status !== "ready") {
    throw refuse(`The database of app "${app.name}" is not ready.`);
  }
  const targetMb = Math.round(target.data.serverType.memoryGb * 1024);
  let database = null;
  if (own) {
    // Checks the memory of Postgres and the app together, and the locked backup bucket.
    database = await databases.planDatabaseMove(db, {
      workspaceId: workspace.id,
      appName: app.name,
      appSlug: app.slug,
      appMemoryMb: app.memoryMb,
      appServerId: appServer.id,
      serverResourceId: target.id,
    });
  } else {
    const { appServerMemory } = await import("~/features/apps/server/service");
    const headroom = postgresHeadroom({
      serverMemoryMb: targetMb,
      apps: [
        ...(await appServerMemory(db, appServer.id)),
        { memoryLimitMb: app.memoryMb, usedMb: null },
      ],
      postgresMb: (await databases.postgresMemoryOf(db, appServer.id)) ?? 0,
    });
    if (!headroom.fits) {
      throw refuse(
        `Server "${target.name}" has ${formatMb(headroom.totalMb)} of memory. Its apps use ${formatMb(headroom.appsMb)}, the system keeps ${formatMb(headroom.systemMb)}${headroom.postgresMb > 0 ? `, its Postgres ${formatMb(headroom.postgresMb)}` : ""}, and app "${app.name}" needs ${formatMb(app.memoryMb)}. Resize the server or lower the app's memory limit.`,
      );
    }
  }
  const domains = await db
    .select()
    .from(AppDomain)
    .where(eq(AppDomain.appId, app.id));
  return {
    kind: "new" as const,
    app,
    source,
    target,
    sourceAppServerId: app.appServerId,
    targetAppServerId: appServer.id,
    live,
    own,
    database,
    sourceEmptyAfter: own
      ? await databases.instanceEmptyWithout(db, own.id)
      : false,
    domains,
  };
}

type NewMove = Extract<
  Awaited<ReturnType<typeof resolveMove>>,
  { kind: "new" }
>;

function dnsLines(found: NewMove) {
  const target = addressesOf(found.target);
  const source = addressesOf(found.source);
  const lines: string[] = [];
  for (const domain of found.domains) {
    if (domain.dnsMode === "orbit" && domain.managedRecords.length > 0) {
      lines.push(
        `Point the DNS records Dokkr made for ${domain.domain} at the new server: ${[target.ipv4, target.ipv6].filter(Boolean).join(" and ")}`,
      );
    } else {
      lines.push(
        `${domain.domain} uses your own DNS: change its A record from ${source.ipv4 ?? "the old server"} to ${target.ipv4 ?? "the new server's IP"}${source.ipv6 && target.ipv6 ? `, and its AAAA record, if it has one, from ${source.ipv6} to ${target.ipv6}` : ""}. Until you do, visitors reach the old server, which no longer serves the app`,
      );
    }
  }
  return lines;
}

function moveEffects(found: NewMove) {
  const { app, source, target, database, own, live } = found;
  const data = own !== null || app.dataPath !== null;
  const from = `"${source.name}"${ipLine(source)}`;
  const to = `"${target.name}"${ipLine(target)}`;
  const deployLine = !live
    ? "The app has no deploy yet, so nothing starts on the new server"
    : live.kind === "git"
      ? `Build commit ${shortSha(live.commitSha)} on ${to} and start it. It must pass its health check on ${app.healthCheckPath}`
      : `Pull ${live.image} on ${to} and start it. It must pass its health check on ${app.healthCheckPath}`;
  return [
    `Move app "${app.name}" from server ${from} to server ${to}`,
    ...(database && own
      ? [
          database.instance
            ? `Use the shared Postgres ${database.instance.version} on "${target.name}"`
            : `Start a shared Postgres on "${target.name}" with at most ${formatMb(database.postgresMb)} of memory`,
          `Create database "${database.name}" and role "${database.name}" there with a new password. Dokkr updates DATABASE_URL and the PG* variables and shows the new password once on the app page`,
        ]
      : []),
    ...(data && live
      ? [
          `Stop the app on "${source.name}". It is down from here until it runs on "${target.name}"${live.kind === "git" ? ", including the build there" : ""}, usually a few minutes`,
        ]
      : data
        ? []
        : [
            `The app keeps running on "${source.name}" until "${target.name}" serves it`,
          ]),
    ...(own
      ? [
          `Copy database "${own.name}": "${source.name}" dumps it, encrypts it and sends it through Dokkr; "${target.name}" restores it. Dokkr deletes the encrypted file after the move`,
        ]
      : []),
    ...(app.dataPath
      ? [
          `Copy the persistent folder ${app.dataPath} the same way, encrypted through Dokkr`,
        ]
      : []),
    deployLine,
    ...(found.domains.length > 0
      ? [
          `Then serve ${found.domains.map((domain) => domain.domain).join(", ")} from "${target.name}" with automatic certificates, and stop serving ${found.domains.length === 1 ? "it" : "them"} on "${source.name}"`,
          ...dnsLines(found),
        ]
      : []),
    `Remove the app from "${source.name}": its container and images${app.dataPath ? ", its persistent folder" : ""}${own ? ` and database "${own.name}" with its role` : ""}`,
    ...(found.sourceEmptyAfter
      ? [
          `Remove the shared Postgres on "${source.name}": no other database is on it. Its backups stay for their retention, then Dokkr deletes them`,
        ]
      : []),
    `If anything fails before the domains move, Dokkr starts the app on "${source.name}" again and removes what it made on "${target.name}"`,
    "A deploy that arrives during the move waits and is then replaced by the move's own deploy. Deploy again afterwards to get it",
    "Free.",
  ];
}

function retryEffects(move: MoveRow, app: AppRow) {
  return move.phase === "rollback"
    ? [
        `Start app "${app.name}" on its old server again. The move to the new server stopped and is undone`,
        `Last error: ${move.error ?? "unknown"}`,
      ]
    : [
        `Finish moving app "${app.name}": ${MOVE_PHASE_LABELS[move.phase].toLowerCase()}, then the remaining steps`,
        "The app already runs on the new server and its domains point there",
        `Last error: ${move.error ?? "unknown"}`,
      ];
}

export async function planMove(
  ctx: OperationContext,
  input: { appId: string; serverId: string },
) {
  const found = await resolveMove(ctx, input);
  const subject = {
    type: "app" as const,
    id: found.app.id,
    label: found.app.name,
  };
  if (found.kind === "retry") {
    return {
      summary: `Retry the move of app "${found.app.name}"`,
      effects: [...retryEffects(found.move, found.app), "Free."],
      subject,
    };
  }
  return {
    summary: `Move app "${found.app.name}" to server "${found.target.name}"`,
    effects: moveEffects(found),
    subject,
  };
}

// The operation's execute: records the move and runs its first phase. The driver does the rest.
export async function startMove(
  ctx: ExecuteContext,
  input: { appId: string; serverId: string },
  deps: MoveDeps,
) {
  const found = await resolveMove(ctx, input);
  const now = deps.loaded.now();
  if (found.kind === "retry") {
    const status: AppMoveStatus =
      found.move.phase === "rollback" ? "rolling_back" : "running";
    const [move] = await ctx.db
      .update(AppMove)
      .set({ status, error: null })
      .where(eq(AppMove.id, found.move.id))
      .returning();
    if (!move) throw new Error("The move disappeared.");
    await ctx.db.transaction(async (tx) => {
      if (move.phase === "rollback") {
        await startRollback(tx, move, move.error ?? "Retried.", deps);
      } else {
        await enterPhase(tx, move, move.phase, deps);
      }
    });
    await advanceMove(ctx.db, move.id, deps);
    return { moveId: move.id, appId: found.app.id, retried: true };
  }
  const phases = movePhases({
    database: found.own !== null,
    volume: found.app.dataPath !== null,
    deployed: found.live !== null,
  });
  const first = phases[0];
  if (!first) throw new Error("A move has no phases.");
  const [move] = await ctx.db
    .insert(AppMove)
    .values({
      workspaceId: ctx.workspace.id,
      appId: found.app.id,
      planId: ctx.planId,
      actor: ctx.actor,
      sourceAppServerId: found.sourceAppServerId,
      sourceServerResourceId: found.source.id,
      targetAppServerId: found.targetAppServerId,
      targetServerResourceId: found.target.id,
      status: "running",
      phase: first,
      phases,
      phaseStartedAt: now,
      sourceDatabaseId: found.own?.id ?? null,
      sourceDeploymentId: found.app.currentDeploymentId,
      volume: found.app.dataPath !== null,
    })
    .returning();
  if (!move) throw new Error("Move insert returned no row.");
  await runGuarded(ctx.db, move.id, first, deps, (tx, row) =>
    enterPhase(tx, row, first, deps),
  );
  await advanceMove(ctx.db, move.id, deps);
  return {
    moveId: move.id,
    appId: found.app.id,
    from: found.source.name,
    to: found.target.name,
    retried: false,
  };
}

// ---- The driver --------------------------------------------------------------------------

async function commandsOf(db: DbOrTx, ids: string[]) {
  if (ids.length === 0) return [];
  return db
    .select({
      id: AgentCommand.id,
      status: AgentCommand.status,
      error: AgentCommand.error,
      result: AgentCommand.result,
    })
    .from(AgentCommand)
    .where(inArray(AgentCommand.id, ids));
}

async function factsOf(
  db: DbOrTx,
  move: MoveRow,
  now: Date,
): Promise<MoveFacts> {
  const rows = await commandsOf(db, move.waitingFor);
  const commands = move.waitingFor.map((id) => {
    const row = rows.find((entry) => entry.id === id);
    return row
      ? { status: row.status, error: row.error }
      : { status: "failed" as const, error: "The command is gone." };
  });
  let deployment: MoveFacts["deployment"] = null;
  if (move.phase === "deploy" && move.deploymentId) {
    const [row] = await db
      .select({ status: Deployment.status, error: Deployment.error })
      .from(Deployment)
      .where(eq(Deployment.id, move.deploymentId));
    deployment = row ?? { status: "failed", error: "The deployment is gone." };
  }
  let target: MoveFacts["target"] = { database: null, instance: null };
  if (move.phase === "prepare_target" && move.targetDatabaseId) {
    const { targetDatabaseState } = await appDatabases();
    target = await targetDatabaseState(db, move.targetDatabaseId);
  }
  return {
    status: move.status,
    phase: move.phase,
    phases: move.phases,
    // The deploy phase waits on the deployment, which settles its own command.
    commands: move.phase === "deploy" ? [] : commands,
    deployment,
    target,
    phaseAgeMs: now.getTime() - move.phaseStartedAt.getTime(),
  };
}

async function queue(
  db: DbOrTx,
  move: MoveRow,
  appServerId: string | null,
  command: Parameters<typeof sealHostCommand>[0],
  deps: MoveDeps,
) {
  if (!appServerId) throw new Error("A server of the move is gone.");
  const row = await enqueueSealedCommand(db, {
    target: { appServerId },
    type: command.type,
    payload: sealHostCommand(command, deps.loaded.box),
    planId: move.planId,
  });
  return row.id;
}

async function appOf(db: DbOrTx, move: MoveRow) {
  const [app] = await db.select().from(App).where(eq(App.id, move.appId));
  if (!app) throw new Error("The app of the move is gone.");
  return app;
}

async function setPhase(
  db: DbOrTx,
  move: MoveRow,
  phase: MovePhase,
  patch: Partial<typeof AppMove.$inferInsert>,
  deps: MoveDeps,
) {
  await db
    .update(AppMove)
    .set({
      phase,
      phaseStartedAt: deps.loaded.now(),
      waitingFor: [],
      ...patch,
    })
    .where(eq(AppMove.id, move.id));
}

function userIdOf(actor: Actor) {
  return actor.type === "system" ? null : actor.userId;
}

// Starts one phase: queues its commands and records what it waits for.
async function enterPhase(
  db: DbOrTx,
  move: MoveRow,
  phase: MovePhase,
  deps: MoveDeps,
) {
  const app = await appOf(db, move);
  const { box } = deps.loaded;
  switch (phase) {
    case "prepare_target": {
      if (!move.targetAppServerId || !move.targetServerResourceId) {
        throw new Error("The new server is gone.");
      }
      const databases = await appDatabases();
      const loaded = deps.databases ?? (await databases.loadDatabaseDeps({}));
      const prepared = await databases.prepareDatabaseOnTarget(
        db,
        {
          workspaceId: move.workspaceId,
          appName: app.name,
          appSlug: app.slug,
          appMemoryMb: app.memoryMb,
          appServerId: move.targetAppServerId,
          serverResourceId: move.targetServerResourceId,
          planId: move.planId,
        },
        loaded,
      );
      await setPhase(
        db,
        move,
        phase,
        {
          targetDatabaseId: prepared.databaseId,
          createdTargetInstance: prepared.createdInstance,
          waitingFor: [prepared.commandId],
        },
        deps,
      );
      return;
    }
    case "stop_source": {
      const id = await queue(
        db,
        move,
        move.sourceAppServerId,
        { type: "stopApp", appSlug: app.slug },
        deps,
      );
      await setPhase(
        db,
        move,
        phase,
        { stoppedSource: true, waitingFor: [id] },
        deps,
      );
      return;
    }
    case "export": {
      const token = generateToken("omv");
      const passphrase = generatePassword();
      const names = move.sourceDatabaseId
        ? await (
            await appDatabases()
          ).databaseNamesOf(db, move.sourceDatabaseId)
        : null;
      const id = await queue(
        db,
        move,
        move.sourceAppServerId,
        {
          type: "exportAppData",
          moveId: move.id,
          appSlug: app.slug,
          database: names?.name ?? null,
          volume: move.volume,
          transferToken: token,
          passphrase,
        },
        deps,
      );
      await setPhase(
        db,
        move,
        phase,
        {
          encryptedPassphrase: box.encrypt(passphrase),
          uploadTokenHash: hashToken(token),
          waitingFor: [id],
        },
        deps,
      );
      return;
    }
    case "import": {
      const [exported] = await commandsOf(db, move.waitingFor);
      const sizes = exported?.result as
        | {
            kind?: string;
            databaseBytes?: number | null;
            volumeBytes?: number | null;
          }
        | null
        | undefined;
      if (!move.encryptedPassphrase)
        throw new Error("The move has no passphrase.");
      const token = generateToken("omv");
      const names = move.targetDatabaseId
        ? await (
            await appDatabases()
          ).databaseNamesOf(db, move.targetDatabaseId)
        : null;
      const id = await queue(
        db,
        move,
        move.targetAppServerId,
        {
          type: "importAppData",
          moveId: move.id,
          appSlug: app.slug,
          database: names ? { name: names.name, owner: names.role } : null,
          volume: move.volume,
          transferToken: token,
          passphrase: box.decrypt(move.encryptedPassphrase),
        },
        deps,
      );
      await setPhase(
        db,
        move,
        phase,
        {
          downloadTokenHash: hashToken(token),
          databaseBytes:
            sizes?.kind === "appData" ? (sizes.databaseBytes ?? null) : null,
          volumeBytes:
            sizes?.kind === "appData" ? (sizes.volumeBytes ?? null) : null,
          waitingFor: [id],
        },
        deps,
      );
      return;
    }
    case "deploy": {
      // The gate in advanceQueue lets deploys through once the phase is "deploy".
      await setPhase(db, move, phase, {}, deps);
      if (move.sourceDatabaseId && move.targetDatabaseId) {
        await (
          await appDatabases()
        ).switchAppDatabase(
          db,
          {
            appId: app.id,
            sourceDatabaseId: move.sourceDatabaseId,
            targetDatabaseId: move.targetDatabaseId,
            actor: move.actor,
            now: deps.loaded.now(),
          },
          box,
        );
      }
      await db
        .update(App)
        .set({
          appServerId: move.targetAppServerId,
          serverResourceId: move.targetServerResourceId,
        })
        .where(eq(App.id, app.id));
      const live = await liveSourceOf(db, app);
      if (!live) return;
      const outcome = await queueDeployment(
        db,
        {
          appId: app.id,
          trigger: "move",
          sourceKind: live.kind,
          ...(live.kind === "git"
            ? {
                branch: live.branch,
                commitSha: live.commitSha,
                commitMessage: live.commitMessage,
                commitAuthor: live.commitAuthor,
              }
            : { sourceImage: live.image }),
          userId: userIdOf(move.actor),
          planId: move.planId,
        },
        { box, now: deps.loaded.now() },
      );
      if (!outcome.deployment) throw new Error("The app is gone.");
      await db
        .update(AppMove)
        .set({ deploymentId: outcome.deployment.id })
        .where(eq(AppMove.id, move.id));
      return;
    }
    case "switch": {
      if (!move.targetAppServerId || !move.sourceAppServerId) {
        throw new Error("A server of the move is gone.");
      }
      const target = await queueRoutes(
        db,
        move.targetAppServerId,
        box,
        move.planId,
      );
      const source = await queueRoutes(
        db,
        move.sourceAppServerId,
        box,
        move.planId,
      );
      await setPhase(
        db,
        move,
        phase,
        { waitingFor: [target.id, source.id] },
        deps,
      );
      return;
    }
    case "cleanup": {
      await setPhase(db, move, phase, { switchedAt: deps.loaded.now() }, deps);
      await moveDns(db, move, app, deps);
      const waiting = [
        await queue(
          db,
          move,
          move.sourceAppServerId,
          { type: "removeApp", appSlug: app.slug },
          deps,
        ),
      ];
      if (move.volume) {
        waiting.push(
          await queue(
            db,
            move,
            move.sourceAppServerId,
            { type: "removeAppData", appSlug: app.slug },
            deps,
          ),
        );
      }
      if (move.sourceDatabaseId) {
        waiting.push(
          ...(await (
            await appDatabases()
          ).queueMovedDatabaseDrop(
            db,
            {
              databaseId: move.sourceDatabaseId,
              removeEmptyInstance: "always",
              planId: move.planId,
            },
            box,
          )),
        );
      }
      await removeFilesOf(move, deps);
      await db
        .update(AppMove)
        .set({ waitingFor: waiting })
        .where(eq(AppMove.id, move.id));
      return;
    }
    case "rollback":
      await startRollback(db, move, move.error ?? "Rolled back.", deps);
      return;
  }
}

async function removeFilesOf(move: MoveRow, deps: MoveDeps) {
  const { removeMoveFiles } = await import("~/features/apps/server/move-files");
  await removeMoveFiles(await filesOf(deps), move.id);
}

// Undoes what the move made on the new server and starts the app on the old one again.
// Called only before the switch: the old server still has the app's container and data.
async function startRollback(
  db: DbOrTx,
  move: MoveRow,
  reason: string,
  deps: MoveDeps,
) {
  const app = await appOf(db, move);
  const { box } = deps.loaded;
  const reached = (phase: MovePhase) =>
    move.phases.indexOf(move.phase === "rollback" ? "switch" : move.phase) >=
    move.phases.indexOf(phase);
  await db
    .update(AppMove)
    .set({
      status: "rolling_back",
      phase: "rollback",
      phaseStartedAt: deps.loaded.now(),
      waitingFor: [],
      error: reason.slice(0, 2000),
    })
    .where(eq(AppMove.id, move.id));
  if (move.sourceDatabaseId && move.targetDatabaseId) {
    await (
      await appDatabases()
    ).revertAppDatabase(
      db,
      {
        appId: app.id,
        sourceDatabaseId: move.sourceDatabaseId,
        targetDatabaseId: move.targetDatabaseId,
      },
      box,
    );
  }
  if (app.appServerId !== move.sourceAppServerId) {
    await db
      .update(App)
      .set({
        appServerId: move.sourceAppServerId,
        serverResourceId: move.sourceServerResourceId,
        currentDeploymentId: move.sourceDeploymentId,
      })
      .where(eq(App.id, app.id));
  }
  // A version that went live on the new server does not run anywhere after this. The old
  // server's version is live again. This is the one place a deployment moves back.
  if (move.deploymentId && move.sourceDeploymentId) {
    await db
      .update(Deployment)
      .set({ status: "failed", error: "The move was rolled back." })
      .where(
        and(
          eq(Deployment.id, move.deploymentId),
          inArray(Deployment.status, ["live", "superseded"]),
        ),
      );
    await db
      .update(Deployment)
      .set({ status: "live" })
      .where(
        and(
          eq(Deployment.id, move.sourceDeploymentId),
          eq(Deployment.status, "superseded"),
        ),
      );
  }
  if (reached("deploy")) {
    await queue(
      db,
      move,
      move.targetAppServerId,
      { type: "removeApp", appSlug: app.slug },
      deps,
    ).catch(() => null);
  }
  if (move.volume && reached("import")) {
    await queue(
      db,
      move,
      move.targetAppServerId,
      { type: "removeAppData", appSlug: app.slug },
      deps,
    ).catch(() => null);
  }
  if (move.targetDatabaseId) {
    await (
      await appDatabases()
    ).queueMovedDatabaseDrop(
      db,
      {
        databaseId: move.targetDatabaseId,
        removeEmptyInstance: "created",
        createdInstance: move.createdTargetInstance,
        planId: move.planId,
      },
      box,
    );
  }
  const waiting: string[] = [];
  if (reached("switch") && move.sourceAppServerId) {
    waiting.push(
      (await queueRoutes(db, move.sourceAppServerId, box, move.planId)).id,
    );
  }
  if (move.stoppedSource) {
    waiting.push(
      await queue(
        db,
        move,
        move.sourceAppServerId,
        { type: "restartApp", appSlug: app.slug },
        deps,
      ),
    );
  }
  await removeFilesOf(move, deps);
  await db
    .update(AppMove)
    .set({ waitingFor: waiting })
    .where(eq(AppMove.id, move.id));
}

// Records a failure: before the switch it rolls back, after it the move waits for a retry.
async function failMove(
  db: DbOrTx,
  move: MoveRow,
  reason: string,
  deps: MoveDeps,
  phase: MovePhase = move.phase,
) {
  if (move.status === "rolling_back" || isSwitched(phase) || move.switchedAt) {
    await db
      .update(AppMove)
      .set({
        status: "failed",
        phase,
        error: reason.slice(0, 2000),
        ...(isSwitched(phase) && !move.switchedAt
          ? { switchedAt: deps.loaded.now() }
          : {}),
      })
      .where(eq(AppMove.id, move.id));
    return;
  }
  await startRollback(db, move, reason, deps);
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

// Runs one phase change in a transaction. When it throws, the change is undone and the move fails
// on its own (rollback or retry), so a bad step never leaves the move half changed.
async function runGuarded(
  db: DbOrTx,
  moveId: string,
  phase: MovePhase,
  deps: MoveDeps,
  step: (tx: DbOrTx, move: MoveRow) => Promise<void>,
) {
  try {
    return await db.transaction(async (tx) => {
      const [move] = await tx
        .select()
        .from(AppMove)
        .where(eq(AppMove.id, moveId))
        .for("update");
      if (!move) return false;
      await step(tx, move);
      return true;
    });
  } catch (error) {
    const reason = `${MOVE_PHASE_LABELS[phase]} failed: ${messageOf(error)}`;
    await db.transaction(async (tx) => {
      const [move] = await tx
        .select()
        .from(AppMove)
        .where(eq(AppMove.id, moveId))
        .for("update");
      if (!move) return;
      await failMove(tx, move, reason, deps, phase);
    });
    return true;
  }
}

async function finishMove(
  db: DbOrTx,
  move: MoveRow,
  status: "done" | "rolled_back",
  deps: MoveDeps,
) {
  await db
    .update(AppMove)
    .set({
      status,
      finishedAt: deps.loaded.now(),
      waitingFor: [],
      encryptedPassphrase: null,
      uploadTokenHash: null,
      downloadTokenHash: null,
    })
    .where(eq(AppMove.id, move.id));
}

// Advances the move as far as the facts allow. Safe to call any time and from anywhere:
// a row lock keeps two callers from running one step twice.
export async function advanceMove(db: DbOrTx, moveId: string, deps: MoveDeps) {
  for (let step = 0; step < 20; step += 1) {
    const decision = await db.transaction(async (tx) => {
      const [move] = await tx
        .select()
        .from(AppMove)
        .where(eq(AppMove.id, moveId))
        .for("update", { skipLocked: true });
      if (!move) return null;
      if (move.status !== "running" && move.status !== "rolling_back") {
        return null;
      }
      const decided: MoveDecision = decideMove(
        await factsOf(tx, move, deps.loaded.now()),
      );
      if (decided.kind === "wait") return null;
      if (decided.kind === "done" || decided.kind === "rolled_back") {
        await finishMove(tx, move, decided.kind, deps);
        return null;
      }
      if (decided.kind === "fail") {
        await failMove(tx, move, decided.reason, deps);
        return null;
      }
      return decided;
    });
    if (!decision) return;
    await runGuarded(db, moveId, decision.phase, deps, (tx, move) =>
      move.phase === decision.phase
        ? Promise.resolve()
        : enterPhase(tx, move, decision.phase, deps),
    );
  }
}

// After an agent result: moves that waited for this command take their next step.
export async function advanceMovesAfter(
  db: DbOrTx,
  input: { commandId: string; appServerId: string },
  deps: MoveDeps,
) {
  const moves = await db
    .select({
      id: AppMove.id,
      waitingFor: AppMove.waitingFor,
      source: AppMove.sourceAppServerId,
      target: AppMove.targetAppServerId,
    })
    .from(AppMove)
    .where(inArray(AppMove.status, ["running", "rolling_back"]));
  for (const move of moves) {
    // A deploy result settles the deployment, not a waited-for command, so the server counts too.
    if (
      move.waitingFor.includes(input.commandId) ||
      move.source === input.appServerId ||
      move.target === input.appServerId
    ) {
      await advanceMove(db, move.id, deps);
    }
  }
}

// The moves job: continues moves after a restart of Dokkr and fails phases that waited too long.
export async function sweepMoves(db: DbOrTx, deps: MoveDeps) {
  const moves = await db
    .select({ id: AppMove.id })
    .from(AppMove)
    .where(inArray(AppMove.status, ["running", "rolling_back"]));
  for (const move of moves) {
    try {
      await advanceMove(db, move.id, deps);
    } catch (error) {
      console.error(`[dokkr] App move ${move.id}: ${messageOf(error)}`);
    }
  }
  return moves.length;
}

// ---- DNS after the switch ----------------------------------------------------------------

// Points the records Dokkr made at the new server, but only while they still point at the old one.
// Every domain then waits for the DNS check again, so the page shows when it reaches the new server.
async function moveDns(db: DbOrTx, move: MoveRow, app: AppRow, deps: MoveDeps) {
  const domains = await db
    .select()
    .from(AppDomain)
    .where(eq(AppDomain.appId, app.id));
  const source = move.sourceServerResourceId
    ? await getResource(
        db,
        move.workspaceId,
        "server",
        move.sourceServerResourceId,
      )
    : null;
  const target = move.targetServerResourceId
    ? await getResource(
        db,
        move.workspaceId,
        "server",
        move.targetServerResourceId,
      )
    : null;
  if (!target) throw new Error("The new server is gone.");
  const managed = domains.filter(
    (domain) => domain.zoneResourceId && domain.managedRecords.length > 0,
  );
  if (managed.length > 0) {
    const ctx = await dnsContext(db, move, deps);
    const sourceIps = source ? ipsOf(source) : [];
    const targetIps = ipsOf(target);
    const { ipv4, ipv6 } = addressesOf(target);
    for (const domain of managed) {
      if (!domain.zoneResourceId) continue;
      const zone = await getResource(
        db,
        move.workspaceId,
        "zone",
        domain.zoneResourceId,
      );
      if (!zone) continue;
      const sets = (await readZoneRecordSets(db, zone.id)) ?? [];
      const kept: typeof domain.managedRecords = [];
      for (const record of domain.managedRecords) {
        const set = sets.find(
          (entry) => entry.name === record.name && entry.type === record.type,
        );
        const ours =
          set?.records.every(
            (entry) =>
              sourceIps.includes(entry.value) ||
              targetIps.includes(entry.value),
          ) ?? false;
        if (!set || !ours) continue;
        const value = record.type === "A" ? ipv4 : ipv6;
        if (value) {
          await runOperation(ctx, "dns_record.set", {
            zoneId: zone.id,
            name: record.name,
            type: record.type,
            values: [value],
            ttl: 300,
          });
          kept.push(record);
        } else {
          await runOperation(ctx, "dns_record.delete", {
            zoneId: zone.id,
            name: record.name,
            type: record.type,
          });
        }
      }
      await db
        .update(AppDomain)
        .set({ managedRecords: kept })
        .where(eq(AppDomain.id, domain.id));
    }
  }
  await db
    .update(AppDomain)
    .set({ status: "pending_dns", statusMessage: null, checkedAt: null })
    .where(eq(AppDomain.appId, app.id));
}

async function dnsContext(
  db: DbOrTx,
  move: MoveRow,
  deps: MoveDeps,
): Promise<ExecuteContext> {
  const workspace = await getWorkspaceRow(db, move.workspaceId);
  if (!workspace) throw new Error("The workspace is gone.");
  const registry: OperationRegistry =
    deps.loaded.registry ??
    (await import("~/features/operations/server/registry")).operationRegistry;
  return {
    db,
    workspace,
    actor: move.actor,
    registry,
    planId: move.planId,
    draft: undefined,
    // The changes run outside a plan request. Nothing shows their progress.
    trackActions: () => Promise.resolve(),
  };
}

async function runOperation(ctx: ExecuteContext, name: string, input: unknown) {
  const operation = ctx.registry?.get(name);
  if (!operation) throw new Error(`Operation "${name}" is not registered.`);
  return operation.execute(ctx, operation.input.parse(input));
}

// ---- What the app page shows -------------------------------------------------------------

// The open move, or the last one when it ended in the past day.
export async function moveViewOf(
  db: DbOrTx,
  workspaceId: string,
  appId: string,
) {
  const [move] = await db
    .select()
    .from(AppMove)
    .where(and(eq(AppMove.appId, appId), eq(AppMove.workspaceId, workspaceId)))
    .orderBy(desc(AppMove.createdAt))
    .limit(1);
  if (!move) return null;
  const open = (OPEN_MOVE_STATUSES as readonly string[]).includes(move.status);
  const now = Date.now();
  if (!open && (move.finishedAt?.getTime() ?? 0) < now - 86_400_000)
    return null;
  const [source, target] = await Promise.all([
    serverName(db, workspaceId, move.sourceServerResourceId),
    serverName(db, workspaceId, move.targetServerResourceId),
  ]);
  return {
    id: move.id,
    status: move.status,
    phase: move.phase,
    phaseLabel: MOVE_PHASE_LABELS[move.phase],
    step: Math.max(1, move.phases.indexOf(move.phase) + 1),
    steps: move.phases.length,
    sourceServer: source,
    targetServer: target,
    targetServerId: move.targetServerResourceId,
    error: move.error,
    createdAt: move.createdAt,
    finishedAt: move.finishedAt,
  };
}

export type MoveView = Awaited<ReturnType<typeof moveViewOf>>;

// The app's move as it changes, about every two seconds, until it ends.
export async function* watchMove(
  db: DbOrTx,
  input: {
    workspaceId: string;
    appId: string;
    signal?: AbortSignal;
    clock?: Clock;
  },
): AsyncGenerator<MoveView> {
  const clock = input.clock ?? systemClock;
  let last: string | null = null;
  const deadline = clock.now() + 60 * 60_000;
  while (!input.signal?.aborted && clock.now() < deadline) {
    const view = await moveViewOf(db, input.workspaceId, input.appId);
    const key = JSON.stringify(view);
    if (key !== last) {
      last = key;
      yield view;
    }
    if (view?.status !== "running" && view?.status !== "rolling_back") return;
    try {
      await clock.sleep(2000, input.signal);
    } catch {
      return;
    }
  }
}
