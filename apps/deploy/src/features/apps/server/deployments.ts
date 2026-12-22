import type {
  DeploymentStatus,
  DeploymentTrigger,
  SourceMode,
} from "~/features/apps/apps";
import type {
  AppRuntime,
  BuildKind,
  RuntimeFact,
} from "~/features/apps/host-protocol";
import type { LoadedAppDeps } from "~/features/apps/server/app-deps";
import type { QueuedHostCommand } from "~/features/apps/server/host-commands";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  sql,
} from "drizzle-orm";
import {
  ACTIVE_DEPLOYMENT_STATUSES,
  MAX_APP_DOMAINS,
  registryOf,
} from "~/features/apps/apps";
import { planQueue, sourcesFor } from "~/features/apps/server/deployment-state";
import { readEnv } from "~/features/apps/server/env-vars";
import { reportCommitStatus } from "~/features/apps/server/git-access";
import { sealHostCommand } from "~/features/apps/server/host-commands";
import { moveHoldsDeploys } from "~/features/apps/server/move-gate";
import { App, AppDomain, Deployment } from "~/features/apps/server/schema";
import { mergeBucketEnv } from "~/features/buckets/buckets";
import {
  commandStatuses,
  enqueueSealedCommand,
} from "~/features/databases/server/agent-commands";

export type AppRow = typeof App.$inferSelect;
export type DeploymentRow = typeof Deployment.$inferSelect;

export interface QueueRequest {
  appId: string;
  trigger: DeploymentTrigger;
  sourceKind: SourceMode;
  branch?: string | null;
  commitSha?: string | null;
  commitMessage?: string | null;
  commitAuthor?: string | null;
  // Image deploys: the image to pull.
  sourceImage?: string | null;
  // Rollbacks: the image an earlier deployment left on the server.
  image?: string | null;
  rollbackOfId?: string | null;
  deliveryId?: string | null;
  // Pushes: the signed push time, from the provider's payload.
  pushedAt?: Date;
  userId?: string | null;
  planId?: string;
  // Patches queue nothing while a deploy waits or runs: the queue would cancel the newer one.
  onlyWhenIdle?: boolean;
}

export interface QueueOutcome {
  // Null when the app is gone.
  deployment: DeploymentRow | null;
  // True when the same delivery or commit is already queued, running or live.
  duplicate: boolean;
  // Deployments whose status changed, for commit statuses.
  changed: DeploymentRow[];
}

const MAX_ERROR_LENGTH = 4000;
// Clock skew between the git provider and Dokkr's database.
const PUSH_CLOCK_SKEW_MS = 2 * 60 * 1000;
// A deployment that runs this long without a result failed.
export const DEPLOY_TIMEOUT_MS = 2 * 60 * 60 * 1000;

function runtimeOf(app: AppRow, sharedDatabase: boolean): AppRuntime {
  return {
    id: app.id,
    slug: app.slug,
    port: app.port,
    resourceMode: app.resourceMode,
    memoryMb: app.memoryMb,
    cpus: app.cpus,
    healthCheckPath: app.healthCheckPath,
    dataPath: app.dataPath,
    publicPorts: app.publicPorts,
    sharedDatabase,
  };
}

async function lockApp(db: DbOrTx, appId: string) {
  const [app] = await db
    .select()
    .from(App)
    .where(and(eq(App.id, appId), isNull(App.deletedAt)))
    .for("update");
  return app ?? null;
}

async function findDuplicate(db: DbOrTx, request: QueueRequest) {
  if (request.deliveryId) {
    const [byDelivery] = await db
      .select()
      .from(Deployment)
      .where(
        and(
          eq(Deployment.appId, request.appId),
          eq(Deployment.deliveryId, request.deliveryId),
        ),
      );
    if (byDelivery) return byDelivery;
  }
  // A second push of a commit that is already on its way or live does nothing.
  if (request.trigger === "push" && request.commitSha) {
    const [byCommit] = await db
      .select()
      .from(Deployment)
      .where(
        and(
          eq(Deployment.appId, request.appId),
          eq(Deployment.commitSha, request.commitSha),
          inArray(Deployment.status, [
            "queued",
            "building",
            "releasing",
            "live",
          ]),
        ),
      )
      .limit(1);
    if (byCommit) return byCommit;
  }
  // A replay with a new delivery ID: a deployment of this commit started after the push already.
  // A later push of the same commit, e.g. a force push back to it, still deploys.
  if (request.trigger === "push" && request.commitSha && request.pushedAt) {
    const [sincePush] = await db
      .select()
      .from(Deployment)
      .where(
        and(
          eq(Deployment.appId, request.appId),
          eq(Deployment.commitSha, request.commitSha),
          gte(
            Deployment.createdAt,
            new Date(request.pushedAt.getTime() - PUSH_CLOCK_SKEW_MS),
          ),
        ),
      )
      .limit(1);
    if (sincePush) return sincePush;
  }
  return null;
}

async function setStatus(
  db: DbOrTx,
  id: string,
  to: DeploymentStatus,
  patch: Partial<typeof Deployment.$inferInsert> = {},
) {
  const [row] = await db
    .update(Deployment)
    .set({ ...patch, status: to })
    .where(
      and(eq(Deployment.id, id), inArray(Deployment.status, sourcesFor(to))),
    )
    .returning();
  return row ?? null;
}

async function buildCommand(
  db: DbOrTx,
  app: AppRow,
  deployment: DeploymentRow,
  box: SecretBox,
): Promise<QueuedHostCommand> {
  // Loaded on use: the buckets feature reads its keys from the env, and the operations registry imports this file.
  const { appBucketEnv } = await import("~/features/buckets/server/service");
  const env = mergeBucketEnv(
    await appBucketEnv(db, app),
    await readEnv(db, app.id, box),
  );
  env.PORT ??= String(app.port);
  const { hasSharedDatabase } =
    await import("~/features/app-databases/server/service");
  const sharedDatabase = await hasSharedDatabase(db, app.id);
  if (deployment.trigger === "rollback" || deployment.trigger === "restart") {
    if (!deployment.image) throw new Error("A rollback needs an image.");
    return {
      type: "rollbackApp",
      deploymentId: deployment.id,
      app: runtimeOf(app, sharedDatabase),
      image: deployment.image,
      env,
    };
  }
  const domains = await db
    .select({ domain: AppDomain.domain })
    .from(AppDomain)
    .where(eq(AppDomain.appId, app.id))
    .limit(MAX_APP_DOMAINS);
  const common = {
    type: "deployApp" as const,
    deploymentId: deployment.id,
    app: runtimeOf(app, sharedDatabase),
    build: {
      mode: app.build.mode,
      dockerfilePath: app.build.dockerfilePath,
      rootDirectory: app.build.rootDirectory,
      ...(app.build.buildCommand
        ? { buildCommand: app.build.buildCommand }
        : {}),
      ...(app.build.startCommand
        ? { startCommand: app.build.startCommand }
        : {}),
    },
    ...(app.releaseCommand ? { releaseCommand: app.releaseCommand } : {}),
    env,
    domains: domains.map((row) => row.domain),
  };
  if (deployment.sourceKind === "image") {
    if (!deployment.sourceImage) {
      throw new Error("An image deploy needs an image.");
    }
    return {
      ...common,
      source: {
        kind: "image",
        image: deployment.sourceImage,
        // A deploy token may name any image, so the credentials go only to their own registry.
        ...(app.registryUser &&
        app.encryptedRegistryPassword &&
        app.registryHost === registryOf(deployment.sourceImage).toLowerCase()
          ? {
              registryUser: app.registryUser,
              registryPassword: box.decrypt(app.encryptedRegistryPassword),
            }
          : {}),
      },
    };
  }
  if (!app.repoCloneUrl || !deployment.commitSha) {
    throw new Error("A git deploy needs a repository and a commit.");
  }
  return {
    ...common,
    source: {
      kind: "git",
      repoUrl: app.repoCloneUrl,
      ref: deployment.branch ?? app.branch ?? "main",
      commitSha: deployment.commitSha,
    },
  };
}

// Runs the newest queued deployment when nothing builds, and cancels the older queued ones.
// Call it inside a transaction that holds the app row lock.
async function advanceQueue(
  db: DbOrTx,
  app: AppRow,
  box: SecretBox,
  now: Date,
  planId?: string,
): Promise<DeploymentRow[]> {
  const open = await db
    .select({
      id: Deployment.id,
      number: Deployment.number,
      status: Deployment.status,
    })
    .from(Deployment)
    .where(
      and(
        eq(Deployment.appId, app.id),
        inArray(Deployment.status, ["queued", ...ACTIVE_DEPLOYMENT_STATUSES]),
      ),
    );
  const changed: DeploymentRow[] = [];
  if (await moveHoldsDeploys(db, app.id)) return changed;
  const decision = planQueue(open);
  for (const id of decision.cancel) {
    const row = await setStatus(db, id, "cancelled", {
      finishedAt: now,
      error: "A newer deployment replaced it before it started.",
    });
    if (row) changed.push(row);
  }
  if (!decision.dispatch) return changed;
  const [next] = await db
    .select()
    .from(Deployment)
    .where(eq(Deployment.id, decision.dispatch));
  if (!next) return changed;
  if (!app.appServerId) {
    const failed = await setStatus(db, next.id, "failed", {
      finishedAt: now,
      error: "The app's server is gone. Move the app to another server.",
    });
    if (failed) changed.push(failed);
    return changed;
  }
  const command = await buildCommand(db, app, next, box);
  const queued = await enqueueSealedCommand(db, {
    target: { appServerId: app.appServerId },
    type: command.type,
    payload: sealHostCommand(command, box),
    planId,
  });
  const building = await setStatus(db, next.id, "building", {
    startedAt: now,
    agentCommandId: queued.id,
  });
  if (building) changed.push(building);
  await db
    .update(App)
    .set({ status: "deploying" })
    .where(and(eq(App.id, app.id), ne(App.status, "deploying")));
  return changed;
}

// Queues a deployment and starts it when the app's build slot is free. Database work only,
// so webhooks answer fast. The clone token is minted later, when the agent claims the command.
export async function queueDeployment(
  db: DbOrTx,
  request: QueueRequest,
  deps: { box: SecretBox; now: Date },
): Promise<QueueOutcome> {
  return db.transaction(async (tx) => {
    const app = await lockApp(tx, request.appId);
    if (!app) return { deployment: null, duplicate: false, changed: [] };
    if (request.onlyWhenIdle) {
      const [open] = await tx
        .select({ id: Deployment.id })
        .from(Deployment)
        .where(
          and(
            eq(Deployment.appId, app.id),
            inArray(Deployment.status, [
              "queued",
              ...ACTIVE_DEPLOYMENT_STATUSES,
            ]),
          ),
        )
        .limit(1);
      if (open) return { deployment: null, duplicate: false, changed: [] };
    }
    const duplicate = await findDuplicate(tx, request);
    if (duplicate)
      return { deployment: duplicate, duplicate: true, changed: [] };
    const [last] = await tx
      .select({ number: Deployment.number })
      .from(Deployment)
      .where(eq(Deployment.appId, app.id))
      .orderBy(desc(Deployment.number))
      .limit(1);
    const [inserted] = await tx
      .insert(Deployment)
      .values({
        appId: app.id,
        workspaceId: app.workspaceId,
        number: (last?.number ?? 0) + 1,
        trigger: request.trigger,
        sourceKind: request.sourceKind,
        branch: request.branch ?? null,
        commitSha: request.commitSha ?? null,
        commitMessage: request.commitMessage?.slice(0, 2000) ?? null,
        commitAuthor: request.commitAuthor?.slice(0, 200) ?? null,
        image: request.image ?? null,
        sourceImage: request.sourceImage ?? null,
        rollbackOfId: request.rollbackOfId ?? null,
        deliveryId: request.deliveryId ?? null,
        createdByUserId: request.userId ?? null,
        createdAt: deps.now,
      })
      .returning();
    if (!inserted) throw new Error("Deployment insert returned no row.");
    const changed = await advanceQueue(
      tx,
      app,
      deps.box,
      deps.now,
      request.planId,
    );
    const [current] = await tx
      .select()
      .from(Deployment)
      .where(eq(Deployment.id, inserted.id));
    const deployment = current ?? inserted;
    return {
      deployment,
      duplicate: false,
      changed: changed.some((row) => row.id === deployment.id)
        ? changed
        : [deployment, ...changed],
    };
  });
}

// Runs the live image again with the app's current env, e.g. after Dokkr changed its database
// password. No build. Null when nothing is live yet: the first deploy reads the env anyway.
export async function queueEnvRestart(
  db: DbOrTx,
  input: {
    appId: string;
    userId: string | null;
    planId?: string;
    onlyWhenIdle?: boolean;
  },
  deps: { box: SecretBox; now: Date },
) {
  const [live] = await db
    .select({
      sourceKind: Deployment.sourceKind,
      branch: Deployment.branch,
      commitSha: Deployment.commitSha,
      commitMessage: Deployment.commitMessage,
      commitAuthor: Deployment.commitAuthor,
      image: Deployment.image,
      sourceImage: Deployment.sourceImage,
    })
    .from(App)
    .innerJoin(Deployment, eq(Deployment.id, App.currentDeploymentId))
    .where(and(eq(App.id, input.appId), isNull(App.deletedAt)));
  if (!live?.image) return null;
  return queueDeployment(
    db,
    {
      appId: input.appId,
      trigger: "restart",
      sourceKind: live.sourceKind,
      branch: live.branch,
      commitSha: live.commitSha,
      commitMessage: live.commitMessage,
      commitAuthor: live.commitAuthor,
      image: live.image,
      sourceImage: live.sourceImage,
      userId: input.userId,
      planId: input.planId,
      onlyWhenIdle: input.onlyWhenIdle,
    },
    deps,
  );
}

export interface DeployResult {
  commandId: string;
  ok: boolean;
  error: string | null;
  image: string | null;
  imageDigest: string | null;
  // Missing on rollbacks and from older agents.
  buildKind?: BuildKind | null;
  runtimes?: RuntimeFact[] | null;
}

// A rollback or restart runs an image an earlier build made, so it has that build's runtimes.
async function buildFactsOf(db: DbOrTx, appId: string, result: DeployResult) {
  if (result.runtimes) {
    return { buildKind: result.buildKind ?? null, runtimes: result.runtimes };
  }
  if (!result.image) return null;
  const [earlier] = await db
    .select({ buildKind: Deployment.buildKind, runtimes: Deployment.runtimes })
    .from(Deployment)
    .where(
      and(
        eq(Deployment.appId, appId),
        eq(Deployment.image, result.image),
        isNotNull(Deployment.runtimes),
      ),
    )
    .orderBy(desc(Deployment.number))
    .limit(1);
  return earlier ?? null;
}

// The agent reported a deployApp or rollbackApp result. Moves the deployment to live or failed,
// supersedes the older live one and starts the next queued deployment.
export async function finishDeployment(
  db: DbOrTx,
  result: DeployResult,
  deps: { box: SecretBox; now: Date },
): Promise<{ app: AppRow; changed: DeploymentRow[] } | null> {
  const [target] = await db
    .select({ id: Deployment.id, appId: Deployment.appId })
    .from(Deployment)
    .where(eq(Deployment.agentCommandId, result.commandId));
  if (!target) return null;
  return db.transaction(async (tx) => {
    const app = await lockApp(tx, target.appId);
    if (!app) return null;
    const changed: DeploymentRow[] = [];
    if (result.ok) {
      const facts = await buildFactsOf(tx, app.id, result);
      const live = await setStatus(tx, target.id, "live", {
        finishedAt: deps.now,
        error: null,
        ...(facts ?? {}),
        ...(result.image ? { image: result.image } : {}),
        ...(result.imageDigest ? { imageDigest: result.imageDigest } : {}),
      });
      if (live) {
        changed.push(live);
        const superseded = await tx
          .update(Deployment)
          .set({ status: "superseded" })
          .where(
            and(
              eq(Deployment.appId, app.id),
              eq(Deployment.status, "live"),
              ne(Deployment.id, live.id),
            ),
          )
          .returning();
        changed.push(...superseded);
        await tx
          .update(App)
          .set({ status: "live", currentDeploymentId: live.id })
          .where(eq(App.id, app.id));
        if (live.sourceKind === "image" && live.sourceImage) {
          // A held CI image stays until a deploy of it goes live, so a failed deploy keeps it.
          // A newer image that CI sent meanwhile has another image or commit and stays.
          await tx
            .update(App)
            .set({ pendingImage: null })
            .where(
              and(
                eq(App.id, app.id),
                sql`${App.pendingImage}->>'image' = ${live.sourceImage}`,
                sql`${App.pendingImage}->>'commitSha' is not distinct from ${live.commitSha}`,
              ),
            );
        }
      }
    } else {
      const failed = await setStatus(tx, target.id, "failed", {
        finishedAt: deps.now,
        error: (result.error ?? "The deploy failed.").slice(
          0,
          MAX_ERROR_LENGTH,
        ),
      });
      if (failed) {
        changed.push(failed);
        // The previous version keeps running, so the app stays live when it has one.
        await tx
          .update(App)
          .set({ status: app.currentDeploymentId ? "live" : "failed" })
          .where(eq(App.id, app.id));
      }
    }
    const [fresh] = await tx.select().from(App).where(eq(App.id, app.id));
    changed.push(...(await advanceQueue(tx, fresh ?? app, deps.box, deps.now)));
    return { app: fresh ?? app, changed };
  });
}

// A release or deploy log line means the build is done.
export async function markReleasing(db: DbOrTx, deploymentId: string) {
  return setStatus(db, deploymentId, "releasing");
}

// Commit statuses for changed deployments. Best effort, after the transaction.
export async function reportDeployments(
  db: DbOrTx,
  app: AppRow,
  deployments: readonly DeploymentRow[],
  loaded: LoadedAppDeps,
) {
  if (app.sourceMode !== "git") return;
  for (const deployment of deployments) {
    // A patch builds a commit that already has its status.
    if (deployment.trigger === "patch") continue;
    await reportCommitStatus(db, { app, deployment }, loaded);
  }
}

// Repairs what a lost result or a crashed request left behind: deployments whose command
// failed without a result, deployments that ran too long, and queues that did not move.
export async function sweepDeployments(
  db: DbOrTx,
  deps: { box: SecretBox; now: Date },
) {
  const running = await db
    .select({
      id: Deployment.id,
      appId: Deployment.appId,
      agentCommandId: Deployment.agentCommandId,
      startedAt: Deployment.startedAt,
    })
    .from(Deployment)
    .where(inArray(Deployment.status, [...ACTIVE_DEPLOYMENT_STATUSES]));
  const commands = new Map(
    (
      await commandStatuses(
        db,
        running.flatMap((row) =>
          row.agentCommandId ? [row.agentCommandId] : [],
        ),
      )
    ).map((row) => [row.id, row]),
  );
  const finished: { app: AppRow; changed: DeploymentRow[] }[] = [];
  for (const row of running) {
    const command = row.agentCommandId
      ? commands.get(row.agentCommandId)
      : undefined;
    const timedOut =
      row.startedAt !== null &&
      deps.now.getTime() - row.startedAt.getTime() > DEPLOY_TIMEOUT_MS;
    if (command?.status !== "failed" && !timedOut) continue;
    if (!row.agentCommandId) continue;
    const outcome = await finishDeployment(
      db,
      {
        commandId: row.agentCommandId,
        ok: false,
        error:
          command?.status === "failed"
            ? (command.error ?? "The server agent did not report a result.")
            : "The deploy took too long. The server agent did not report a result.",
        image: null,
        imageDigest: null,
      },
      deps,
    );
    if (outcome) finished.push(outcome);
  }

  // Queues with nothing running, e.g. after a failed dispatch.
  const stuck = await db
    .selectDistinct({ appId: Deployment.appId })
    .from(Deployment)
    .where(
      and(
        eq(Deployment.status, "queued"),
        lt(Deployment.createdAt, new Date(deps.now.getTime() - 60_000)),
        sql`not exists (select 1 from ${Deployment} d2 where d2.app_id = ${Deployment.appId} and d2.status in ('building', 'releasing'))`,
      ),
    );
  for (const { appId } of stuck) {
    const outcome = await db.transaction(async (tx) => {
      const app = await lockApp(tx, appId);
      if (!app) return null;
      return { app, changed: await advanceQueue(tx, app, deps.box, deps.now) };
    });
    if (outcome) finished.push(outcome);
  }
  return finished;
}
