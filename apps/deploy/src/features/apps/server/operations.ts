import type { z } from "zod/v4";
import type {
  AppBuildSettings,
  AppResourceMode,
  GitOnlyBuildSetting,
} from "~/features/apps/apps";
import type { PublicPort } from "~/features/apps/host-protocol";
import type { AppDeps, LoadedAppDeps } from "~/features/apps/server/app-deps";
import type { AppRow } from "~/features/apps/server/deployments";
import type {
  ExecuteContext,
  OperationContext,
} from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { formatMb } from "~/features/app-databases/app-databases";
import { moveAppInput } from "~/features/apps/app-move";
import {
  addDomainInput,
  appIdInput,
  changeSourceInput,
  connectCiInput,
  createAppInput,
  defaultCiSecretName,
  deployAppInput,
  GIT_ONLY_BUILD_SETTINGS,
  gitOnlyBuildLines,
  MAX_ENV_VARS,
  NEW_APP_NEEDS_APPROVAL,
  removeDomainInput,
  rollbackAppInput,
  setEnvInput,
  shortSha,
  slugify,
  startCommandFitsImages,
  unsetEnvInput,
  updateAppSettingsInput,
} from "~/features/apps/apps";
import { buildSettingsSchema } from "~/features/apps/host-protocol";
import { reservedMemory } from "~/features/apps/reserved-memory";
import { loadAppDeps } from "~/features/apps/server/app-deps";
import { planMove, startMove } from "~/features/apps/server/app-move";
import { requireAppServer } from "~/features/apps/server/app-servers";
import {
  queueDeployment,
  reportDeployments,
} from "~/features/apps/server/deployments";
import {
  addressesOf,
  apexOf,
  assertDomainFree,
  findWorkspaceZone,
  plannedRecords,
  recordNameIn,
} from "~/features/apps/server/domains";
import { takeEnvValues } from "~/features/apps/server/env-stash";
import {
  countEnvVars,
  listEnvKeys,
  setEnvValues,
  unsetEnvKeys,
} from "~/features/apps/server/env-vars";
import {
  getCommit,
  gitlabAccessToken,
  listConnections,
  requireConnection,
  resolveRepo,
  saveGithubActionsSecret,
} from "~/features/apps/server/git-access";
import { sealHostCommand } from "~/features/apps/server/host-commands";
import { assertAppNotMoving } from "~/features/apps/server/move-gate";
import { queueRoutes } from "~/features/apps/server/routes";
import {
  App,
  AppDomain,
  AppEnvVar,
  Deployment,
} from "~/features/apps/server/schema";
import {
  defaultCloudDeps,
  getResource,
} from "~/features/cloud-resources/server/service";
import { enqueueSealedCommand } from "~/features/databases/server/agent-commands";
import { isReservedDomain } from "~/features/dns/dns";
import {
  findOverlappingZone,
  readZoneRecordSets,
} from "~/features/dns/server/service";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { generateToken, hashToken } from "~/platform/encryption";

function subjectOf(app: { id: string; name: string } | { name: string }) {
  return {
    type: "app" as const,
    id: "id" in app ? app.id : null,
    label: app.name,
  };
}

function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

// Docker publishes a port once per server, so a second app with it would never start.
async function assertPortsFree(
  db: DbOrTx,
  input: { appServerId: string; appId: string | null; ports: PublicPort[] },
) {
  if (input.ports.length === 0) return;
  const others = await db
    .select({ name: App.name, publicPorts: App.publicPorts })
    .from(App)
    .where(
      and(
        eq(App.appServerId, input.appServerId),
        input.appId ? ne(App.id, input.appId) : undefined,
      ),
    );
  for (const other of others) {
    const taken = input.ports.find((wanted) =>
      other.publicPorts.some(
        (p) => p.port === wanted.port && p.protocol === wanted.protocol,
      ),
    );
    if (taken) {
      throw refuse(
        `App "${other.name}" already uses port ${taken.port}/${taken.protocol} on this server.`,
      );
    }
  }
}

async function ownedApp(db: DbOrTx, workspaceId: string, id: string) {
  const [app] = await db
    .select()
    .from(App)
    .where(
      and(
        eq(App.id, id),
        eq(App.workspaceId, workspaceId),
        isNull(App.deletedAt),
      ),
    );
  if (!app)
    throw new TRPCError({ code: "NOT_FOUND", message: "App not found." });
  return app;
}

// An app that is not moving. A change during a move would act on the wrong server.
async function idleApp(db: DbOrTx, workspaceId: string, id: string) {
  const app = await ownedApp(db, workspaceId, id);
  await assertAppNotMoving(db, app);
  return app;
}

// CI builds an image app's images, so only the start command of its build settings applies.
// Values equal to the stored ones pass, so an agent may send back what get_app showed.
function assertImageBuildPatch(
  app: AppRow,
  build: z.output<typeof updateAppSettingsInput>["build"],
) {
  if (app.sourceMode !== "image" || !build) return;
  const keys = Object.keys(GIT_ONLY_BUILD_SETTINGS) as GitOnlyBuildSetting[];
  const changed = keys.filter(
    (key) =>
      build[key] !== undefined && (build[key] ?? "") !== (app.build[key] ?? ""),
  );
  if (changed.length === 0) return;
  const names = changed.map((key) => GIT_ONLY_BUILD_SETTINGS[key]).join(", ");
  throw refuse(
    `App "${app.name}" runs images from CI, so Soroi Deploy does not build it and its ${names} would not apply. Of the build settings, image apps take only startCommand: it replaces the CMD of every image. To build on the server again, use app_change_source.`,
  );
}

async function liveBuildKind(db: DbOrTx, app: AppRow) {
  if (!app.currentDeploymentId) return null;
  const [live] = await db
    .select({ buildKind: Deployment.buildKind })
    .from(Deployment)
    .where(eq(Deployment.id, app.currentDeploymentId));
  return live?.buildKind ?? null;
}

// What a switch to CI images does with the start command, which would replace each image's CMD.
async function imageStartCommand(
  db: DbOrTx,
  app: AppRow,
  choice: "keep" | "clear" | undefined,
) {
  const command = app.build.startCommand?.trim() ?? "";
  if (command === "") return { keep: true, command: null, line: null };
  const fits = startCommandFitsImages(app.build, await liveBuildKind(db, app));
  const keep = (choice ?? (fits ? "keep" : "clear")) === "keep";
  const line = keep
    ? `Keep the start command \`${command}\`: it replaces the CMD of every CI image${fits ? "" : ". Railpack baked it into the live version, so it may not fit the CI image"}. Set startCommand to "clear" to run each image's own CMD`
    : `Clear the start command \`${command}\`${fits ? "" : ", which Railpack baked into its builds"}: each CI image runs its own CMD. A switch back to git restores it`;
  return { keep, command, line };
}

// A switch back to git restores the start command that the switch to CI images cleared.
function gitStartCommand(build: AppBuildSettings) {
  const current = build.startCommand?.trim() ?? "";
  const cleared = build.gitStartCommand ?? "";
  if (cleared !== "" && current === "") {
    return {
      command: cleared,
      line: `Restore the start command \`${cleared}\`, which the switch to CI images cleared`,
    };
  }
  if (current === "") return { command: "", line: null };
  return {
    command: current,
    line:
      cleared === ""
        ? `Keep the start command \`${current}\``
        : `Keep the start command \`${current}\`, set while the app ran images. The earlier \`${cleared}\` is dropped`,
  };
}

function withoutGitStartCommand(build: AppBuildSettings, startCommand: string) {
  const { gitStartCommand: _cleared, startCommand: _start, ...rest } = build;
  return startCommand === "" ? rest : { ...rest, startCommand };
}

async function assertNameFree(db: DbOrTx, workspaceId: string, slug: string) {
  const [taken] = await db
    .select({ id: App.id })
    .from(App)
    .where(
      and(
        eq(App.workspaceId, workspaceId),
        eq(App.slug, slug),
        isNull(App.deletedAt),
      ),
    );
  if (taken) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `An app named "${slug}" already exists. Choose another name.`,
    });
  }
}

function buildLine(build: z.output<typeof buildSettingsSchema>) {
  const root = build.rootDirectory === "." ? "" : ` in ${build.rootDirectory}`;
  switch (build.mode) {
    case "dockerfile":
      return `Build with ${build.dockerfilePath}${root}`;
    case "railpack":
      return `Build${root} by detecting the language (Node, PHP, Python, Go, static …)`;
    default:
      return `Build${root} with the repo's Dockerfile when it has one, else detect the language`;
  }
}

function limitsLine(input: {
  resourceMode: AppResourceMode;
  memoryMb: number;
  cpus: number;
  port: number;
}) {
  return input.resourceMode === "auto"
    ? `Let it use free memory and CPU when it needs them (auto), listening on port ${input.port}`
    : `Reserve ${input.memoryMb} MB memory and ${input.cpus} CPU for it, which are also its limits, listening on port ${input.port}`;
}

// Refuses a reservation the server cannot keep free. Auto apps never count.
async function assertReservationFits(
  db: DbOrTx,
  workspaceId: string,
  target: {
    serverResourceId: string;
    appServerId: string;
    appId: string | null;
    appName: string;
    memoryMb: number;
  },
) {
  const server = await getResource(
    db,
    workspaceId,
    "server",
    target.serverResourceId,
  );
  if (!server) throw refuse(`The server of app "${target.appName}" is gone.`);
  const others = await db
    .select({
      id: App.id,
      resourceMode: App.resourceMode,
      memoryMb: App.memoryMb,
    })
    .from(App)
    .where(and(eq(App.appServerId, target.appServerId), isNull(App.deletedAt)));
  const { postgresMemoryOf } = await appDatabases();
  const memory = reservedMemory({
    serverMemoryMb: Math.round(server.data.serverType.memoryGb * 1024),
    apps: [
      ...others.filter((app) => app.id !== target.appId),
      { resourceMode: "reserved", memoryMb: target.memoryMb },
    ],
    postgresMb: (await postgresMemoryOf(db, target.appServerId)) ?? 0,
  });
  if (!memory.fits) {
    throw refuse(
      `Server "${server.name}" has ${formatMb(memory.totalMb)} of memory. Reserved apps would hold ${formatMb(memory.appsMb)}, the system keeps ${formatMb(memory.systemMb)}${memory.postgresMb > 0 ? ` and its Postgres ${formatMb(memory.postgresMb)}` : ""}. Switch apps that mostly idle to auto, reserve less, or resize the server.`,
    );
  }
}

async function reportQueued(
  db: DbOrTx,
  appId: string,
  changed: Parameters<typeof reportDeployments>[2],
  loaded: LoadedAppDeps,
) {
  const [app] = await db.select().from(App).where(eq(App.id, appId));
  if (app) await reportDeployments(db, app, changed, loaded);
}

function deploymentOutcome(
  outcome: Awaited<ReturnType<typeof queueDeployment>>,
) {
  const deployment = outcome.deployment;
  return deployment
    ? {
        deploymentId: deployment.id,
        number: deployment.number,
        status: deployment.status,
        duplicate: outcome.duplicate,
      }
    : null;
}

// The shared Postgres lives in features/app-databases. Loaded on use: it imports this feature's service.
const appDatabases = () => import("~/features/app-databases/server/service");

// Tests pass deps with a fake Hetzner and fake git providers. The registry uses the default.
export function createAppOperations(deps: AppDeps = defaultCloudDeps) {
  const load = () => loadAppDeps(deps);

  async function planDatabase(
    ctx: OperationContext,
    input: z.output<typeof createAppInput>,
    resolved: {
      slug: string;
      server: { id: string };
      appServer: { id: string };
    },
  ) {
    if (input.database !== "shared") return [];
    const { planSharedDatabase } = await appDatabases();
    const planned = await planSharedDatabase(ctx.db, ctx.workspace.id, {
      appServerId: resolved.appServer.id,
      serverResourceId: resolved.server.id,
      appName: input.name,
      appSlug: resolved.slug,
      appId: null,
      newAppMemoryMb: input.memoryMb,
      live: false,
    });
    return planned.effects.filter((line) => !line.startsWith("Free."));
  }

  async function resolveCreate(
    ctx: OperationContext,
    input: z.output<typeof createAppInput>,
  ) {
    const slug = slugify(input.name);
    await assertNameFree(ctx.db, ctx.workspace.id, slug);
    const { server, appServer } = await requireAppServer(
      ctx.db,
      ctx.workspace.id,
      input.serverId,
    );
    const build = buildSettingsSchema.parse(input.build);
    if (input.source.kind === "image") {
      return { slug, server, appServer, build, git: null };
    }
    const connection = await requireConnection(
      ctx.db,
      ctx.workspace.id,
      input.source.connectionId,
    );
    return {
      slug,
      server,
      appServer,
      build,
      git: { connection, repo: input.source.repo, branch: input.source.branch },
    };
  }

  const create = defineOperation({
    name: "app.create",
    toolName: "create_app",
    description:
      "Creates an app on an app server (a server launched with appServer true) and deploys it. Git source: pick a repo from a GitHub or GitLab connection; every push to the branch deploys, built from the repo's Dockerfile or by language detection (Node, PHP, Python, Go, static). Image source: your own CI pushes an image and calls the deploy hook. Many small apps can share one server. Free. If the app needs Postgres there are two options: database \"shared\" (recommended for small apps: free, its own database on the server's shared Postgres, backed up, DATABASE_URL set before the first deploy), or a dedicated database server (paid, for big or busy databases: create_database, then set DATABASE_URL with set_app_env). Add a domain afterwards with app_add_domain and env vars with set_app_env.",
    input: createAppInput,
    plan: async (ctx, input) => {
      const resolved = await resolveCreate(ctx, input);
      const git = resolved.git;
      if (input.resourceMode === "reserved") {
        await assertReservationFits(ctx.db, ctx.workspace.id, {
          serverResourceId: resolved.server.id,
          appServerId: resolved.appServer.id,
          appId: null,
          appName: input.name,
          memoryMb: input.memoryMb,
        });
      }
      await assertPortsFree(ctx.db, {
        appServerId: resolved.appServer.id,
        appId: null,
        ports: input.publicPorts,
      });
      return {
        summary: `Create app "${input.name}" on server "${resolved.server.name}"`,
        effects: [
          `Create app "${input.name}" on app server "${resolved.server.name}"`,
          ...(git
            ? [
                input.deployOnPush
                  ? `Deploy ${git.repo} (branch ${git.branch}) on every push`
                  : `Deploy ${git.repo} (branch ${git.branch}) by hand only, not on push`,
                buildLine(resolved.build),
                ...(git.connection.provider === "gitlab"
                  ? [`Add a push webhook to the GitLab project ${git.repo}`]
                  : []),
              ]
            : [
                "Deploy images your CI pushes, through Soroi Deploy's deploy hook with the app's deploy token",
              ]),
          limitsLine(input),
          ...(input.publicPorts.length > 0
            ? [
                `Publish ${input.publicPorts.map((p) => `${p.port}/${p.protocol}`).join(", ")} on the server's addresses. Deploys stop the old version first.`,
              ]
            : []),
          ...(await planDatabase(ctx, input, resolved)),
          ...(input.deployNow
            ? git
              ? [`Deploy the head of ${git.branch} now`]
              : input.source.kind === "image" && input.source.image
                ? [`Deploy ${input.source.image} now`]
                : []
            : input.source.kind === "image" && input.source.image
              ? [`Keep ${input.source.image} waiting until you deploy it`]
              : []),
          "Free. The app shares the server with its other apps.",
        ],
        destructive: false,
        sensitive: NEW_APP_NEEDS_APPROVAL,
        paid: false,
        cost: FREE,
        subject: subjectOf({ name: input.name }),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const resolved = await resolveCreate(ctx, input);
      const loaded = await load();
      const git = resolved.git;
      const repo = git
        ? await resolveRepo(db, git.connection, git.repo, loaded)
        : null;
      const [app] = await db
        .insert(App)
        .values({
          workspaceId: workspace.id,
          name: input.name,
          slug: resolved.slug,
          serverResourceId: resolved.server.id,
          appServerId: resolved.appServer.id,
          sourceMode: input.source.kind,
          gitConnectionId: git?.connection.id ?? null,
          gitProvider: git?.connection.provider ?? null,
          repoFullName: repo?.fullName ?? null,
          repoId: repo?.id ?? null,
          repoCloneUrl: repo?.cloneUrl ?? null,
          branch: git?.branch ?? null,
          deployOnPush: input.deployOnPush,
          build: resolved.build,
          port: input.port,
          healthCheckPath: input.healthCheckPath,
          resourceMode: input.resourceMode,
          memoryMb: input.memoryMb,
          cpus: input.cpus,
          releaseCommand: input.releaseCommand,
          dataPath: input.dataPath,
          publicPorts: input.publicPorts,
          // Without a deploy now, the given image waits like one from CI, so deploy_app can run it.
          pendingImage:
            !input.deployNow &&
            input.source.kind === "image" &&
            input.source.image
              ? {
                  image: input.source.image,
                  commitSha: null,
                  message: null,
                  receivedAt: loaded.now().toISOString(),
                }
              : null,
        })
        .returning();
      if (!app) throw new Error("App insert returned no row.");

      if (git?.connection.provider === "gitlab" && repo) {
        await installGitlabHook(db, app, loaded);
      }

      // The database env is in place before the first deploy reads it.
      let database = null;
      if (input.database === "shared") {
        const { attachSharedDatabase, loadDatabaseDeps } = await appDatabases();
        database = await attachSharedDatabase(
          {
            db,
            workspaceId: workspace.id,
            actor: ctx.actor,
            planId: ctx.planId,
          },
          app,
          { ...(await loadDatabaseDeps(deps)), apps: loaded },
        );
      }

      let first = null;
      if (input.deployNow) {
        if (git && repo) {
          const head = await getCommit(db, app, git.branch, loaded);
          const outcome = await queueDeployment(
            db,
            {
              appId: app.id,
              trigger: "manual",
              sourceKind: "git",
              branch: git.branch,
              commitSha: head.sha,
              commitMessage: head.message,
              commitAuthor: head.author,
              userId: actorUserId(ctx),
              planId: ctx.planId,
            },
            { box: loaded.box, now: loaded.now() },
          );
          await reportQueued(db, app.id, outcome.changed, loaded);
          first = deploymentOutcome(outcome);
        } else if (input.source.kind === "image" && input.source.image) {
          const outcome = await queueDeployment(
            db,
            {
              appId: app.id,
              trigger: "manual",
              sourceKind: "image",
              sourceImage: input.source.image,
              userId: actorUserId(ctx),
              planId: ctx.planId,
            },
            { box: loaded.box, now: loaded.now() },
          );
          first = deploymentOutcome(outcome);
        }
      }
      return {
        id: app.id,
        name: app.name,
        slug: app.slug,
        serverId: resolved.server.id,
        deployment: first,
        database: database
          ? {
              databaseId: database.databaseId,
              database: database.database,
              revealId: database.revealId,
            }
          : null,
      };
    },
  });

  const updateSettings = defineOperation({
    name: "app.update_settings",
    description:
      "Changes an app's branch, port, health check path, resource mode (auto or reserved), reserved memory and CPU, release command, persistent folder, public TCP/UDP ports or build settings (image apps: only build.startCommand, which replaces the image's CMD), or deployOnPush: for git apps whether a push to the branch deploys, for image apps whether each image CI sends deploys at once or waits for deploy_app. Free. Takes effect with the next deploy; call deploy_app to apply it now. To switch between building from git and running CI images, use app_change_source.",
    input: updateAppSettingsInput,
    plan: async ({ db, workspace }, input) => {
      const app = await idleApp(db, workspace.id, input.appId);
      if (input.branch !== undefined && app.sourceMode !== "git") {
        throw refuse("Only apps that deploy from git have a branch.");
      }
      assertImageBuildPatch(app, input.build);
      const changes = settingChanges(app, input);
      if (changes.length === 0) throw refuse("Nothing changes.");
      if (input.publicPorts && app.appServerId) {
        await assertPortsFree(db, {
          appServerId: app.appServerId,
          appId: app.id,
          ports: input.publicPorts,
        });
      }
      const reservedBefore = app.resourceMode === "reserved" ? app.memoryMb : 0;
      const reservedAfter =
        (input.resourceMode ?? app.resourceMode) === "reserved"
          ? (input.memoryMb ?? app.memoryMb)
          : 0;
      // Only a bigger reservation is checked, so a server that is already full can still shrink.
      if (
        reservedAfter > reservedBefore &&
        app.serverResourceId &&
        app.appServerId
      ) {
        await assertReservationFits(db, workspace.id, {
          serverResourceId: app.serverResourceId,
          appServerId: app.appServerId,
          appId: app.id,
          appName: app.name,
          memoryMb: reservedAfter,
        });
      }
      const runtimeChanged = changes.length > pushChanges(app, input).length;
      return {
        summary: `Change settings of app "${app.name}"`,
        effects: runtimeChanged
          ? [...changes, "Takes effect with the next deploy"]
          : changes,
        destructive: false,
        sensitive: changesWhatRunsOrListens(app, input)
          ? "Changing the branch, a command or the public ports of an app needs approval in Soroi Deploy."
          : undefined,
        paid: false,
        cost: FREE,
        subject: subjectOf(app),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const app = await idleApp(db, workspace.id, input.appId);
      assertImageBuildPatch(app, input.build);
      const build: AppBuildSettings | undefined =
        input.build === undefined
          ? undefined
          : {
              ...buildSettingsSchema.parse({ ...app.build, ...input.build }),
              ...(app.build.gitStartCommand === undefined
                ? {}
                : { gitStartCommand: app.build.gitStartCommand }),
            };
      await db
        .update(App)
        .set({
          ...(input.branch !== undefined ? { branch: input.branch } : {}),
          ...(input.deployOnPush !== undefined
            ? { deployOnPush: input.deployOnPush }
            : {}),
          ...(input.port !== undefined ? { port: input.port } : {}),
          ...(input.healthCheckPath !== undefined
            ? { healthCheckPath: input.healthCheckPath }
            : {}),
          ...(input.resourceMode !== undefined
            ? { resourceMode: input.resourceMode }
            : {}),
          ...(input.memoryMb !== undefined ? { memoryMb: input.memoryMb } : {}),
          ...(input.cpus !== undefined ? { cpus: input.cpus } : {}),
          ...(input.releaseCommand !== undefined
            ? { releaseCommand: input.releaseCommand }
            : {}),
          ...(input.dataPath !== undefined ? { dataPath: input.dataPath } : {}),
          ...(input.publicPorts !== undefined
            ? { publicPorts: input.publicPorts }
            : {}),
          ...(build ? { build } : {}),
        })
        .where(eq(App.id, app.id));
      return { appId: app.id, name: app.name };
    },
  });

  async function resolveSourceChange(
    ctx: OperationContext,
    input: z.output<typeof changeSourceInput>,
  ) {
    const app = await idleApp(ctx.db, ctx.workspace.id, input.appId);
    const source = input.source;
    if (source.kind === app.sourceMode) {
      throw refuse(
        source.kind === "git"
          ? `App "${app.name}" already builds from git. Change its branch with app_update_settings.`
          : `App "${app.name}" already runs images from CI.`,
      );
    }
    if (source.kind === "image") return { app, git: null };
    const connectionId = source.connectionId ?? app.gitConnectionId;
    const repo = source.repo ?? app.repoFullName;
    if (!connectionId || !repo) {
      throw refuse(
        `App "${app.name}" has no repository yet. Give connectionId and repo.`,
      );
    }
    const connection = await requireConnection(
      ctx.db,
      ctx.workspace.id,
      connectionId,
    );
    const sameRepo =
      connection.id === app.gitConnectionId &&
      repo.toLowerCase() === app.repoFullName?.toLowerCase();
    const branch = source.branch ?? (sameRepo ? app.branch : null);
    if (!branch) throw refuse(`Give the branch of ${repo} to deploy.`);
    return { app, git: { connection, repo, branch, sameRepo } };
  }

  const changeSource = defineOperation({
    name: "app.change_source",
    description:
      'Switches an existing app between building its git repository on the server (source kind "git") and running images that the user\'s own CI builds and sends to the deploy hook (kind "image"). Use "image" when the server is too small to build the app. Env vars, databases, domains, deploy history and the running container stay; nothing restarts until the next deploy, and rollback_app still runs earlier deployments. Switching to image keeps the repository link, so switching back needs only {kind: "git"}. After a switch to image, call app_connect_ci to save a deploy token as a GitHub Actions secret, or the person creates one on the app\'s Deploy method tab in Soroi Deploy (shown once); then commit a workflow from that tab. CI images ignore the build mode, root directory, Dockerfile path and build command; Soroi Deploy keeps them for switching back. The start command would replace each image\'s CMD: source.startCommand keep or clear decides, and the plan says which. Needs approval. Free.',
    input: changeSourceInput,
    plan: async (ctx, input) => {
      const { app, git } = await resolveSourceChange(ctx, input);
      const unchanged =
        "Nothing restarts: the running version keeps serving. Env vars, databases, domains and deploy history stay, and rollbacks still run earlier deployments.";
      if (!git) {
        const repo = app.repoFullName ?? "the repository";
        const start = await imageStartCommand(
          ctx.db,
          app,
          input.source.kind === "image" ? input.source.startCommand : undefined,
        );
        return {
          summary: `Run images from CI for app "${app.name}"`,
          effects: [
            `Stop building ${repo}${app.branch ? ` (branch ${app.branch})` : ""} on the server. Pushes no longer deploy.`,
            "Run the images your CI builds and sends to Soroi Deploy's deploy hook",
            `Stop using the build settings, because CI builds the images: ${gitOnlyBuildLines(app.build).join(", ")}. Soroi Deploy keeps them for a switch back to git`,
            ...(start.line ? [start.line] : []),
            app.deployOnPush
              ? "Deploy each image CI sends at once"
              : "Keep each image CI sends waiting until you deploy it (deploy on push is off)",
            app.deployTokenHash
              ? "The app's deploy token stays valid"
              : "The app has no deploy token yet: create one on its Deploy method tab. Soroi Deploy shows it once.",
            ...(app.repoFullName
              ? [
                  `Keep the link to ${app.repoFullName}, so switching back is one step`,
                ]
              : []),
            unchanged,
          ],
          destructive: false,
          sensitive: "Changing where an app's code comes from needs approval.",
          paid: false,
          cost: FREE,
          subject: subjectOf(app),
        };
      }
      const server = app.serverResourceId
        ? await getResource(
            ctx.db,
            ctx.workspace.id,
            "server",
            app.serverResourceId,
          )
        : null;
      const gitlab = git.connection.provider === "gitlab";
      const oldHook = app.gitProvider === "gitlab" && app.gitlabHookId;
      const start = gitStartCommand(app.build);
      return {
        summary: `Build app "${app.name}" from git`,
        effects: [
          `Build ${git.repo} (branch ${git.branch}) on ${server ? `server "${server.name}"` : "the app's server"} instead of running images from CI`,
          app.deployOnPush
            ? `Deploy every push to ${git.branch}`
            : `Deploy ${git.branch} by hand only, not on push`,
          buildLine(app.build),
          ...(start.line ? [start.line] : []),
          ...(oldHook && !(gitlab && git.sameRepo)
            ? [
                `Remove the GitLab push webhook from ${app.repoFullName ?? "the old project"}`,
              ]
            : []),
          ...(gitlab && !(oldHook && git.sameRepo)
            ? [`Add a push webhook to the GitLab project ${git.repo}`]
            : []),
          ...(app.pendingImage
            ? [`Drop the waiting image ${app.pendingImage.image}`]
            : []),
          ...(app.deployTokenHash
            ? [
                "The deploy token stays valid: images CI sends to the deploy hook still deploy",
              ]
            : []),
          unchanged,
        ],
        destructive: false,
        sensitive: "Changing where an app's code comes from needs approval.",
        paid: false,
        cost: FREE,
        subject: subjectOf(app),
      };
    },
    execute: async (ctx, input) => {
      const { db } = ctx;
      const { app, git } = await resolveSourceChange(ctx, input);
      if (!git) {
        const start = await imageStartCommand(
          db,
          app,
          input.source.kind === "image" ? input.source.startCommand : undefined,
        );
        await db
          .update(App)
          .set({
            sourceMode: "image",
            ...(start.keep || !start.command
              ? {}
              : {
                  build: {
                    ...withoutGitStartCommand(app.build, ""),
                    gitStartCommand: start.command,
                  },
                }),
          })
          .where(eq(App.id, app.id));
        return {
          appId: app.id,
          name: app.name,
          sourceMode: "image" as const,
          deployTokenSet: app.deployTokenHash !== null,
        };
      }
      const loaded = await load();
      const repo = await resolveRepo(db, git.connection, git.repo, loaded);
      const gitlab = git.connection.provider === "gitlab";
      const keepHook =
        gitlab &&
        app.gitProvider === "gitlab" &&
        app.gitlabHookId !== null &&
        repo.id === app.repoId;
      if (!keepHook && app.gitProvider === "gitlab" && app.gitlabHookId) {
        await removeGitlabHook(db, app, loaded);
      }
      const [updated] = await db
        .update(App)
        .set({
          sourceMode: "git",
          gitConnectionId: git.connection.id,
          gitProvider: git.connection.provider,
          repoFullName: repo.fullName,
          repoId: repo.id,
          repoCloneUrl: repo.cloneUrl,
          branch: git.branch,
          pendingImage: null,
          build: withoutGitStartCommand(
            app.build,
            gitStartCommand(app.build).command,
          ),
          ...(keepHook ? {} : { webhookTokenHash: null, gitlabHookId: null }),
        })
        .where(eq(App.id, app.id))
        .returning();
      if (!updated) throw new Error("App update returned no row.");
      if (gitlab && !keepHook) await installGitlabHook(db, updated, loaded);
      return {
        appId: app.id,
        name: app.name,
        sourceMode: "git" as const,
        repo: repo.fullName,
        branch: git.branch,
      };
    },
  });

  // The values come from the in-request stash (env-stash.ts), never from the input.
  async function resolveConnectCi(
    ctx: OperationContext,
    input: z.output<typeof connectCiInput>,
  ) {
    const app = await ownedApp(ctx.db, ctx.workspace.id, input.appId);
    let connection;
    if (input.connectionId) {
      connection = await requireConnection(
        ctx.db,
        ctx.workspace.id,
        input.connectionId,
      );
    } else {
      const github = (await listConnections(ctx.db, ctx.workspace.id)).filter(
        (row) => row.provider === "github",
      );
      const [only] = github;
      if (!only || github.length > 1) {
        throw refuse(
          only
            ? `Give connectionId, one of: ${github.map((row) => `${row.id} (${row.accountLogin})`).join(", ")}.`
            : "Connect GitHub in Soroi Deploy first.",
        );
      }
      connection = await requireConnection(ctx.db, ctx.workspace.id, only.id);
    }
    if (connection.provider !== "github") {
      throw refuse("CI secrets work only with a GitHub connection.");
    }
    const loaded = await load();
    const repo = await resolveRepo(ctx.db, connection, input.repo, loaded);
    return {
      app,
      connection,
      repo,
      secretName: (
        input.secretName ?? defaultCiSecretName(app.slug)
      ).toUpperCase(),
      loaded,
    };
  }

  // The one operation that makes a deploy token. Its result holds only the secret name: the token
  // goes from execute straight to GitHub, sealed to the repository's key.
  const connectCi = defineOperation({
    name: "app.connect_ci",
    description:
      "Makes a new deploy token for an app and saves it as a GitHub Actions secret in the repository, so CI can send images to the app's deploy hook. Nobody sees the token: not you, not the person. The old token stops working. Use it after switching an app to images from CI. Needs approval. Free.",
    input: connectCiInput,
    plan: async (ctx, input) => {
      const { app, repo, secretName } = await resolveConnectCi(ctx, input);
      return {
        summary: `Connect CI of ${repo.fullName} to app "${app.name}"`,
        effects: [
          `Make a new deploy token for app "${app.name}"`,
          `Save it as the Actions secret ${secretName} in ${repo.fullName}. Nobody sees the token`,
          ...(app.deployTokenHash
            ? ["The app's current deploy token stops working at once"]
            : []),
        ],
        destructive: false,
        sensitive: "Making a deploy token needs approval.",
        paid: false,
        cost: FREE,
        subject: subjectOf(app),
      };
    },
    execute: async (ctx, input) => {
      const { app, connection, repo, secretName, loaded } =
        await resolveConnectCi(ctx, input);
      const token = generateToken("odp");
      // GitHub first: if it refuses, the old token keeps working.
      await saveGithubActionsSecret(
        connection,
        repo,
        { name: secretName, value: token },
        loaded,
      );
      await ctx.db
        .update(App)
        .set({ deployTokenHash: hashToken(token) })
        .where(and(eq(App.id, app.id), isNull(App.deletedAt)));
      return { appId: app.id, repo: repo.fullName, secretName };
    },
  });

  const setEnv = defineOperation({
    name: "app.set_env",
    description:
      "Sets environment variables of an app. Values are stored encrypted and never shown again. Use set_app_env.",
    hiddenFromTools: true,
    input: setEnvInput,
    plan: async ({ db, workspace }, input) => {
      const app = await idleApp(db, workspace.id, input.appId);
      const existing = new Set(
        (await listEnvKeys(db, app.id)).map((row) => row.key),
      );
      const added = input.keys.filter((key) => !existing.has(key));
      if (existing.size + added.length > MAX_ENV_VARS) {
        throw refuse(`An app has at most ${MAX_ENV_VARS} variables.`);
      }
      const replaced = input.keys.filter((key) => existing.has(key));
      return {
        summary: `Set ${input.keys.length === 1 ? "variable" : "variables"} ${input.keys.join(", ")} of app "${app.name}"`,
        effects: [
          ...(added.length > 0 ? [`Add ${added.join(", ")}`] : []),
          ...(replaced.length > 0
            ? [`Replace the values of ${replaced.join(", ")}`]
            : []),
          "Soroi Deploy stores the values encrypted and never shows them again",
          "Takes effect with the next deploy",
        ],
        destructive: false,
        sensitive:
          replaced.length > 0
            ? "Replacing a variable needs approval in Soroi Deploy."
            : input.keys.some((key) => runsCode(key) || looksSecret(key))
              ? "Setting a secret or a variable that can run code needs approval in Soroi Deploy."
              : undefined,
        paid: false,
        cost: FREE,
        subject: subjectOf(app),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const app = await idleApp(db, workspace.id, input.appId);
      const values = takeEnvValues(input.valuesRef);
      if (!values) {
        throw refuse("The values are no longer available. Send them again.");
      }
      const keys = Object.keys(values).sort();
      if (keys.join() !== [...input.keys].sort().join()) {
        throw refuse(
          "The values do not match the planned keys. Send them again.",
        );
      }
      const loaded = await load();
      await setEnvValues(db, app.id, values, loaded.box);
      return { appId: app.id, keys, count: await countEnvVars(db, app.id) };
    },
  });

  const unsetEnv = defineOperation({
    name: "app.unset_env",
    description:
      "Removes environment variables from an app. Needs approval. Free. Takes effect with the next deploy.",
    input: unsetEnvInput,
    plan: async ({ db, workspace }, input) => {
      const app = await idleApp(db, workspace.id, input.appId);
      const existing = new Set(
        (await listEnvKeys(db, app.id)).map((row) => row.key),
      );
      const missing = input.keys.filter((key) => !existing.has(key));
      if (missing.length > 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `App "${app.name}" has no ${missing.join(", ")}.`,
        });
      }
      return {
        summary: `Remove ${input.keys.join(", ")} from app "${app.name}"`,
        effects: [
          `Delete ${input.keys.join(", ")} and their values`,
          "Takes effect with the next deploy",
        ],
        destructive: false,
        sensitive: "Removing a variable needs approval in Soroi Deploy.",
        paid: false,
        cost: FREE,
        subject: subjectOf(app),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const app = await idleApp(db, workspace.id, input.appId);
      await unsetEnvKeys(db, app.id, input.keys);
      return { appId: app.id, keys: input.keys };
    },
  });

  async function domainContext(
    ctx: OperationContext,
    input: z.output<typeof addDomainInput>,
  ) {
    const app = await idleApp(ctx.db, ctx.workspace.id, input.appId);
    if (!app.serverResourceId || !app.appServerId) {
      throw refuse(`App "${app.name}" has no server.`);
    }
    const server = await getResource(
      ctx.db,
      ctx.workspace.id,
      "server",
      app.serverResourceId,
    );
    if (!server) throw refuse(`The server of app "${app.name}" is gone.`);
    await assertDomainFree(ctx.db, input.domain, ctx.workspace.id);
    const { ipv4, ipv6 } = addressesOf(server);
    if (!ipv4 && !ipv6) {
      throw refuse(
        `Server "${server.name}" has no public IP, so a domain cannot reach it.`,
      );
    }
    if (input.dns === "external") {
      return {
        app,
        server,
        appServerId: app.appServerId,
        zone: null,
        zoneName: null,
        records: null,
      };
    }
    const zone = await findWorkspaceZone(
      ctx.db,
      ctx.workspace.id,
      input.domain,
    );
    const zoneName = zone?.data.name ?? apexOf(input.domain);
    if (!zone) {
      const other = await findOverlappingZone(ctx.db, zoneName);
      if (other) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `Soroi Deploy cannot host ${zoneName}: another workspace hosts it or a domain around it. Use dns "external" and point the domain at the server yourself.`,
        });
      }
    }
    const records = await plannedRecords(ctx.db, {
      zone,
      zoneName,
      domain: input.domain,
      server,
    });
    return {
      app,
      server,
      appServerId: app.appServerId,
      zone,
      zoneName,
      records,
    };
  }

  // Runs another feature's operation inside this one, e.g. the DNS record changes of a domain.
  // The outer plan is what the person approved, so the inner one is not planned again.
  async function runInner(ctx: ExecuteContext, name: string, input: unknown) {
    const operation = ctx.registry?.get(name);
    if (!operation) throw new Error(`Operation "${name}" is not registered.`);
    return operation.execute(ctx, operation.input.parse(input));
  }

  const addDomain = defineOperation({
    name: "app.add_domain",
    description:
      'Routes a domain to an app with automatic HTTPS. With dns "dokkr" (default) Soroi Deploy hosts the DNS zone, makes it if needed, and points A/AAAA records at the app\'s server; the user then sets the nameservers at the registrar if the zone is new. With dns "external" the user points the domain at the server IP at their own DNS host. Free.',
    input: addDomainInput,
    plan: async (ctx, input) => {
      const found = await domainContext(ctx, input);
      const { ipv4, ipv6 } = addressesOf(found.server);
      const ips = [ipv4, ipv6].filter((ip) => ip !== null).join(" and ");
      return {
        summary: `Route ${input.domain} to app "${found.app.name}"`,
        effects: [
          ...(found.records
            ? [
                ...(found.zone
                  ? []
                  : [
                      `Create DNS zone ${found.zoneName}. Then set its nameservers at your registrar to the ones Soroi Deploy shows.`,
                    ]),
                ...found.records.map((record) =>
                  record.current.length > 0 &&
                  record.current.join() !== record.value
                    ? `Set ${record.type} record ${input.domain} to ${record.value}. It replaces ${record.current.join(", ")}`
                    : `Point ${input.domain} (${record.type}) to ${record.value}`,
                ),
              ]
            : [
                `Point ${input.domain} at ${ips} at your DNS host. Soroi Deploy checks it and shows when it works.`,
              ]),
          `Serve app "${found.app.name}" on https://${input.domain} with an automatic certificate`,
          ...(isReservedDomain(input.domain)
            ? [
                `The app can read the Soroi sign-in cookie of everyone who opens ${input.domain}`,
              ]
            : []),
        ],
        // A person confirms it, so an agent cannot put an app where it sees sign-in cookies.
        destructive: isReservedDomain(input.domain),
        paid: false,
        cost: FREE,
        subject: subjectOf(found.app),
      };
    },
    execute: async (ctx, input) => {
      const found = await domainContext(ctx, input);
      const loaded = await load();
      let zoneId: string | null = found.zone?.id ?? null;
      const managed: { name: string; type: "A" | "AAAA" }[] = [];
      if (found.records && found.zoneName) {
        if (!zoneId) {
          const made = (await runInner(ctx, "zone.create", {
            name: found.zoneName,
          })) as { id: string };
          zoneId = made.id;
        }
        const name = recordNameIn(input.domain, found.zoneName);
        for (const record of found.records) {
          await runInner(ctx, "dns_record.set", {
            zoneId,
            name,
            type: record.type,
            values: [record.value],
            ttl: 300,
          });
          managed.push({ name, type: record.type });
        }
      }
      await ctx.db.insert(AppDomain).values({
        appId: found.app.id,
        workspaceId: ctx.workspace.id,
        domain: input.domain,
        dnsMode: input.dns,
        zoneResourceId: zoneId,
        managedRecords: managed,
        status: "pending_dns",
      });
      await queueRoutes(ctx.db, found.appServerId, loaded.box, ctx.planId);
      return {
        appId: found.app.id,
        domain: input.domain,
        zoneId,
        status: "pending_dns" as const,
      };
    },
  });

  async function deleteManagedRecords(
    ctx: ExecuteContext,
    domain: {
      zoneResourceId: string | null;
      managedRecords: { name: string; type: "A" | "AAAA" }[];
    },
    serverIps: string[],
  ) {
    if (!domain.zoneResourceId || domain.managedRecords.length === 0) return;
    const zone = await getResource(
      ctx.db,
      ctx.workspace.id,
      "zone",
      domain.zoneResourceId,
    );
    if (!zone) return;
    const sets = (await readZoneRecordSets(ctx.db, zone.id)) ?? [];
    for (const record of domain.managedRecords) {
      const set = sets.find(
        (entry) => entry.name === record.name && entry.type === record.type,
      );
      // The user may have pointed it elsewhere since. Dokkr removes only its own values.
      if (
        !set ||
        !set.records.every((entry) => serverIps.includes(entry.value))
      )
        continue;
      await runInner(ctx, "dns_record.delete", {
        zoneId: zone.id,
        name: record.name,
        type: record.type,
      });
    }
  }

  async function serverIpsOf(db: DbOrTx, workspaceId: string, app: AppRow) {
    if (!app.serverResourceId) return [];
    const server = await getResource(
      db,
      workspaceId,
      "server",
      app.serverResourceId,
    );
    if (!server) return [];
    const { ipv4, ipv6 } = addressesOf(server);
    return [ipv4, ipv6].filter((ip): ip is string => ip !== null);
  }

  const removeDomain = defineOperation({
    name: "app.remove_domain",
    description:
      "Stops routing a domain to an app and deletes the DNS records Soroi Deploy made for it. The site stops answering on that domain. The zone stays.",
    input: removeDomainInput,
    plan: async ({ db, workspace }, input) => {
      const app = await idleApp(db, workspace.id, input.appId);
      const [domain] = await db
        .select()
        .from(AppDomain)
        .where(
          and(eq(AppDomain.appId, app.id), eq(AppDomain.domain, input.domain)),
        );
      if (!domain) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `App "${app.name}" has no domain ${input.domain}.`,
        });
      }
      return {
        summary: `Remove ${input.domain} from app "${app.name}"`,
        effects: [
          `Stop serving app "${app.name}" on ${input.domain}`,
          ...(domain.managedRecords.length > 0
            ? [
                `Delete the ${domain.managedRecords.map((record) => record.type).join(" and ")} records Soroi Deploy made for ${input.domain}`,
              ]
            : []),
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(app),
      };
    },
    execute: async (ctx, input) => {
      const app = await idleApp(ctx.db, ctx.workspace.id, input.appId);
      const [domain] = await ctx.db
        .select()
        .from(AppDomain)
        .where(
          and(eq(AppDomain.appId, app.id), eq(AppDomain.domain, input.domain)),
        );
      if (!domain) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Domain not found.",
        });
      }
      await deleteManagedRecords(
        ctx,
        domain,
        await serverIpsOf(ctx.db, ctx.workspace.id, app),
      );
      await ctx.db.delete(AppDomain).where(eq(AppDomain.id, domain.id));
      if (app.appServerId) {
        const loaded = await load();
        await queueRoutes(ctx.db, app.appServerId, loaded.box, ctx.planId);
      }
      return { appId: app.id, domain: input.domain };
    },
  });

  const deploy = defineOperation({
    name: "app.deploy",
    toolName: "deploy_app",
    description:
      "Deploys an app now: the head of its branch, or a given commit, for git apps. Image apps: the image CI sent last that waits for a deploy (deployOnPush off), else the current image again. The plan names the image. Free. A newer deploy replaces a queued one; one deploy builds at a time. Follow it with list_deployments and get_deployment_logs.",
    input: deployAppInput,
    plan: async ({ db, workspace }, input) => {
      const app = await idleApp(db, workspace.id, input.appId);
      let imageLine = "";
      if (app.sourceMode === "image") {
        if (input.commitSha)
          throw refuse("Image apps deploy images, not commits.");
        const next = await nextImage(db, app);
        if (!next) {
          throw refuse(
            `App "${app.name}" has no image yet. Your CI deploys it through the deploy hook.`,
          );
        }
        const commit = next.commitSha
          ? ` (commit ${shortSha(next.commitSha)})`
          : "";
        imageLine = next.pending
          ? `Deploy image ${next.image}${commit}, which CI sent and which waits for a deploy`
          : `Deploy the current image ${next.image}${commit} again`;
      }
      return {
        summary: `Deploy app "${app.name}"`,
        effects: [
          app.sourceMode === "git"
            ? input.commitSha
              ? `Build and deploy commit ${shortSha(input.commitSha)} of ${app.repoFullName}`
              : `Build and deploy the head of ${app.branch} of ${app.repoFullName}`
            : imageLine,
          "The current version keeps serving until the new one passes its health check",
        ],
        destructive: false,
        // GitHub also serves commits of forks, so a commit may come from outside the branch.
        sensitive: input.commitSha
          ? "Deploying a chosen commit needs approval in Soroi Deploy."
          : undefined,
        paid: false,
        cost: FREE,
        subject: subjectOf(app),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const app = await idleApp(db, workspace.id, input.appId);
      const loaded = await load();
      let outcome;
      if (app.sourceMode === "git") {
        const commit = await getCommit(
          db,
          app,
          input.commitSha ?? app.branch ?? "main",
          loaded,
        );
        outcome = await queueDeployment(
          db,
          {
            appId: app.id,
            trigger: "manual",
            sourceKind: "git",
            branch: app.branch,
            commitSha: commit.sha,
            commitMessage: commit.message,
            commitAuthor: commit.author,
            userId: actorUserId(ctx),
            planId: ctx.planId,
          },
          { box: loaded.box, now: loaded.now() },
        );
      } else {
        const next = await nextImage(db, app);
        if (!next) throw refuse(`App "${app.name}" has no image yet.`);
        outcome = await queueDeployment(
          db,
          {
            appId: app.id,
            trigger: "manual",
            sourceKind: "image",
            sourceImage: next.image,
            commitSha: next.commitSha,
            commitMessage: next.message,
            userId: actorUserId(ctx),
            planId: ctx.planId,
          },
          { box: loaded.box, now: loaded.now() },
        );
      }
      await reportQueued(db, app.id, outcome.changed, loaded);
      const result = deploymentOutcome(outcome);
      if (!result)
        throw new TRPCError({ code: "NOT_FOUND", message: "App not found." });
      return { appId: app.id, ...result };
    },
  });

  async function rollbackTarget(db: DbOrTx, app: AppRow, deploymentId: string) {
    const [target] = await db
      .select()
      .from(Deployment)
      .where(
        and(eq(Deployment.id, deploymentId), eq(Deployment.appId, app.id)),
      );
    if (!target) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Deployment not found.",
      });
    }
    if (target.status !== "live" && target.status !== "superseded") {
      throw refuse(
        `Deployment #${target.number} never went live, so there is nothing to roll back to.`,
      );
    }
    if (!target.image) {
      throw refuse(`Deployment #${target.number} has no image to run again.`);
    }
    if (target.id === app.currentDeploymentId) {
      throw refuse(`Deployment #${target.number} is already live.`);
    }
    return { ...target, image: target.image };
  }

  const rollback = defineOperation({
    name: "app.rollback",
    toolName: "rollback_app",
    description:
      "Rolls an app back to an earlier deployment that went live: Soroi Deploy runs that deployment's image again, with the app's current env vars. No build. Free. Get deployment IDs from list_deployments.",
    input: rollbackAppInput,
    plan: async ({ db, workspace }, input) => {
      const app = await idleApp(db, workspace.id, input.appId);
      const target = await rollbackTarget(db, app, input.deploymentId);
      return {
        summary: `Roll app "${app.name}" back to deployment #${target.number}`,
        effects: [
          `Run the image of deployment #${target.number}${target.commitSha ? ` (commit ${shortSha(target.commitSha)})` : ""} again`,
          "No build. The app's current env vars apply.",
          "Pushes still deploy as usual afterwards",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(app),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const app = await idleApp(db, workspace.id, input.appId);
      const target = await rollbackTarget(db, app, input.deploymentId);
      const loaded = await load();
      const outcome = await queueDeployment(
        db,
        {
          appId: app.id,
          trigger: "rollback",
          sourceKind: app.sourceMode,
          branch: target.branch,
          commitSha: target.commitSha,
          commitMessage: target.commitMessage,
          commitAuthor: target.commitAuthor,
          image: target.image,
          rollbackOfId: target.id,
          userId: actorUserId(ctx),
          planId: ctx.planId,
        },
        { box: loaded.box, now: loaded.now() },
      );
      await reportQueued(db, app.id, outcome.changed, loaded);
      const result = deploymentOutcome(outcome);
      if (!result)
        throw new TRPCError({ code: "NOT_FOUND", message: "App not found." });
      return { appId: app.id, rollbackOf: target.id, ...result };
    },
  });

  function lifecycle(
    name: "app.restart" | "app.stop",
    command: "restartApp" | "stopApp",
  ) {
    const stop = command === "stopApp";
    return defineOperation({
      name,
      description: stop
        ? "Stops an app's container. Its domains stop answering until the next deploy or restart. Free."
        : "Starts or restarts an app's container with its current version. Free.",
      input: appIdInput,
      plan: async ({ db, workspace }, input) => {
        const app = await idleApp(db, workspace.id, input.appId);
        if (!app.currentDeploymentId) {
          throw refuse(`App "${app.name}" has not been deployed yet.`);
        }
        return {
          summary: `${stop ? "Stop" : "Restart"} app "${app.name}"`,
          effects: stop
            ? [
                `Stop app "${app.name}". Its domains answer with an error until it runs again.`,
              ]
            : [
                `Restart app "${app.name}". It is unreachable for a few seconds.`,
              ],
          destructive: stop,
          paid: false,
          cost: FREE,
          subject: subjectOf(app),
        };
      },
      execute: async (ctx, input) => {
        const app = await idleApp(ctx.db, ctx.workspace.id, input.appId);
        if (!app.appServerId) throw refuse(`App "${app.name}" has no server.`);
        const loaded = await load();
        await enqueueSealedCommand(ctx.db, {
          target: { appServerId: app.appServerId },
          type: command,
          payload: sealHostCommand(
            { type: command, appSlug: app.slug },
            loaded.box,
          ),
          planId: ctx.planId,
        });
        return { appId: app.id, name: app.name };
      },
    });
  }

  const remove = defineOperation({
    name: "app.delete",
    description:
      "Deletes an app: stops and removes its container and images on the server, its routes, its env vars, and the DNS records Soroi Deploy made for its domains. Deployment history stays. Cannot be undone.",
    input: appIdInput,
    plan: async ({ db, workspace }, input) => {
      const app = await idleApp(db, workspace.id, input.appId);
      if (await (await appDatabases()).hasSharedDatabase(db, app.id)) {
        throw refuse(
          `App "${app.name}" has a database on the server's shared Postgres. Remove it first with remove_app_database (its data is deleted), then delete the app.`,
        );
      }
      const domains = await db
        .select({
          domain: AppDomain.domain,
          managedRecords: AppDomain.managedRecords,
        })
        .from(AppDomain)
        .where(eq(AppDomain.appId, app.id));
      const managed = domains.filter(
        (domain) => domain.managedRecords.length > 0,
      );
      return {
        summary: `Delete app "${app.name}"`,
        effects: [
          `Stop app "${app.name}" and remove its container and images from the server`,
          ...(domains.length > 0
            ? [
                `Stop serving ${domains.map((domain) => domain.domain).join(", ")}`,
              ]
            : []),
          ...(managed.length > 0
            ? [
                `Delete the DNS records Soroi Deploy made for ${managed.map((domain) => domain.domain).join(", ")}`,
              ]
            : []),
          "Delete its env vars and deploy token",
          ...(app.gitProvider === "gitlab"
            ? ["Remove the GitLab push webhook"]
            : []),
          "The server and other apps on it stay",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(app),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const app = await idleApp(db, workspace.id, input.appId);
      const loaded = await load();
      const domains = await db
        .select()
        .from(AppDomain)
        .where(eq(AppDomain.appId, app.id));
      const ips = await serverIpsOf(db, workspace.id, app);
      for (const domain of domains) {
        await deleteManagedRecords(ctx, domain, ips);
      }
      if (app.gitProvider === "gitlab" && app.gitlabHookId) {
        await removeGitlabHook(db, app, loaded);
      }
      await db.transaction(async (tx) => {
        await tx.delete(AppDomain).where(eq(AppDomain.appId, app.id));
        await tx.delete(AppEnvVar).where(eq(AppEnvVar.appId, app.id));
        await tx
          .update(Deployment)
          .set({
            status: "cancelled",
            finishedAt: loaded.now(),
            error: "The app was deleted.",
          })
          .where(
            and(
              eq(Deployment.appId, app.id),
              inArray(Deployment.status, ["queued"]),
            ),
          );
        await tx
          .update(App)
          .set({
            deletedAt: loaded.now(),
            status: "stopped",
            deployTokenHash: null,
            webhookTokenHash: null,
            encryptedRegistryPassword: null,
          })
          .where(eq(App.id, app.id));
        if (app.appServerId) {
          await enqueueSealedCommand(tx, {
            target: { appServerId: app.appServerId },
            type: "removeApp",
            payload: sealHostCommand(
              { type: "removeApp", appSlug: app.slug },
              loaded.box,
            ),
            planId: ctx.planId,
          });
          await queueRoutes(tx, app.appServerId, loaded.box, ctx.planId);
        }
      });
      return { appId: app.id, name: app.name };
    },
  });

  const move = defineOperation({
    name: "app.move",
    toolName: "move_app",
    description:
      "Moves an app to another app server of the workspace: its shared Postgres database (dumped, encrypted and restored), its persistent folder, the same live version (git apps build again there, image apps pull the same image) and its domains. The app is down for a few minutes when it has data to copy. Soroi Deploy updates the DNS records it manages; for domains with external DNS the user must point the A record at the new server's IP. If something fails before the domains move, the app runs on the old server again. Afterwards Soroi Deploy removes the app from the old server, and that server's shared Postgres when it is left empty. Call it again with the same server to retry a move that stopped after its domains moved. Free.",
    input: moveAppInput,
    plan: async (ctx, input) => {
      const planned = await planMove(ctx, input);
      return {
        ...planned,
        destructive: true,
        paid: false,
        cost: FREE,
      };
    },
    execute: async (ctx, input) => {
      const loaded = await load();
      const { loadDatabaseDeps } = await appDatabases();
      return startMove(ctx, input, {
        loaded: { ...loaded, registry: ctx.registry },
        databases: await loadDatabaseDeps(deps),
      });
    },
  });

  return {
    create,
    updateSettings,
    changeSource,
    connectCi,
    setEnv,
    unsetEnv,
    addDomain,
    removeDomain,
    deploy,
    rollback,
    restart: lifecycle("app.restart", "restartApp"),
    stop: lifecycle("app.stop", "stopApp"),
    remove,
    move,
  };
}

function actorUserId(ctx: { actor: { type: string; userId?: string } }) {
  return "userId" in ctx.actor && typeof ctx.actor.userId === "string"
    ? ctx.actor.userId
    : null;
}

// What deploy_app runs for an image app: the image CI sent while deploy on push was off, else
// the image CI pushed for the live deployment again.
async function nextImage(db: DbOrTx, app: AppRow) {
  if (app.pendingImage) {
    return {
      pending: true,
      image: app.pendingImage.image,
      commitSha: app.pendingImage.commitSha,
      message: app.pendingImage.message,
    };
  }
  if (!app.currentDeploymentId) return null;
  const [row] = await db
    .select({
      sourceImage: Deployment.sourceImage,
      commitSha: Deployment.commitSha,
      commitMessage: Deployment.commitMessage,
    })
    .from(Deployment)
    .where(eq(Deployment.id, app.currentDeploymentId));
  if (!row?.sourceImage) return null;
  return {
    pending: false,
    image: row.sourceImage,
    commitSha: row.commitSha,
    message: row.commitMessage,
  };
}

function shown(value: unknown) {
  if (value === null || value === undefined || value === "") return "none";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

function settingChanges(
  app: AppRow,
  input: z.output<typeof updateAppSettingsInput>,
) {
  const lines: string[] = [];
  const change = (label: string, from: unknown, to: unknown) => {
    if (to === undefined || JSON.stringify(from) === JSON.stringify(to)) return;
    lines.push(`Change ${label} from ${shown(from)} to ${shown(to)}`);
  };
  change("the branch", app.branch, input.branch);
  change("the port", app.port, input.port);
  change("the health check path", app.healthCheckPath, input.healthCheckPath);
  change("the resource mode", app.resourceMode, input.resourceMode);
  change("the reserved memory (MB)", app.memoryMb, input.memoryMb);
  change("the reserved CPU", app.cpus, input.cpus);
  change("the release command", app.releaseCommand, input.releaseCommand);
  change("the persistent folder", app.dataPath, input.dataPath);
  change(
    "the public ports",
    app.publicPorts.map((p) => `${p.port}/${p.protocol}`),
    input.publicPorts?.map((p) => `${p.port}/${p.protocol}`),
  );
  if (input.build) {
    for (const [key, value] of Object.entries(input.build)) {
      const label =
        key === "startCommand" && app.sourceMode === "image"
          ? "the start command, which replaces the CMD of every image,"
          : `build ${key}`;
      change(label, app.build[key as keyof typeof app.build], value);
    }
  }
  return [...lines, ...pushChanges(app, input)];
}

// The branch, the commands and the build settings decide what runs with the app's secrets.
function changesWhatRunsOrListens(
  app: AppRow,
  input: z.output<typeof updateAppSettingsInput>,
) {
  const { appId, branch, releaseCommand, build, publicPorts } = input;
  return (
    settingChanges(app, { appId, branch, releaseCommand, build, publicPorts })
      .length > 0
  );
}

// Variables that make a runtime, the linker or the build run code.
function runsCode(key: string) {
  return (
    /^(LD_|RAILPACK_)/.test(key) ||
    [
      "NODE_OPTIONS",
      "BUN_OPTIONS",
      "PYTHONSTARTUP",
      "PYTHONPATH",
      "PERL5OPT",
      "RUBYOPT",
      "JAVA_TOOL_OPTIONS",
      "PHP_INI_SCAN_DIR",
      "BASH_ENV",
      "ENV",
      "PATH",
    ].includes(key)
  );
}

function looksSecret(key: string) {
  return (
    /SECRET|KEY|TOKEN|PASS|CREDENTIAL/.test(key) ||
    /(DATABASE|POSTGRES|PG|MYSQL|MARIADB|REDIS|MONGO|DB).*_UR[LI]$/.test(key)
  );
}

function pushChanges(
  app: AppRow,
  input: z.output<typeof updateAppSettingsInput>,
) {
  if (
    input.deployOnPush === undefined ||
    input.deployOnPush === app.deployOnPush
  )
    return [];
  if (app.sourceMode === "image") {
    return input.deployOnPush
      ? [
          "Deploy each image CI sends at once",
          ...(app.pendingImage
            ? [
                `The waiting image ${app.pendingImage.image} stays until you deploy it`,
              ]
            : []),
        ]
      : [
          "Keep each image CI sends waiting until you deploy it with Deploy or deploy_app",
        ];
  }
  const branch = input.branch ?? app.branch ?? "the branch";
  return [
    input.deployOnPush
      ? `Deploy on every push to ${branch}`
      : `Stop deploying on every push to ${branch}; deploy by hand only`,
  ];
}

// GitLab sends pushes to Dokkr with a per-app secret token. Dokkr keeps only its hash.
async function installGitlabHook(
  db: DbOrTx,
  app: AppRow,
  loaded: LoadedAppDeps,
) {
  const gitlab = loaded.git.gitlab;
  if (!gitlab || !app.gitConnectionId || !app.repoId) return;
  const token = generateToken("ogl");
  const accessToken = await gitlabAccessToken(db, app.gitConnectionId, loaded);
  let hook;
  try {
    hook = await gitlab.createProjectHook(accessToken, {
      projectId: app.repoId,
      url: `${loaded.baseUrl}/api/webhooks/gitlab`,
      token,
    });
  } catch (error) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `Soroi Deploy could not add a webhook to ${app.repoFullName}. You need the Maintainer role in that project.`,
      cause: error,
    });
  }
  await db
    .update(App)
    .set({ webhookTokenHash: hashToken(token), gitlabHookId: hook.id })
    .where(eq(App.id, app.id));
}

// Best effort: the app is deleted either way, and pushes to a deleted app are ignored.
async function removeGitlabHook(
  db: DbOrTx,
  app: AppRow,
  loaded: LoadedAppDeps,
) {
  const gitlab = loaded.git.gitlab;
  if (!gitlab || !app.gitConnectionId || !app.repoId || !app.gitlabHookId)
    return;
  try {
    const accessToken = await gitlabAccessToken(
      db,
      app.gitConnectionId,
      loaded,
    );
    await gitlab.deleteProjectHook(accessToken, {
      projectId: app.repoId,
      hookId: app.gitlabHookId,
    });
  } catch (error) {
    console.error(
      `Soroi Deploy could not remove the GitLab webhook of app ${app.id}.`,
      error instanceof Error ? error.message : "unknown error",
    );
  }
}

export const appOperations = createAppOperations();
