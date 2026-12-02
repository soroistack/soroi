import type { z } from "zod/v4";
import type { AgentCommand as AgentCommandInput } from "~/features/databases/agent-protocol";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DatabaseDeps } from "~/features/databases/server/provisioning";
import type { Actor } from "~/features/operations/operations";
import type {
  ExecuteContext,
  OperationContext,
} from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, ne } from "drizzle-orm";
import { formatCents } from "~/features/billing/format-money";
import {
  defaultCloudDeps,
  finishActions,
  getResource,
  getResourceProvider,
  refreshServer,
  requireWorkspaceCloud,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import {
  ADMIN_ROLE_NAME,
  backupNowInput,
  createDatabaseInDatabaseInput,
  createDatabaseInput,
  createUserInput,
  DATABASE_SIZES,
  databaseIdInput,
  DEFAULT_DATABASE_NAME,
  POSTGRES_PORT,
  resizeDatabaseInput,
  restoreDatabaseInput,
  rotatePasswordInput,
  setPublicAccessInput,
  SWITCH_OVER_KEEP_DAYS,
  switchOverInput,
} from "~/features/databases/databases";
import { postgresEngine } from "~/features/databases/engines/postgres/postgres-engine";
import { generatePassword } from "~/features/databases/engines/postgres/scram";
import { enqueueCommand } from "~/features/databases/server/agent-commands";
import { repoPathOf } from "~/features/databases/server/backup-storage";
import {
  closeDatabaseUsage,
  databaseUsageRefs,
  quoteDatabase,
} from "~/features/databases/server/database-quote";
import {
  backupTimeline,
  requireDatabase,
} from "~/features/databases/server/database-records";
import {
  cityOf,
  createDefaultNetwork,
  deleteDatabaseResources,
  findNetwork,
  firewallRules,
  generateCipherPass,
  loadDeps,
  sourceRepoConfig,
  provisionDatabaseServer,
  requireBucket,
  resolveServerType,
} from "~/features/databases/server/provisioning";
import {
  DatabaseCredentialReveal,
  DatabaseRestore,
  ManagedDatabase,
} from "~/features/databases/server/schema";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { systemClock } from "~/providers/hetzner/clock";

type DatabaseRow = typeof ManagedDatabase.$inferSelect;

// Billing reads the server env, and the operation registry imports this file.
const billing = () => import("~/features/billing/server/service");

export const REVEAL_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function subjectOf(
  database: { id: string; name: string } | null,
  label?: string,
) {
  return {
    type: "database" as const,
    id: database?.id ?? null,
    label: label ?? database?.name ?? "",
  };
}

function perMonth(cents: number) {
  return `${formatCents(cents)} per month, billed hourly. Prices exclude VAT.`;
}

function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

// Agent commands need a running database. A database that is still provisioning queues them instead.
function requireReachable(database: DatabaseRow) {
  if (!["available", "degraded", "provisioning"].includes(database.status)) {
    throw refuse(
      `Database "${database.name}" is ${database.status}. It cannot take this change now.`,
    );
  }
}

function userOf(actor: Actor) {
  return actor.type === "system" ? null : actor.userId;
}

async function assertNameFree(db: DbOrTx, workspaceId: string, name: string) {
  const [taken] = await db
    .select({ id: ManagedDatabase.id })
    .from(ManagedDatabase)
    .where(
      and(
        eq(ManagedDatabase.workspaceId, workspaceId),
        eq(ManagedDatabase.name, name),
        ne(ManagedDatabase.status, "deleted"),
      ),
    );
  if (taken) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `A database named "${name}" already exists. Choose another name.`,
    });
  }
}

async function createReveal(
  db: DbOrTx,
  input: {
    database: DatabaseRow;
    actor: Actor;
    role: string;
    databaseName: string;
    password: string;
  },
  box: SecretBox,
) {
  const [row] = await db
    .insert(DatabaseCredentialReveal)
    .values({
      databaseId: input.database.id,
      workspaceId: input.database.workspaceId,
      userId: userOf(input.actor),
      role: input.role,
      database: input.databaseName,
      encryptedPassword: box.encrypt(input.password),
      expiresAt: new Date(Date.now() + REVEAL_TTL_MS),
    })
    .returning({ id: DatabaseCredentialReveal.id });
  if (!row) throw new Error("Credential reveal insert returned no row.");
  return row.id;
}

async function queue(
  ctx: ExecuteContext,
  database: DatabaseRow,
  command: AgentCommandInput,
  box: SecretBox,
) {
  return enqueueCommand(
    ctx.db,
    { target: { databaseId: database.id }, command, planId: ctx.planId },
    box,
  );
}

function accessCommand(
  database: DatabaseRow,
  restart: boolean,
): AgentCommandInput {
  if (!database.privateNetworkCidr)
    throw new Error(`Database ${database.id} has no network range.`);
  return {
    type: "applyAccessConfig",
    privateNetworkCidr: database.privateNetworkCidr,
    publicAccess: database.publicAccess,
    allowedCidrs: database.allowedCidrs,
    restart,
  };
}

function publicAccessEffects(input: {
  publicAccess: boolean;
  allowedCidrs: string[];
}) {
  if (!input.publicAccess) {
    return [
      "No public access. Servers in the private network connect over TLS.",
    ];
  }
  const open = input.allowedCidrs.some(
    (cidr) => cidr === "0.0.0.0/0" || cidr === "::/0",
  );
  return [
    `Open port ${POSTGRES_PORT} to ${input.allowedCidrs.join(", ")}. TLS is required.`,
    ...(open
      ? [
          "Warning: this lets the whole internet try to log in. Prefer your own IP ranges.",
        ]
      : []),
  ];
}

function assertPublicCidrs(input: {
  publicAccess: boolean;
  allowedCidrs: string[];
}) {
  if (input.publicAccess && input.allowedCidrs.length === 0) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Public access needs at least one allowed CIDR range, e.g. 203.0.113.7/32.",
    });
  }
}

type CreateInput = z.output<typeof createDatabaseInput>;

// Tests pass deps with a fake Hetzner and stand-ins for the env. The registry uses the default.
export function createDatabaseOperations(
  deps: DatabaseDeps = defaultCloudDeps,
) {
  async function resolveCreate(ctx: OperationContext, input: CreateInput) {
    const loaded = await loadDeps(deps);
    await assertNameFree(ctx.db, ctx.workspace.id, input.name);
    assertPublicCidrs(input);
    const bucket = requireBucket(loaded.storage, input.location);
    const size = DATABASE_SIZES[input.size];
    const volumeGb = input.volumeGb ?? size.volumeGb;
    const serverType = await resolveServerType(
      ctx,
      { serverType: size.serverType, location: input.location },
      deps,
    );
    const { network, zone } = await findNetwork(
      ctx.db,
      ctx.workspace.id,
      input,
    );
    const quote = await quoteDatabase(
      {
        serverType: serverType.name,
        location: input.location,
        volumeGb,
        retentionDays: input.backupRetentionDays,
      },
      deps,
    );
    return { loaded, bucket, serverType, volumeGb, network, zone, quote };
  }

  const create = defineOperation({
    name: "database.create",
    toolName: "create_database",
    description:
      "Creates a managed Postgres database on its own server with a data volume, in the workspace's private network, with continuous backups and point-in-time restore. Paid: the plan shows the monthly price. The admin password is shown once in Soroi Deploy, never through MCP; get_connection_info returns host, port, database and user.",
    input: createDatabaseInput,
    plan: async (ctx, input) => {
      const resolved = await resolveCreate(ctx, input);
      const { serverType, volumeGb, network, quote } = resolved;
      return {
        summary: `Create Postgres ${input.version} database "${input.name}"`,
        effects: [
          `Launch database server ${serverType.name.toUpperCase()} (${serverType.cores} vCPU, ${serverType.memoryGb} GB RAM) in ${cityOf(input.location)} (${input.location}) with Postgres ${input.version}`,
          `Store data on a ${volumeGb} GB volume`,
          network
            ? `Join private network "${network.name}"`
            : `Create private network "default" in ${resolved.zone} and join it`,
          ...publicAccessEffects(input),
          "SSH is off. Soroi Deploy manages the server through its agent.",
          `Back up continuously to Object Storage, encrypted with a key for this database only. Point-in-time restore covers ${input.backupRetentionDays} days.`,
          `Create admin role "${ADMIN_ROLE_NAME}" and database "${DEFAULT_DATABASE_NAME}". Soroi Deploy shows the password once.`,
          `Costs ${perMonth(quote.monthlyCents)}`,
        ],
        destructive: false,
        paid: true,
        cost: { lines: quote.lines, monthlyCents: quote.monthlyCents },
        quota: {
          managedDatabases: 1,
          volumeGb,
          primaryIpv4: 1,
          serverType: serverType.name,
        },
        subject: subjectOf(null, input.name),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const resolved = await resolveCreate(ctx, input);
      const { loaded } = resolved;
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const network =
        resolved.network ??
        (await createDefaultNetwork(ctx, cloud, resolved.zone));
      if (network.hetznerProjectId !== cloud.projectId) {
        throw new Error(
          `Network ${network.id} is outside project ${cloud.projectId}.`,
        );
      }
      const [inserted] = await db
        .insert(ManagedDatabase)
        .values({
          workspaceId: workspace.id,
          name: input.name,
          engine: "postgres",
          version: input.version,
          status: "provisioning",
          hetznerProjectId: cloud.projectId,
          location: input.location,
          serverType: resolved.serverType.name,
          volumeGb: resolved.volumeGb,
          publicAccess: input.publicAccess,
          allowedCidrs: input.allowedCidrs,
          port: POSTGRES_PORT,
          adminRole: ADMIN_ROLE_NAME,
          defaultDatabase: DEFAULT_DATABASE_NAME,
          encryptedBackupCipherPass: loaded.box.encrypt(generateCipherPass()),
          backupBucket: resolved.bucket,
          backupRepoPath: "/pending",
          backupRetentionDays: input.backupRetentionDays,
        })
        .returning();
      if (!inserted)
        throw new Error("Managed database insert returned no row.");
      const [database] = await db
        .update(ManagedDatabase)
        .set({ backupRepoPath: repoPathOf(inserted.id) })
        .where(eq(ManagedDatabase.id, inserted.id))
        .returning();
      if (!database) throw new Error("Managed database disappeared.");

      let provisioned;
      try {
        provisioned = await provisionDatabaseServer(
          ctx,
          cloud,
          {
            database,
            role: "database",
            network,
            serverType: resolved.serverType,
            quote: resolved.quote,
          },
          deps,
          loaded,
        );
      } catch (error) {
        await db
          .update(ManagedDatabase)
          .set({
            status: "failed",
            statusMessage:
              "Soroi Deploy could not create the server. Nothing is billed.",
          })
          .where(eq(ManagedDatabase.id, database.id));
        throw error;
      }

      // The agent runs these in order once the server's setup finishes.
      const password = generatePassword();
      const current = provisioned.database;
      await queue(ctx, current, accessCommand(current, true), loaded.box);
      const user = await queue(
        ctx,
        current,
        {
          type: "createUser",
          role: ADMIN_ROLE_NAME,
          password,
          database: null,
          createDb: true,
          createRole: true,
        },
        loaded.box,
      );
      await queue(
        ctx,
        current,
        {
          type: "createDatabase",
          database: DEFAULT_DATABASE_NAME,
          owner: ADMIN_ROLE_NAME,
        },
        loaded.box,
      );
      await queue(
        ctx,
        current,
        { type: "backupNow", backupType: "full" },
        loaded.box,
      );
      const revealId = await createReveal(
        db,
        {
          database: current,
          actor: ctx.actor,
          role: ADMIN_ROLE_NAME,
          databaseName: DEFAULT_DATABASE_NAME,
          password,
        },
        loaded.box,
      );
      return {
        id: current.id,
        name: current.name,
        status: current.status,
        host: current.host,
        port: current.port,
        database: DEFAULT_DATABASE_NAME,
        user: ADMIN_ROLE_NAME,
        revealId,
        commandId: user.id,
      };
    },
  });

  const remove = defineOperation({
    name: "database.delete",
    description:
      "Deletes a managed database: its server, data volume and firewall. The data is gone, but its backups stay for the retention period and can still be restored into a new database until then. Needs approval.",
    input: databaseIdInput,
    plan: async ({ db, workspace }, input) => {
      const database = await requireDatabase(db, workspace.id, input.id);
      const { deleteAfter } = database;
      return {
        summary: `Delete database "${database.name}"`,
        effects: [
          `Delete the server and the ${database.volumeGb} GB data volume of "${database.name}" (${cityOf(database.location)}). Every live connection drops.`,
          `Keep its backups for ${database.backupRetentionDays} days. Until then you can restore them into a new database. Then Soroi Deploy deletes them for good.`,
          ...(deleteAfter
            ? ["This database was replaced by a switch-over."]
            : []),
          "Stops billing for the server, its IPs and the volume.",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(database),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const database = await requireDatabase(db, workspace.id, input.id);
      await db
        .update(ManagedDatabase)
        .set({ status: "deleting" })
        .where(eq(ManagedDatabase.id, database.id));
      const { server, volume } = await deleteDatabaseResources(
        ctx,
        database,
        deps,
      );
      await closeDatabaseUsage(db, {
        workspaceId: workspace.id,
        projectId: database.hetznerProjectId,
        server: server?.data ?? null,
        serverHetznerId: server?.hetznerId ?? null,
        volumeHetznerId: volume?.hetznerId ?? null,
      });
      const now = new Date();
      const { AgentCommand } =
        await import("~/features/databases/server/schema");
      await db
        .update(AgentCommand)
        .set({
          status: "failed",
          error: "The database was deleted.",
          finishedAt: now,
          payload: {},
        })
        .where(
          and(
            eq(AgentCommand.databaseId, database.id),
            inArray(AgentCommand.status, ["pending", "sent"]),
          ),
        );
      await db
        .update(ManagedDatabase)
        .set({
          status: "deleted",
          deletedAt: now,
          backupsExpireAt: new Date(
            now.getTime() + database.backupRetentionDays * 86_400_000,
          ),
          agentTokenHash: null,
          bootstrapTokenHash: null,
          deleteAfter: null,
        })
        .where(eq(ManagedDatabase.id, database.id));
      return {
        id: database.id,
        name: database.name,
        backupsKeptDays: database.backupRetentionDays,
      };
    },
  });

  const restart = defineOperation({
    name: "database.restart",
    description:
      "Restarts Postgres on a managed database. Connections drop for a few seconds. Free.",
    input: databaseIdInput,
    plan: async ({ db, workspace }, input) => {
      const database = await requireDatabase(db, workspace.id, input.id);
      requireReachable(database);
      return {
        summary: `Restart database "${database.name}"`,
        effects: [
          `Restart Postgres on "${database.name}". Open connections drop for a few seconds.`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(database),
      };
    },
    execute: async (ctx, input) => {
      const database = await requireDatabase(
        ctx.db,
        ctx.workspace.id,
        input.id,
      );
      requireReachable(database);
      const { box } = await loadDeps(deps);
      const command = await queue(ctx, database, { type: "restart" }, box);
      return { id: database.id, name: database.name, commandId: command.id };
    },
  });

  async function resolveResize(
    ctx: OperationContext,
    input: z.output<typeof resizeDatabaseInput>,
  ) {
    const database = await requireDatabase(ctx.db, ctx.workspace.id, input.id);
    requireReachable(database);
    if (input.volumeGb === undefined && input.serverType === undefined) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Give a new volume size, a new server type, or both.",
      });
    }
    if (input.volumeGb !== undefined && input.volumeGb <= database.volumeGb) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `The volume has ${database.volumeGb} GB. Volumes only grow, so pick more than that.`,
      });
    }
    const serverType =
      input.serverType !== undefined && input.serverType !== database.serverType
        ? await resolveServerType(
            ctx,
            { serverType: input.serverType, location: database.location },
            deps,
          )
        : null;
    const volumeGb = input.volumeGb ?? database.volumeGb;
    const quote = await quoteDatabase(
      {
        serverType: serverType?.name ?? database.serverType,
        location: database.location,
        volumeGb,
        retentionDays: database.backupRetentionDays,
      },
      deps,
    );
    return { database, serverType, volumeGb, quote };
  }

  const resize = defineOperation({
    name: "database.resize",
    description:
      "Grows a managed database's data volume online, or moves it to another server type. A server type change means downtime: Soroi Deploy shuts the server down cleanly, changes the type and starts it again, which takes a few minutes. Paid: the plan shows the new monthly price.",
    input: resizeDatabaseInput,
    plan: async (ctx, input) => {
      const { database, serverType, volumeGb, quote } = await resolveResize(
        ctx,
        input,
      );
      return {
        summary: `Resize database "${database.name}"`,
        effects: [
          ...(volumeGb > database.volumeGb
            ? [
                `Grow the data volume from ${database.volumeGb} GB to ${volumeGb} GB without downtime. Volumes cannot shrink later.`,
              ]
            : []),
          ...(serverType
            ? [
                `Change the server from ${database.serverType.toUpperCase()} to ${serverType.name.toUpperCase()} (${serverType.cores} vCPU, ${serverType.memoryGb} GB RAM)`,
                "Downtime: Soroi Deploy shuts the server down cleanly, changes the type and starts it again. Expect a few minutes without the database.",
              ]
            : []),
          `Costs ${perMonth(quote.monthlyCents)}`,
        ],
        destructive: serverType !== null,
        paid: true,
        cost: { lines: quote.lines, monthlyCents: quote.monthlyCents },
        quota: {
          volumeGb: volumeGb - database.volumeGb,
          ...(serverType ? { serverType: serverType.name } : {}),
        },
        subject: subjectOf(database),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const { database, serverType, volumeGb, quote } = await resolveResize(
        ctx,
        input,
      );
      const loaded = await loadDeps(deps);
      const provider = await getResourceProvider(
        db,
        { hetznerProjectId: database.hetznerProjectId },
        deps,
      );
      const target = {
        projectId: database.hetznerProjectId,
        provider,
        clock: deps.clock,
      };
      const serverRow = database.serverResourceId
        ? await getResource(
            db,
            workspace.id,
            "server",
            database.serverResourceId,
            { includeManaged: true },
          )
        : null;
      const volumeRow = database.volumeResourceId
        ? await getResource(
            db,
            workspace.id,
            "volume",
            database.volumeResourceId,
            { includeManaged: true },
          )
        : null;
      if (!serverRow || !volumeRow)
        throw refuse(`Database "${database.name}" has no server yet.`);
      const { changeUsage } = await billing();
      const refs = await databaseUsageRefs(
        database.hetznerProjectId,
        serverRow.data,
        volumeRow.hetznerId,
      );

      if (volumeGb > database.volumeGb) {
        await finishActions(ctx, target, [
          await provider.resizeVolume(Number(volumeRow.hetznerId), volumeGb),
        ]);
        const fresh = await provider.getVolume(Number(volumeRow.hetznerId));
        if (fresh)
          await updateResourceData(db, {
            id: volumeRow.id,
            kind: "volume",
            data: fresh,
          });
        await queue(ctx, database, { type: "resizeFilesystem" }, loaded.box);
      }
      if (serverType) {
        const serverId = Number(serverRow.hetznerId);
        await finishActions(ctx, target, [
          await provider.runPowerCommand(serverId, "shutdown"),
        ]);
        await waitForStatus(provider, serverId, "off", deps);
        await finishActions(ctx, target, [
          await provider.changeServerType(serverId, {
            serverType: serverType.name,
            upgradeDisk: false,
          }),
        ]);
        await finishActions(ctx, target, [
          await provider.runPowerCommand(serverId, "poweron"),
        ]);
        await refreshServer(db, provider, serverRow);
      }
      for (const line of quote.billed) {
        const resourceRef = refs[line.kind];
        if (
          !resourceRef ||
          (line.kind !== "volume" && line.kind !== "database_server")
        )
          continue;
        await changeUsage(db, { workspaceId: workspace.id, resourceRef, line });
      }
      await db
        .update(ManagedDatabase)
        .set({ volumeGb, serverType: serverType?.name ?? database.serverType })
        .where(eq(ManagedDatabase.id, database.id));
      return {
        id: database.id,
        name: database.name,
        volumeGb,
        serverType: serverType?.name ?? database.serverType,
      };
    },
  });

  const rotatePassword = defineOperation({
    name: "database.rotate_password",
    description:
      "Sets a new random password for a role of a managed database (default: the admin role). The old password stops working at once. Soroi Deploy shows the new password once in its UI, never through MCP. Free.",
    input: rotatePasswordInput,
    plan: async ({ db, workspace }, input) => {
      const database = await requireDatabase(db, workspace.id, input.id);
      requireReachable(database);
      const role = input.role ?? database.adminRole;
      return {
        summary: `Rotate the password of "${role}" on "${database.name}"`,
        effects: [
          `Set a new random password for role "${role}". The old password stops working at once.`,
          "Applications with the old password fail to connect until you update them.",
          "Soroi Deploy shows the new password once.",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(database),
      };
    },
    execute: async (ctx, input) => {
      const database = await requireDatabase(
        ctx.db,
        ctx.workspace.id,
        input.id,
      );
      requireReachable(database);
      const { box } = await loadDeps(deps);
      const role = input.role ?? database.adminRole;
      const password = generatePassword();
      const command = await queue(
        ctx,
        database,
        { type: "rotatePassword", role, password },
        box,
      );
      const revealId = await createReveal(
        ctx.db,
        {
          database,
          actor: ctx.actor,
          role,
          databaseName: database.defaultDatabase,
          password,
        },
        box,
      );
      return { id: database.id, role, revealId, commandId: command.id };
    },
  });

  const createDatabaseInside = defineOperation({
    name: "database.create_database",
    description:
      "Creates a new Postgres database inside a managed database server, owned by a role (default: the admin role). Free.",
    input: createDatabaseInDatabaseInput,
    plan: async ({ db, workspace }, input) => {
      const database = await requireDatabase(db, workspace.id, input.id);
      requireReachable(database);
      return {
        summary: `Create database "${input.database}" in "${database.name}"`,
        effects: [
          `Create Postgres database "${input.database}" owned by "${input.owner ?? database.adminRole}"`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(database),
      };
    },
    execute: async (ctx, input) => {
      const database = await requireDatabase(
        ctx.db,
        ctx.workspace.id,
        input.id,
      );
      requireReachable(database);
      const { box } = await loadDeps(deps);
      const command = await queue(
        ctx,
        database,
        {
          type: "createDatabase",
          database: input.database,
          owner: input.owner ?? database.adminRole,
        },
        box,
      );
      return {
        id: database.id,
        database: input.database,
        commandId: command.id,
      };
    },
  });

  const createUser = defineOperation({
    name: "database.create_user",
    description:
      "Creates a login role with a random password on a managed database, optionally with full access to one database. The role is never a superuser. Soroi Deploy shows the password once in its UI, never through MCP. Free.",
    input: createUserInput,
    plan: async ({ db, workspace }, input) => {
      const database = await requireDatabase(db, workspace.id, input.id);
      requireReachable(database);
      return {
        summary: `Create role "${input.role}" on "${database.name}"`,
        effects: [
          `Create login role "${input.role}" with a random password. It is not a superuser.`,
          ...(input.database
            ? [`Give it full access to database "${input.database}"`]
            : []),
          "Soroi Deploy shows the password once.",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(database),
      };
    },
    execute: async (ctx, input) => {
      const database = await requireDatabase(
        ctx.db,
        ctx.workspace.id,
        input.id,
      );
      requireReachable(database);
      const { box } = await loadDeps(deps);
      const password = generatePassword();
      const command = await queue(
        ctx,
        database,
        {
          type: "createUser",
          role: input.role,
          password,
          database: input.database ?? null,
          createDb: false,
          createRole: false,
        },
        box,
      );
      const revealId = await createReveal(
        ctx.db,
        {
          database,
          actor: ctx.actor,
          role: input.role,
          databaseName: input.database ?? database.defaultDatabase,
          password,
        },
        box,
      );
      return {
        id: database.id,
        role: input.role,
        revealId,
        commandId: command.id,
      };
    },
  });

  const setPublicAccess = defineOperation({
    name: "database.set_public_access",
    description:
      "Turns public access to a managed database on or off. On: port 5432 opens to the given CIDR ranges only, TLS required. Off: only the private network connects. Free.",
    input: setPublicAccessInput,
    plan: async ({ db, workspace }, input) => {
      const database = await requireDatabase(db, workspace.id, input.id);
      requireReachable(database);
      assertPublicCidrs(input);
      return {
        summary: input.publicAccess
          ? `Open database "${database.name}" to ${input.allowedCidrs.length} ${input.allowedCidrs.length === 1 ? "range" : "ranges"}`
          : `Close public access to database "${database.name}"`,
        effects: [
          ...publicAccessEffects(input),
          ...(input.publicAccess && database.publicHost
            ? [
                `Clients connect to ${database.publicHost}:${database.port} with sslmode=require`,
              ]
            : []),
          "Updates the cloud firewall and the database's own access rules. Postgres restarts if its listen addresses change.",
        ],
        destructive: !input.publicAccess && database.publicAccess,
        sensitive: input.publicAccess
          ? "Opening a database to the internet needs approval in Soroi Deploy."
          : undefined,
        paid: false,
        cost: FREE,
        subject: subjectOf(database),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const database = await requireDatabase(db, workspace.id, input.id);
      requireReachable(database);
      assertPublicCidrs(input);
      const firewall = database.firewallResourceId
        ? await getResource(
            db,
            workspace.id,
            "firewall",
            database.firewallResourceId,
            { includeManaged: true },
          )
        : null;
      if (!firewall)
        throw refuse(`Database "${database.name}" has no firewall yet.`);
      const provider = await getResourceProvider(db, firewall, deps);
      const actions = await provider.setFirewallRules(
        Number(firewall.hetznerId),
        firewallRules(input),
      );
      await finishActions(
        ctx,
        { projectId: firewall.hetznerProjectId, provider, clock: deps.clock },
        actions,
      );
      const fresh = await provider.getFirewall(Number(firewall.hetznerId));
      if (fresh)
        await updateResourceData(db, {
          id: firewall.id,
          kind: "firewall",
          data: fresh,
        });
      const [updated] = await db
        .update(ManagedDatabase)
        .set({
          publicAccess: input.publicAccess,
          allowedCidrs: input.publicAccess ? input.allowedCidrs : [],
        })
        .where(eq(ManagedDatabase.id, database.id))
        .returning();
      if (!updated) throw new Error("Managed database disappeared.");
      const { box } = await loadDeps(deps);
      const command = await queue(
        ctx,
        updated,
        accessCommand(updated, false),
        box,
      );
      return {
        id: database.id,
        publicAccess: updated.publicAccess,
        allowedCidrs: updated.allowedCidrs,
        commandId: command.id,
      };
    },
  });

  const backupNow = defineOperation({
    name: "database.backup_now",
    toolName: "trigger_backup",
    description:
      "Starts a backup of a managed database now: full, differential or incremental. Continuous WAL archiving runs anyway; this adds a restore point that needs less WAL replay. Free.",
    input: backupNowInput,
    plan: async ({ db, workspace }, input) => {
      const database = await requireDatabase(db, workspace.id, input.id);
      requireReachable(database);
      return {
        summary: `Back up database "${database.name}" (${input.type})`,
        effects: [
          `Start a ${input.type} backup of "${database.name}" to its encrypted backup repository`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(database),
      };
    },
    execute: async (ctx, input) => {
      const database = await requireDatabase(
        ctx.db,
        ctx.workspace.id,
        input.id,
      );
      requireReachable(database);
      const { box } = await loadDeps(deps);
      const command = await queue(
        ctx,
        database,
        { type: "backupNow", backupType: input.type },
        box,
      );
      return { id: database.id, type: input.type, commandId: command.id };
    },
  });

  async function resolveRestore(
    ctx: OperationContext,
    input: z.output<typeof restoreDatabaseInput>,
  ) {
    const source = await requireDatabase(ctx.db, ctx.workspace.id, input.id, {
      allowDeleted: true,
    });
    if (source.backupsPurgedAt)
      throw refuse(`The backups of "${source.name}" were deleted.`);
    await assertNameFree(ctx.db, ctx.workspace.id, input.name);
    const timeline = await backupTimeline(ctx.db, source);
    if (!timeline.window) {
      throw refuse(
        `Database "${source.name}" has no finished backup yet. Restore needs one.`,
      );
    }
    if (input.targetTime) {
      const time = new Date(input.targetTime).toISOString();
      if (time < timeline.window.earliest || time > timeline.window.latest) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Pick a time between ${timeline.window.earliest} and ${timeline.window.latest}.`,
        });
      }
    }
    if (
      input.backupLabel &&
      !timeline.backups.some(
        (backup) => backup.label === input.backupLabel && !backup.error,
      )
    ) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Backup ${input.backupLabel} does not exist.`,
      });
    }
    const loaded = await loadDeps(deps);
    requireBucket(loaded.storage, source.location);
    const serverType = await resolveServerType(
      ctx,
      { serverType: source.serverType, location: source.location },
      deps,
    );
    const network = source.networkResourceId
      ? await getResource(
          ctx.db,
          ctx.workspace.id,
          "network",
          source.networkResourceId,
          { includeManaged: true },
        )
      : null;
    const fallback = network
      ? null
      : await findNetwork(ctx.db, ctx.workspace.id, {
          location: source.location,
        });
    const quote = await quoteDatabase(
      {
        serverType: serverType.name,
        location: source.location,
        volumeGb: source.volumeGb,
        retentionDays: source.backupRetentionDays,
      },
      deps,
    );
    const target = input.targetTime
      ? {
          type: "time" as const,
          time: new Date(input.targetTime).toISOString(),
        }
      : input.backupLabel
        ? { type: "backup" as const, label: input.backupLabel }
        : { type: "latest" as const };
    return {
      source,
      loaded,
      serverType,
      network: network ?? fallback?.network ?? null,
      zone: fallback?.zone ?? null,
      quote,
      target,
      timeline,
    };
  }

  function describeTarget(
    target:
      | { type: "latest" }
      | { type: "time"; time: string }
      | { type: "backup"; label: string },
  ) {
    switch (target.type) {
      case "latest":
        return "the latest state in its backups";
      case "time":
        return `its state at ${target.time}`;
      case "backup":
        return `backup ${target.label}`;
    }
  }

  const restore = defineOperation({
    name: "database.restore",
    toolName: "restore_database",
    description:
      "Restores a managed database's backups into a NEW database server and volume, at a point in time (targetTime) or a backup (backupLabel), or the latest state. The original is never touched. Use list_backups for the recoverable window. Paid like a new database. Use database.switch_over afterwards to make the copy the primary.",
    input: restoreDatabaseInput,
    plan: async (ctx, input) => {
      const { source, serverType, quote, target } = await resolveRestore(
        ctx,
        input,
      );
      return {
        summary: `Restore "${source.name}" into new database "${input.name}"`,
        effects: [
          `Soroi Deploy restores into a NEW database server. "${source.name}" keeps running. Switch over when you have checked the copy.`,
          `Create new database "${input.name}" (${serverType.name.toUpperCase()}, ${source.volumeGb} GB volume) in ${cityOf(source.location)}`,
          `Restore ${describeTarget(target)} from the backups of "${source.name}". "${source.name}" keeps running unchanged.`,
          "The copy has the roles and passwords the source had at that time.",
          `"${input.name}" gets its own backups from the moment the restore finishes.`,
          `Costs ${perMonth(quote.monthlyCents)}`,
        ],
        destructive: false,
        paid: true,
        cost: { lines: quote.lines, monthlyCents: quote.monthlyCents },
        quota: {
          managedDatabases: 1,
          volumeGb: source.volumeGb,
          primaryIpv4: 1,
          serverType: serverType.name,
        },
        subject: subjectOf(source),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const resolved = await resolveRestore(ctx, input);
      const { source, loaded } = resolved;
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const network =
        resolved.network ??
        (await createDefaultNetwork(ctx, cloud, resolved.zone ?? "eu-central"));
      const [inserted] = await db
        .insert(ManagedDatabase)
        .values({
          workspaceId: workspace.id,
          name: input.name,
          engine: source.engine,
          version: source.version,
          status: "restoring",
          hetznerProjectId: cloud.projectId,
          location: source.location,
          serverType: resolved.serverType.name,
          volumeGb: source.volumeGb,
          publicAccess: false,
          allowedCidrs: [],
          port: source.port,
          adminRole: source.adminRole,
          defaultDatabase: source.defaultDatabase,
          encryptedBackupCipherPass: loaded.box.encrypt(generateCipherPass()),
          backupBucket: source.backupBucket,
          backupRepoPath: "/pending",
          backupRetentionDays: source.backupRetentionDays,
          restoredFromId: source.id,
        })
        .returning();
      if (!inserted)
        throw new Error("Managed database insert returned no row.");
      const [database] = await db
        .update(ManagedDatabase)
        .set({ backupRepoPath: repoPathOf(inserted.id) })
        .where(eq(ManagedDatabase.id, inserted.id))
        .returning();
      if (!database) throw new Error("Managed database disappeared.");
      const [restoreRow] = await db
        .insert(DatabaseRestore)
        .values({
          workspaceId: workspace.id,
          sourceDatabaseId: source.id,
          targetDatabaseId: database.id,
          targetType: resolved.target.type,
          targetTime:
            resolved.target.type === "time"
              ? new Date(resolved.target.time)
              : null,
          backupLabel:
            resolved.target.type === "backup" ? resolved.target.label : null,
          status: "provisioning",
        })
        .returning({ id: DatabaseRestore.id });
      if (!restoreRow) throw new Error("Restore insert returned no row.");

      let provisioned;
      try {
        provisioned = await provisionDatabaseServer(
          ctx,
          cloud,
          {
            database,
            role: "restore",
            network,
            serverType: resolved.serverType,
            quote: resolved.quote,
          },
          deps,
          loaded,
        );
      } catch (error) {
        await db
          .update(ManagedDatabase)
          .set({
            status: "failed",
            statusMessage: "Soroi Deploy could not create the server.",
          })
          .where(eq(ManagedDatabase.id, database.id));
        await db
          .update(DatabaseRestore)
          .set({
            status: "failed",
            error: "Soroi Deploy could not create the server.",
            finishedAt: new Date(),
          })
          .where(eq(DatabaseRestore.id, restoreRow.id));
        throw error;
      }
      const command = await queue(
        ctx,
        provisioned.database,
        {
          type: "restore",
          sourceRepoConfig: sourceRepoConfig(loaded, source),
          sourceStanza: postgresEngine.backupSetName,
          target: resolved.target,
        },
        loaded.box,
      );
      await queue(
        ctx,
        provisioned.database,
        accessCommand(provisioned.database, true),
        loaded.box,
      );
      return {
        id: database.id,
        name: database.name,
        restoreId: restoreRow.id,
        sourceId: source.id,
        status: "restoring",
        commandId: command.id,
      };
    },
  });

  const switchOver = defineOperation({
    name: "database.switch_over",
    description: `Makes a restored database the primary: it takes the original's name and private IP, and the original is shut down. The original stays stopped (and billed) for ${SWITCH_OVER_KEEP_DAYS} days, then Soroi Deploy deletes it. Brief downtime. Needs approval.`,
    input: switchOverInput,
    plan: async ({ db, workspace }, input) => {
      const { target, source } = await resolveSwitchOver(
        db,
        workspace.id,
        input.id,
      );
      return {
        summary: `Switch "${source.name}" over to restored database "${target.name}"`,
        effects: [
          `Shut down "${source.name}". Its connections drop.`,
          `Move private IP ${source.host ?? "(unknown)"} from "${source.name}" to "${target.name}", so clients keep their connection settings`,
          `Rename "${target.name}" to "${source.name}" and "${source.name}" to "${source.name}-old"`,
          ...(source.publicAccess
            ? [
                `Public clients must switch to ${target.publicHost ?? "the new public IP"}: public IPs do not move.`,
              ]
            : []),
          `Keep the old database stopped for ${SWITCH_OVER_KEEP_DAYS} days, then delete it. It is billed until then.`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(target),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const { target, source } = await resolveSwitchOver(
        db,
        workspace.id,
        input.id,
      );
      const [sourceServer, targetServer, network] = await Promise.all([
        source.serverResourceId
          ? getResource(db, workspace.id, "server", source.serverResourceId, {
              includeManaged: true,
            })
          : null,
        target.serverResourceId
          ? getResource(db, workspace.id, "server", target.serverResourceId, {
              includeManaged: true,
            })
          : null,
        source.networkResourceId
          ? getResource(db, workspace.id, "network", source.networkResourceId, {
              includeManaged: true,
            })
          : null,
      ]);
      if (!sourceServer || !targetServer || !network)
        throw refuse("Both databases need their servers and network.");
      const provider = await getResourceProvider(db, sourceServer, deps);
      const runTarget = {
        projectId: sourceServer.hetznerProjectId,
        provider,
        clock: deps.clock,
      };
      const networkId = Number(network.hetznerId);
      const sourceIp =
        sourceServer.data.privateNetworks.find(
          (entry) => entry.networkId === networkId,
        )?.ip ?? source.host;

      await finishActions(ctx, runTarget, [
        await provider.runPowerCommand(
          Number(sourceServer.hetznerId),
          "shutdown",
        ),
      ]);
      await waitForStatus(
        provider,
        Number(sourceServer.hetznerId),
        "off",
        deps,
      );
      await finishActions(ctx, runTarget, [
        await provider.detachServerFromNetwork(
          Number(sourceServer.hetznerId),
          networkId,
        ),
      ]);
      if (
        targetServer.data.privateNetworks.some(
          (entry) => entry.networkId === networkId,
        )
      ) {
        await finishActions(ctx, runTarget, [
          await provider.detachServerFromNetwork(
            Number(targetServer.hetznerId),
            networkId,
          ),
        ]);
      }
      await finishActions(ctx, runTarget, [
        await provider.attachServerToNetwork(Number(targetServer.hetznerId), {
          networkId,
          ...(sourceIp ? { ip: sourceIp } : {}),
        }),
      ]);
      await refreshServer(db, provider, sourceServer);
      await refreshServer(db, provider, targetServer);

      const now = new Date();
      const day = now.toISOString().slice(0, 10).replaceAll("-", "");
      const oldName = `${source.name}-old-${day}`.slice(0, 40);
      await db.transaction(async (tx) => {
        await tx
          .update(ManagedDatabase)
          .set({
            name: oldName,
            status: "stopped",
            deleteAfter: new Date(
              now.getTime() + SWITCH_OVER_KEEP_DAYS * 86_400_000,
            ),
          })
          .where(eq(ManagedDatabase.id, source.id));
        await tx
          .update(ManagedDatabase)
          .set({ name: source.name, host: sourceIp })
          .where(eq(ManagedDatabase.id, target.id));
        await tx
          .update(DatabaseRestore)
          .set({ switchedOverAt: now })
          .where(
            and(
              eq(DatabaseRestore.sourceDatabaseId, source.id),
              eq(DatabaseRestore.targetDatabaseId, target.id),
            ),
          );
      });
      const { box } = await loadDeps(deps);
      const [moved] = await db
        .select()
        .from(ManagedDatabase)
        .where(eq(ManagedDatabase.id, target.id));
      if (moved) await queue(ctx, moved, accessCommand(moved, true), box);
      return {
        id: target.id,
        name: source.name,
        host: sourceIp,
        oldId: source.id,
        oldName,
      };
    },
  });

  return {
    create,
    remove,
    restart,
    resize,
    rotatePassword,
    createDatabaseInside,
    createUser,
    setPublicAccess,
    backupNow,
    restore,
    switchOver,
  };
}

async function resolveSwitchOver(db: DbOrTx, workspaceId: string, id: string) {
  const target = await requireDatabase(db, workspaceId, id);
  if (!target.restoredFromId)
    throw refuse(`"${target.name}" is not a restored database.`);
  if (target.status !== "available")
    throw refuse(
      `"${target.name}" is ${target.status}. Wait until the restore is done.`,
    );
  const source = await requireDatabase(
    db,
    workspaceId,
    target.restoredFromId,
  ).catch(() => null);
  if (!source || !["available", "degraded", "failed"].includes(source.status)) {
    throw refuse("The original database is gone or already replaced.");
  }
  return { target, source };
}

// Shutdown is an ACPI request. Hetzner reports "off" once the operating system has stopped.
async function waitForStatus(
  provider: Awaited<ReturnType<typeof getResourceProvider>>,
  serverId: number,
  status: "off" | "running",
  deps: DatabaseDeps,
) {
  const clock = deps.clock ?? systemClock;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const server = await provider.getServer(serverId);
    if (server?.status === status) return;
    await clock.sleep(5000);
  }
  throw new TRPCError({
    code: "UNPROCESSABLE_CONTENT",
    message: `The server did not reach "${status}" in 5 minutes. Try again.`,
  });
}

export const databaseOperations = createDatabaseOperations();
